import { notificationPreferences } from './preferences';
import { APP_FEATURE_SWITCH, isNonPublicProductionEnv } from '@/constant';
import {
  ALPHA_NOTIFICATION_HOST,
  notificationCacheKey,
  resolveNotificationHost,
} from '../storage/notificationHost';
import { setPreferenceByKey } from '../serviceApi/preference';
import { notificationOpenapi } from './openapi';
import type {
  DeviceActiveStatusResponse,
  NotificationSettings,
} from './openapi';
import { checkIfEnabledNotificationWithPermission } from './switch';

// Startup, permission changes and edits must observe the same order. In
// particular, read the preference only after earlier writes have committed.
let pending = Promise.resolve();
function serialize<T>(task: () => Promise<T>) {
  const result = pending.then(() => {
    if (!APP_FEATURE_SWITCH.transactionNotification) {
      throw new Error('Notifications unavailable');
    }
    return task();
  });
  pending = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

// The existing restore key belongs to the build's original backend. Keep
// pending choices there across upgrades and trips to the other environment.
function restoreKey() {
  const alpha = notificationOpenapi.getHost() === ALPHA_NOTIFICATION_HOST;
  return alpha === !!isNonPublicProductionEnv ? 'restore' : 'alternateRestore';
}

function pendingNotificationSettings() {
  return notificationPreferences.getState()[restoreKey()];
}

// A host change must not split activation and its following category write.
export function switchNotificationHost(mainHost: string) {
  return serialize(async () => {
    const host = resolveNotificationHost(mainHost);
    if (notificationOpenapi.getHost() === host) return false;
    notificationOpenapi.setHostSync(host);
    return true;
  });
}

function checked(response: DeviceActiveStatusResponse, active: boolean) {
  if (response.success !== true || response.is_active !== active) {
    throw new Error('Notification status update failed');
  }
  return response;
}

async function activate(isActive: boolean) {
  return checked(
    await notificationOpenapi.setDeviceActiveStatus({ isActive }),
    isActive,
  );
}

async function save(settings: Partial<NotificationSettings>) {
  const response = checked(
    await notificationOpenapi.setDeviceActiveStatus({ settings }),
    true,
  );
  for (const key of ['market', 'perps'] as const) {
    if (
      typeof response.notification_settings?.[key] !== 'boolean' ||
      (key in settings && response.notification_settings[key] !== settings[key])
    ) {
      throw new Error('Notification category update failed');
    }
  }
  notificationPreferences.setState({ [restoreKey()]: null });
  return response;
}

// Deactivation clears both server flags. Keep the last effective choices
// until they have been restored, including across a restart or a failed POST.
async function reconcile(startup: boolean) {
  const { enabled, appEnabled } =
    await checkIfEnabledNotificationWithPermission();
  if (startup && !appEnabled) return activate(false);
  const device = await notificationOpenapi.getDeviceActiveStatus();
  if (device.success !== true || typeof device.is_active !== 'boolean') {
    throw new Error('Invalid notification status');
  }
  const restore = pendingNotificationSettings();
  if (!enabled && device.is_active && appEnabled && !restore) {
    const settings = device.notification_settings;
    if (
      typeof settings?.market === 'boolean' &&
      typeof settings.perps === 'boolean'
    ) {
      notificationPreferences.setState({
        [restoreKey()]: { market: settings.market, perps: settings.perps },
      });
    }
  }
  const current =
    device.is_active === enabled ? device : await activate(enabled);
  return enabled && restore ? save(restore) : current;
}

// Commit only the final response of a serialized operation, never the
// intermediate activation that resets both categories before a restore.
function syncSettings(task: () => Promise<DeviceActiveStatusResponse>) {
  return serialize(async () => {
    const response = await task();
    const settings = response.is_active
      ? response.notification_settings
      : pendingNotificationSettings() ?? { market: false, perps: false };
    if (
      typeof settings?.market !== 'boolean' ||
      typeof settings.perps !== 'boolean'
    ) {
      throw new Error('Invalid notification categories');
    }
    const key = notificationCacheKey(notificationOpenapi.getHost());
    const previous = notificationPreferences.getState()[key];
    const { market, perps } = settings;
    if (previous?.market !== market || previous.perps !== perps) {
      notificationPreferences.setState({ [key]: { market, perps } });
    }
    return response;
  });
}

export function syncDeviceActiveStatus() {
  return syncSettings(() => reconcile(true));
}

export function loadDeviceSettings() {
  return syncSettings(() => reconcile(false));
}

export function enableDeviceNotifications() {
  return syncSettings(async () => {
    const response = await activate(true);
    await setPreferenceByKey('enabledTransactionNofification', true);
    const restore = pendingNotificationSettings();
    return restore ? save(restore) : response;
  });
}

export function setNotificationCategory(
  category: keyof NotificationSettings,
  enabled: boolean,
  host = notificationOpenapi.getHost(),
) {
  return syncSettings(async () => {
    if (host !== notificationOpenapi.getHost())
      throw new Error('Notification host changed');
    const { appEnabled, hasPermission } =
      await checkIfEnabledNotificationWithPermission();
    if (!hasPermission) throw new Error('Notification permission missing');
    if (!appEnabled) {
      // A previously opted-out user with OS permission chose just one category.
      await activate(true);
      const response = await save({
        market: false,
        perps: false,
        [category]: enabled,
      });
      await setPreferenceByKey('enabledTransactionNofification', true);
      return response;
    }
    const restore = pendingNotificationSettings();
    return save({ ...restore, [category]: enabled });
  });
}

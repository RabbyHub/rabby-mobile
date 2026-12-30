import { AppState } from 'react-native';
import { APP_FEATURE_SWITCH } from '@/constant';
import { getPreferenceSnapshot } from '@/core/serviceApi/preference';
import { zCreate } from '@/core/utils/reexports';
import { notificationEvents } from '@/core/notifications/data';
import { notificationPreferences } from '@/core/notifications/preferences';
import type { NotificationSettings } from '@/core/notifications/openapi';
import {
  checkNotificationPermission,
  openNotificationSettings,
  requestUngrantedNotificationPermission,
} from '@/core/notifications/switch';

const store = zCreate(() => ({
  hasSystemPermission: null as boolean | null,
  enabledTransactionNofification:
    getPreferenceSnapshot('enabledTransactionNofification') ?? false,
  settings: undefined as NotificationSettings | undefined,
  busy: false,
  failed: false,
}));

export const useNotificationPermission = () =>
  store(s => s.hasSystemPermission);
export const useAppNotificationEnabled = () => {
  const enabledTransactionNofification = store(
    s => s.enabledTransactionNofification,
  );
  const hasSystemPermission = useNotificationPermission();
  return {
    enabledTransactionNofification,
    hasSystemPermission,
    value: !!hasSystemPermission && enabledTransactionNofification,
  };
};

async function readPermission() {
  const granted = await checkNotificationPermission();
  store.setState({ hasSystemPermission: granted });
  return granted;
}

export async function startCareAppNotificationPermissions() {
  if (!APP_FEATURE_SWITCH.transactionNotification) return;
  const update = async () => {
    const previous = store.getState().hasSystemPermission;
    const granted = await readPermission();
    if (notificationPreferences.getState().awaitingSettings && !granted) {
      notificationPreferences.setState({ awaitingSettings: false });
    }
    if (granted && notificationPreferences.getState().awaitingSettings) {
      await refreshNotificationSettings('enable');
    } else if (previous !== null && previous !== granted) {
      if (granted && store.getState().enabledTransactionNofification)
        notificationEvents.emit('onPermissionRestored');
      await refreshNotificationSettings();
    }
  };
  AppState.addEventListener('change', state => {
    if (state === 'active')
      void update().catch(() => store.setState({ failed: true }));
  });
  await update().catch(() => store.setState({ failed: true }));
}

export async function syncNotificationHost(mainHost: string) {
  if (!APP_FEATURE_SWITCH.transactionNotification) return;
  const api = await import('@/core/notifications/settings');
  if (!(await api.switchNotificationHost(mainHost))) return;
  store.setState({ settings: undefined, failed: false });
  notificationEvents.emit('onNotificationHostChanged');
  void refreshNotificationSettings();
}

type Action =
  | 'firstHome'
  | 'refresh'
  | 'enable'
  | { category: keyof NotificationSettings; enabled: boolean };

let refreshPending = false;
export async function refreshNotificationSettings(action: Action = 'refresh') {
  if (!APP_FEATURE_SWITCH.transactionNotification) return;
  if (store.getState().busy) {
    if (action === 'refresh') refreshPending = true;
    return;
  }
  store.setState({ busy: true, failed: false });
  try {
    let granted = await readPermission();
    if (action === 'firstHome' && granted) return;
    if ((action === 'enable' || action === 'firstHome') && !granted) {
      const prompted = await requestUngrantedNotificationPermission();
      granted = await readPermission();
      if (!granted) {
        if (!prompted) {
          notificationPreferences.setState({ awaitingSettings: true });
          await openNotificationSettings();
        }
        return;
      }
    }
    if (!granted && !getPreferenceSnapshot('enabledTransactionNofification')) {
      store.setState({ settings: undefined });
      return;
    }
    // Preserve explicit opt-in if the activation request fails offline.
    if (granted && (action === 'enable' || action === 'firstHome')) {
      notificationPreferences.setState({ awaitingSettings: true });
    }
    const api = await import('@/core/notifications/settings');
    const optIn =
      granted && notificationPreferences.getState().awaitingSettings;
    const response = optIn
      ? await api.enableDeviceNotifications()
      : granted && typeof action === 'object'
      ? await api.setNotificationCategory(action.category, action.enabled)
      : await api.loadDeviceSettings();
    if (optIn) notificationPreferences.setState({ awaitingSettings: false });
    const settings = response.notification_settings;
    if (
      response.is_active &&
      (typeof settings?.market !== 'boolean' ||
        typeof settings.perps !== 'boolean')
    )
      throw new Error('Invalid categories');
    store.setState({
      enabledTransactionNofification:
        getPreferenceSnapshot('enabledTransactionNofification') ?? false,
      settings: response.is_active
        ? settings
        : api.pendingNotificationSettings() ?? undefined,
    });
    return granted && response.is_active;
  } catch {
    store.setState({ failed: true });
    if (typeof action === 'object') {
      const api = await import('@/core/notifications/settings');
      const device = await api.loadDeviceSettings().catch(() => undefined);
      if (device) store.setState({ settings: device.notification_settings });
    }
  } finally {
    store.setState({ busy: false });
    if (refreshPending) {
      refreshPending = false;
      void refreshNotificationSettings();
    }
  }
}

export function useNotificationSettings() {
  const granted = useNotificationPermission();
  const settings = store(s => s.settings);
  const busy = store(s => s.busy);
  const failed = store(s => s.failed);
  return { granted, settings, busy, failed };
}

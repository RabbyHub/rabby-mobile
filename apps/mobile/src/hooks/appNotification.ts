import { AppState } from 'react-native';
import { APP_FEATURE_SWITCH } from '@/constant';
import { getPreferenceSnapshot } from '@/core/serviceApi/preference';
import { notificationOpenApiStore } from '@/core/storage/openapiStore';
import { notificationCacheKey } from '@/core/storage/notificationHost';
import { zCreate } from '@/core/utils/reexports';
import { notificationEvents } from '@/core/notifications/data';
import { notificationPreferences } from '@/core/notifications/preferences';
import type { NotificationSettings } from '@/core/notifications/openapi';
import {
  checkNotificationPermission,
  openNotificationSettings,
  requestUngrantedNotificationPermission,
} from '@/core/notifications/switch';

type Edit = { category: keyof NotificationSettings; enabled: boolean };

const store = zCreate(() => ({
  hasSystemPermission: null as boolean | null,
  enabledTransactionNofification:
    getPreferenceSnapshot('enabledTransactionNofification') ?? false,
  cacheKey: notificationCacheKey(notificationOpenApiStore.host),
  edit: null as Edit | null,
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

let pendingPermissionReconcile = false;

export async function startCareAppNotificationPermissions() {
  if (!APP_FEATURE_SWITCH.transactionNotification) return;
  const update = async () => {
    const previous = store.getState().hasSystemPermission;
    const granted = await readPermission();
    const permissionChanged = previous !== null && previous !== granted;
    if (permissionChanged) {
      pendingPermissionReconcile = true;
    }
    if (notificationPreferences.getState().awaitingSettings && !granted) {
      notificationPreferences.setState({ awaitingSettings: false });
    }
    if (granted && notificationPreferences.getState().awaitingSettings) {
      await refreshNotificationSettings('enable');
    } else if (permissionChanged || pendingPermissionReconcile) {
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
  store.setState({
    cacheKey: notificationCacheKey(notificationOpenApiStore.host),
    edit: null,
    failed: false,
  });
  notificationEvents.emit('onNotificationHostChanged');
  void refreshNotificationSettings();
}

type Action = 'firstHome' | 'refresh' | 'enable' | Edit;

let refreshing = false;
let refreshPending = false;
export async function refreshNotificationSettings(action: Action = 'refresh') {
  if (!APP_FEATURE_SWITCH.transactionNotification) return;
  const background = action === 'refresh';
  if (store.getState().busy || (background && refreshing)) {
    if (background) refreshPending = true;
    return;
  }
  const host = notificationOpenApiStore.host;
  if (background) {
    refreshing = true;
    store.setState({ failed: false });
  } else {
    store.setState({
      busy: true,
      failed: false,
      edit: typeof action === 'object' ? action : null,
    });
  }
  try {
    let granted = await readPermission();
    if (action === 'firstHome' && granted) return;
    // A row may still look enabled just after permission was revoked in
    // Settings. Route the tap using the fresh permission, not the old render.
    const enablingCategory = typeof action === 'object' && action.enabled;
    if (
      !granted &&
      (action === 'firstHome' || action === 'enable' || enablingCategory)
    ) {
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
      if (granted === store.getState().hasSystemPermission) {
        pendingPermissionReconcile = false;
      }
      return;
    }
    // Preserve explicit opt-in if the activation request fails offline.
    if (granted && (action === 'enable' || action === 'firstHome')) {
      notificationPreferences.setState({ awaitingSettings: true });
    }
    const api = await import('@/core/notifications/settings');
    const optIn =
      granted && notificationPreferences.getState().awaitingSettings;
    if (host !== notificationOpenApiStore.host) return;
    const activation = optIn
      ? await api.enableDeviceNotifications()
      : undefined;
    if (activation)
      notificationPreferences.setState({ awaitingSettings: false });
    const response =
      granted && typeof action === 'object'
        ? await api.setNotificationCategory(
            action.category,
            action.enabled,
            host,
          )
        : activation ?? (await api.loadDeviceSettings());
    if (host !== notificationOpenApiStore.host) return;
    const appEnabled =
      getPreferenceSnapshot('enabledTransactionNofification') ?? false;
    store.setState({
      enabledTransactionNofification: appEnabled,
      failed: false,
    });
    if (
      pendingPermissionReconcile &&
      granted === store.getState().hasSystemPermission
    ) {
      pendingPermissionReconcile = false;
      if (granted && appEnabled && !activation) {
        notificationEvents.emit('onPermissionRestored');
      }
    }
    return granted && response.is_active;
  } catch {
    if (host !== notificationOpenApiStore.host) return;
    if (typeof action === 'object') {
      // Roll back immediately. A timed-out write may still have reached the server.
      store.setState({ edit: null, failed: true });
      void import('@/core/notifications/settings')
        .then(api => {
          if (host === notificationOpenApiStore.host)
            return api.loadDeviceSettings();
        })
        .catch(() => undefined);
    } else if (!store.getState().edit) {
      store.setState({ failed: true });
    }
  } finally {
    if (background) refreshing = false;
    else store.setState({ busy: false, edit: null });
    if (refreshPending && !refreshing && !store.getState().busy) {
      refreshPending = false;
      void refreshNotificationSettings();
    }
  }
}

export function useNotificationSettings() {
  const granted = useNotificationPermission();
  const cacheKey = store(s => s.cacheKey);
  const confirmed = notificationPreferences(s => s[cacheKey]);
  const edit = store(s => s.edit);
  const settings = edit
    ? {
        market: false,
        perps: false,
        ...confirmed,
        [edit.category]: edit.enabled,
      }
    : confirmed;
  const busy = store(s => s.busy);
  const failed = store(s => s.failed);
  return { granted, settings, busy, failed };
}

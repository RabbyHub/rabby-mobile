import { AppState, Platform } from 'react-native';

import { getPreferenceSnapshot } from '@/core/serviceApi/preference';
import DeviceUtils from '@/core/utils/device';
import {
  checkNotifications,
  openSettings,
  requestNotifications,
  RESULTS,
} from 'react-native-permissions';
import { IS_ANDROID, IS_IOS } from '@/core/native/utils';
import type { PushNotificationPermissions } from '@react-native-community/push-notification-ios';
import PushNotificationIOS from '@react-native-community/push-notification-ios';
import { APP_FEATURE_SWITCH } from '@/constant';
import { notificationPreferences } from './preferences';

export function iosCheckPermission(): Promise<PushNotificationPermissions> {
  return new Promise(resolve => {
    PushNotificationIOS.checkPermissions(permissions => {
      resolve(permissions);
    });
  });
}

export const checkNotificationPermission = async (): Promise<boolean> => {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return false;
  }

  if (Platform.OS === 'ios') {
    const settings = await iosCheckPermission();

    return settings.alert === true;
  }

  const granted = (await checkNotifications()).status === RESULTS.GRANTED;
  if (
    granted &&
    notificationPreferences.getState().androidNotificationBlocked
  ) {
    notificationPreferences.setState({ androidNotificationBlocked: false });
  }
  return granted;
};

export async function requestUngrantedNotificationPermission() {
  if (!APP_FEATURE_SWITCH.transactionNotification) return false;
  if (IS_IOS) {
    const status = await iosCheckPermission();
    if (status.authorizationStatus !== 0) return false;
  }
  // Android 12 and older have no runtime prompt. On newer Android versions
  // a suppressed request can still emit blur, so never request again once
  // the OS has reported BLOCKED.
  if (
    IS_ANDROID &&
    (!DeviceUtils.isGteAndroid(13) ||
      notificationPreferences.getState().androidNotificationBlocked)
  )
    return false;
  // A second Android denial can return BLOCKED even when the prompt was
  // shown. Only redirect if the system skipped the dialog altogether.
  let prompted = false;
  const listener = IS_ANDROID
    ? AppState.addEventListener('blur', () => {
        prompted = true;
      })
    : AppState.addEventListener('change', state => {
        if (state !== 'active') prompted = true;
      });
  try {
    const result = await requestNotifications(['alert', 'sound', 'badge']);
    if (IS_ANDROID && result.status === RESULTS.BLOCKED) {
      notificationPreferences.setState({ androidNotificationBlocked: true });
    }
    return (
      prompted ||
      result.status === RESULTS.GRANTED ||
      result.status === RESULTS.DENIED
    );
  } finally {
    listener.remove();
  }
}

export function openNotificationSettings() {
  return openSettings('notifications').catch(() => openSettings('application'));
}

export async function checkIfEnabledNotificationWithPermission(
  inputAppEnabled?: boolean,
) {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return {
      hasPermission: false,
      appEnabled: false,
      iosDisabledDueToForeground: false,
      enabled: false,
    };
  }

  const appEnabled =
    inputAppEnabled ??
    getPreferenceSnapshot('enabledTransactionNofification') ??
    false;

  const hasPermission = await checkNotificationPermission();
  // console.debug('[debug] checkIfEnabledNotificationWithPermission:: appEnabled, hasPermission', appEnabled, hasPermission);

  const iosDisabledDueToForeground =
    IS_IOS && AppState.isAvailable && AppState.currentState !== 'active';

  return {
    hasPermission,
    appEnabled: appEnabled,
    iosDisabledDueToForeground,
    enabled: appEnabled && hasPermission /*  && !iosDisabledDueToForeground */,
  };
}

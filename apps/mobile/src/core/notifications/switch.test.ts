function loadPermissions(ios: boolean, android13 = true) {
  jest.resetModules();
  const request = jest.fn();
  const prefs = { androidNotificationBlocked: false };
  jest.doMock('./preferences', () => ({
    notificationPreferences: {
      getState: () => prefs,
      setState: (patch: object) => Object.assign(prefs, patch),
    },
  }));
  const remove = jest.fn();
  let onBlur: () => void;
  const check = jest.fn();
  const openSettings = jest.fn().mockResolvedValue(undefined);
  const checkNotifications = jest.fn().mockResolvedValue({ status: 'blocked' });
  jest.doMock('react-native', () => ({
    Platform: { OS: ios ? 'ios' : 'android' },
    AppState: {
      addEventListener: (_event: string, cb: () => void) => {
        onBlur = cb;
        return { remove };
      },
    },
  }));
  jest.doMock('@/constant', () => ({
    APP_FEATURE_SWITCH: { transactionNotification: true },
  }));
  jest.doMock('@/core/native/utils', () => ({ IS_IOS: ios, IS_ANDROID: !ios }));
  jest.doMock('@/core/serviceApi/preference', () => ({}));
  jest.doMock('@/core/utils/device', () => ({ isGteAndroid: () => android13 }));
  jest.doMock('@react-native-community/push-notification-ios', () => ({
    checkPermissions: check,
  }));
  jest.doMock('react-native-permissions', () => ({
    RESULTS: { BLOCKED: 'blocked', DENIED: 'denied', GRANTED: 'granted' },
    requestNotifications: request,
    checkNotifications,
    openSettings,
  }));
  const api = require('./switch') as typeof import('./switch');
  return {
    ...api,
    request,
    check,
    checkNotifications,
    openSettings,
    prefs,
    remove,
    blur: () => onBlur(),
  };
}

it('asks iOS once and uses settings after denial', async () => {
  const api = loadPermissions(true);
  api.check
    .mockImplementationOnce(cb => cb({ authorizationStatus: 0 }))
    .mockImplementationOnce(cb => cb({ authorizationStatus: 1 }));
  api.request.mockImplementation(async () => {
    api.blur();
    return { status: 'blocked' };
  });
  expect(await api.requestUngrantedNotificationPermission()).toBe(true);
  expect(await api.requestUngrantedNotificationPermission()).toBe(false);
  expect(api.request).toHaveBeenCalledTimes(1);
  expect(api.remove).toHaveBeenCalledTimes(1);
});

it('detects Android 12 notifications disabled in system settings', async () => {
  const api = loadPermissions(false, false);
  expect(await api.checkNotificationPermission()).toBe(false);
  expect(await api.requestUngrantedNotificationPermission()).toBe(false);
  expect(api.request).not.toHaveBeenCalled();
  await api.openNotificationSettings();
  expect(api.openSettings).toHaveBeenCalledWith('notifications');
});

it('distinguishes an Android denial from a suppressed permission prompt', async () => {
  const api = loadPermissions(false);
  api.request
    .mockResolvedValueOnce({ status: 'denied' })
    .mockImplementationOnce(async () => {
      api.blur();
      return { status: 'blocked' };
    })
    .mockImplementationOnce(async () => {
      // A suppressed system request may still briefly take focus.
      api.blur();
      return { status: 'blocked' };
    });
  expect(await api.requestUngrantedNotificationPermission()).toBe(true);
  expect(await api.requestUngrantedNotificationPermission()).toBe(true);
  expect(await api.requestUngrantedNotificationPermission()).toBe(false);
  expect(api.request).toHaveBeenCalledTimes(2);
  expect(api.remove).toHaveBeenCalledTimes(2);
});

it('falls back to the app page if Android cannot open notification settings', async () => {
  const api = loadPermissions(false, false);
  api.openSettings.mockRejectedValueOnce(new Error('unsupported'));
  await api.openNotificationSettings();
  expect(api.openSettings.mock.calls).toEqual([
    ['notifications'],
    ['application'],
  ]);
});

it('uses a saved block after restart and clears it once permission is granted', async () => {
  const api = loadPermissions(false);
  api.prefs.androidNotificationBlocked = true;
  expect(await api.requestUngrantedNotificationPermission()).toBe(false);
  expect(api.request).not.toHaveBeenCalled();
  api.checkNotifications.mockResolvedValueOnce({ status: 'granted' });
  expect(await api.checkNotificationPermission()).toBe(true);
  expect(api.prefs.androidNotificationBlocked).toBe(false);
});

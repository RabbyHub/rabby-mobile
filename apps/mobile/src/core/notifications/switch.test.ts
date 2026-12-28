function loadPermissions(ios: boolean, android13 = true) {
  jest.resetModules();
  const request = jest.fn();
  const remove = jest.fn();
  let onBlur: () => void;
  const check = jest.fn();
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
    checkNotifications: async () => ({ status: 'blocked' }),
  }));
  const api = require('./switch') as typeof import('./switch');
  return { ...api, request, check, remove, blur: () => onBlur() };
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
});

it('distinguishes an Android denial from a suppressed permission prompt', async () => {
  const api = loadPermissions(false);
  api.request
    .mockResolvedValueOnce({ status: 'denied' })
    .mockImplementationOnce(async () => {
      api.blur();
      return { status: 'blocked' };
    })
    .mockResolvedValueOnce({ status: 'blocked' });
  expect(await api.requestUngrantedNotificationPermission()).toBe(true);
  expect(await api.requestUngrantedNotificationPermission()).toBe(true);
  expect(await api.requestUngrantedNotificationPermission()).toBe(false);
  expect(api.remove).toHaveBeenCalledTimes(3);
});

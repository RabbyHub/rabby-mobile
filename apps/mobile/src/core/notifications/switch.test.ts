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
  const listeners: Record<string, Array<(...args: any[]) => void>> = {};
  const appState = {
    currentState: 'active' as string,
    addEventListener: (event: string, cb: (...args: any[]) => void) => {
      (listeners[event] ||= []).push(cb);
      return { remove };
    },
  };
  const sendIntent = jest.fn().mockResolvedValue(undefined);
  const linkingOpenSettings = jest.fn().mockResolvedValue(undefined);
  const check = jest.fn();
  const openSettings = jest.fn().mockResolvedValue(undefined);
  const checkNotifications = jest.fn().mockResolvedValue({ status: 'blocked' });
  jest.doMock('react-native', () => ({
    Platform: { OS: ios ? 'ios' : 'android' },
    AppState: appState,
    Linking: {
      sendIntent,
      openSettings: linkingOpenSettings,
    },
  }));
  jest.doMock('@/constant', () => ({
    APP_FEATURE_SWITCH: { transactionNotification: true },
    APPLICATION_ID: 'com.debank.rabbymobile.regression',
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
  const emit = (event: string, ...args: any[]) => {
    listeners[event]?.forEach(cb => cb(...args));
  };
  return {
    ...api,
    request,
    check,
    checkNotifications,
    openSettings,
    sendIntent,
    linkingOpenSettings,
    appState,
    prefs,
    remove,
    blur: () => {
      emit('blur');
      emit('change', 'background');
    },
    emit,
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
  api.sendIntent.mockImplementationOnce(async () => {
    api.appState.currentState = 'background';
    api.emit('blur');
    api.emit('change', 'background');
  });
  await api.openNotificationSettings();
  expect(api.sendIntent).toHaveBeenCalledWith(
    'android.settings.APP_NOTIFICATION_SETTINGS',
    [
      {
        key: 'android.provider.extra.APP_PACKAGE',
        value: 'com.debank.rabbymobile.regression',
      },
      {
        key: 'app_package',
        value: 'com.debank.rabbymobile.regression',
      },
    ],
  );
  expect(api.linkingOpenSettings).not.toHaveBeenCalled();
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

it('falls back to Linking.openSettings if Android cannot open notification settings', async () => {
  const api = loadPermissions(false, false);
  api.sendIntent.mockRejectedValueOnce(new Error('unresolvable'));
  api.openSettings.mockRejectedValueOnce(new Error('unsupported'));
  await api.openNotificationSettings();
  expect(api.openSettings).toHaveBeenCalledWith('notifications');
  expect(api.linkingOpenSettings).toHaveBeenCalledTimes(1);
});

it('falls back to Linking.openSettings when Android notification settings silently stays in app', async () => {
  jest.useFakeTimers();
  try {
    const api = loadPermissions(false, false);
    const pending = api.openNotificationSettings();
    await jest.advanceTimersByTimeAsync(600);
    await pending;
    expect(api.sendIntent).toHaveBeenCalledTimes(1);
    expect(api.linkingOpenSettings).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('falls back to Linking.openSettings when Android notification intent briefly blurs and bounces back', async () => {
  jest.useFakeTimers();
  try {
    const api = loadPermissions(false, false);
    api.sendIntent.mockImplementationOnce(async () => {
      api.emit('blur');
      api.emit('focus');
    });
    const pending = api.openNotificationSettings();
    await jest.advanceTimersByTimeAsync(600);
    await pending;
    expect(api.linkingOpenSettings).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('runs the app-details fallback only once when every settings launcher fails', async () => {
  jest.useFakeTimers();
  try {
    const api = loadPermissions(false, false);
    api.linkingOpenSettings.mockRejectedValue(new Error('linking failed'));
    api.openSettings.mockRejectedValue(new Error('permissions failed'));
    const pending = api.openNotificationSettings().catch(error => error);
    await jest.advanceTimersByTimeAsync(600);
    const error = await pending;
    expect(error).toBeInstanceOf(Error);
    expect(api.linkingOpenSettings).toHaveBeenCalledTimes(1);
    expect(api.openSettings).toHaveBeenCalledTimes(1);
    expect(api.openSettings).toHaveBeenCalledWith('application');
  } finally {
    jest.useRealTimers();
  }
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

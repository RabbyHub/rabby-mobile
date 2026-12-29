function scenario(initiallyGranted: boolean, grantOnRequest: boolean) {
  jest.resetModules();
  let permission = initiallyGranted;
  const preferences = { awaitingSettings: false };
  const openSettings = jest.fn();
  const request = jest.fn(async () => {
    permission = grantOnRequest;
    return false;
  });
  const enable = jest.fn(async () => ({
    success: true,
    is_active: true,
    notification_settings: { market: true, perps: true },
  }));
  jest.doMock('@/constant', () => ({
    APP_FEATURE_SWITCH: { transactionNotification: true },
  }));
  jest.doMock('@/core/utils/reexports', () => ({
    zCreate: require('zustand').create,
  }));
  jest.doMock('@/core/serviceApi/preference', () => ({
    getPreferenceSnapshot: () => false,
  }));
  jest.doMock('@/core/notifications/data', () => ({}));
  jest.doMock('@/core/notifications/preferences', () => ({
    notificationPreferences: {
      getState: () => preferences,
      setState: (state: object) => Object.assign(preferences, state),
    },
  }));
  jest.doMock('@/core/notifications/switch', () => ({
    checkNotificationPermission: async () => permission,
    requestUngrantedNotificationPermission: request,
    openNotificationSettings: openSettings,
  }));
  jest.doMock('@/core/notifications/settings', () => ({
    enableDeviceNotifications: enable,
  }));
  const { refreshNotificationSettings: run } =
    require('./appNotification') as typeof import('./appNotification');
  return { run, request, enable, openSettings, preferences };
}

it('requests permission on guide opt-in and activates once on grant', async () => {
  const { run, request, enable, openSettings } = scenario(false, true);
  await Promise.all([run('firstHome'), run('firstHome')]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(enable).toHaveBeenCalledTimes(1);
  expect(openSettings).not.toHaveBeenCalled();
});

it('redirects to settings when the OS skips the guide permission request', async () => {
  const { run, enable, openSettings } = scenario(false, false);
  await run('firstHome');
  expect(enable).not.toHaveBeenCalled();
  expect(openSettings).toHaveBeenCalledTimes(1);
});

it('leaves prior permission and opt-in decisions alone', async () => {
  const { run, request, enable } = scenario(true, false);
  await run('firstHome');
  expect(request).not.toHaveBeenCalled();
  expect(enable).not.toHaveBeenCalled();
});

it('retries activation after a grant while offline', async () => {
  const { run, enable, preferences } = scenario(false, true);
  enable.mockRejectedValueOnce(new Error('offline'));
  await run('firstHome');
  expect(preferences.awaitingSettings).toBe(true);
  await run();
  expect(enable).toHaveBeenCalledTimes(2);
  expect(preferences.awaitingSettings).toBe(false);
});

it('does not redirect after a user declines a visible permission dialog', async () => {
  const { run, request, enable, openSettings } = scenario(false, false);
  request.mockResolvedValueOnce(true);
  await run('firstHome');
  expect(enable).not.toHaveBeenCalled();
  expect(openSettings).not.toHaveBeenCalled();
});

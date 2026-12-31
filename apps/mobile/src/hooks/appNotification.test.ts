function scenario(
  initiallyGranted: boolean,
  grantOnRequest: boolean,
  initiallyOptedIn = false,
) {
  jest.resetModules();
  let permission = initiallyGranted;
  let appEnabled = initiallyOptedIn;
  let onAppStateChange: ((state: string) => void) | undefined;
  const preferences = {
    awaitingSettings: false,
    productionSettings: { market: false, perps: true },
    alphaSettings: { market: true, perps: false },
  };
  const host = { host: 'https://api.rabby.io' };
  const load = jest.fn();
  const save = jest.fn();
  const emit = jest.fn();
  jest.doMock('react-native', () => ({
    AppState: {
      addEventListener: (_event: string, cb: (state: string) => void) => {
        onAppStateChange = cb;
        return { remove: jest.fn() };
      },
    },
  }));
  jest.doMock('@/core/storage/openapiStore', () => ({
    notificationOpenApiStore: host,
  }));
  const openSettings = jest.fn();
  const request = jest.fn(async () => {
    permission = grantOnRequest;
    return false;
  });
  const enable = jest.fn(async () => {
    appEnabled = true;
    return {
      success: true,
      is_active: true,
      notification_settings: { market: true, perps: true },
    };
  });
  jest.doMock('@/constant', () => ({
    APP_FEATURE_SWITCH: { transactionNotification: true },
  }));
  jest.doMock('@/core/utils/reexports', () => ({
    zCreate: (init: () => object) => {
      const state = require('zustand/vanilla').createStore(init);
      return Object.assign(
        (selector: (s: object) => unknown) => selector(state.getState()),
        state,
      );
    },
  }));
  jest.doMock('@/core/serviceApi/preference', () => ({
    getPreferenceSnapshot: () => appEnabled,
  }));
  jest.doMock('@/core/notifications/data', () => ({
    notificationEvents: { emit },
  }));
  jest.doMock('@/core/notifications/preferences', () => ({
    notificationPreferences: Object.assign(
      (select: (s: typeof preferences) => unknown) => select(preferences),
      {
        getState: () => preferences,
        setState: (state: object) => Object.assign(preferences, state),
      },
    ),
  }));
  jest.doMock('@/core/notifications/switch', () => ({
    checkNotificationPermission: async () => permission,
    requestUngrantedNotificationPermission: request,
    openNotificationSettings: openSettings,
  }));
  jest.doMock('@/core/notifications/settings', () => ({
    enableDeviceNotifications: enable,
    loadDeviceSettings: load,
    setNotificationCategory: save,
    switchNotificationHost: async (next: string) => {
      host.host = next;
      return true;
    },
  }));
  const {
    refreshNotificationSettings: run,
    startCareAppNotificationPermissions: startCare,
    useNotificationSettings: snapshot,
    syncNotificationHost,
  } = require('./appNotification') as typeof import('./appNotification');
  return {
    run,
    startCare,
    request,
    enable,
    openSettings,
    preferences,
    snapshot,
    load,
    save,
    emit,
    syncNotificationHost,
    setPermission: (next: boolean) => {
      permission = next;
    },
    foreground: () => {
      onAppStateChange?.('active');
    },
  };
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

it('shows persisted choices while refreshing and rolls back a failed edit even offline', async () => {
  const { run, snapshot, preferences, load, save } = scenario(true, false);
  const confirmed = { market: false, perps: true };
  expect(snapshot().settings).toEqual(confirmed);
  let finish!: () => void;
  load
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = () => resolve({ is_active: true });
        }),
    )
    .mockRejectedValue(new Error('offline'));
  save.mockRejectedValue(new Error('offline'));
  const refresh = run();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(snapshot().busy).toBe(false);
  const edit = run({ category: 'market', enabled: true });
  expect(snapshot().settings).toEqual({ market: true, perps: true });
  expect(preferences.productionSettings).toEqual(confirmed);
  finish();
  await Promise.all([refresh, edit]);
  expect(snapshot()).toMatchObject({
    settings: confirmed,
    failed: true,
    busy: false,
  });
});

it('shows only the selected environment cache when a host refresh fails', async () => {
  const { snapshot, syncNotificationHost, load, preferences } = scenario(
    true,
    false,
  );
  load.mockRejectedValue(new Error('offline'));
  await syncNotificationHost('https://alpha.rabby.io');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(snapshot()).toMatchObject({
    settings: preferences.alphaSettings,
    failed: true,
  });
});

it('opens system settings if permission was revoked after rendering an enabled row', async () => {
  const { run, openSettings, save } = scenario(false, false);
  await run({ category: 'market', enabled: true });
  expect(openSettings).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveBeenCalled();
});

it('does not prompt or change the opt-in when turning off a stale switch', async () => {
  const { run, openSettings, request, enable } = scenario(false, false);
  await run({ category: 'perps', enabled: false });
  expect(request).not.toHaveBeenCalled();
  expect(openSettings).not.toHaveBeenCalled();
  expect(enable).not.toHaveBeenCalled();
});

it('retries permission restoration on the next foreground after an offline failure', async () => {
  const { startCare, setPermission, foreground, load, emit, snapshot } =
    scenario(false, false, true);
  load
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ is_active: true });

  await startCare();
  expect(load).not.toHaveBeenCalled();

  setPermission(true);
  foreground();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(load).toHaveBeenCalledTimes(1);
  expect(emit).not.toHaveBeenCalled();
  expect(snapshot().failed).toBe(true);

  foreground();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(load).toHaveBeenCalledTimes(2);
  expect(emit).toHaveBeenCalledWith('onPermissionRestored');
  expect(snapshot().failed).toBe(false);

  foreground();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(load).toHaveBeenCalledTimes(2);
});

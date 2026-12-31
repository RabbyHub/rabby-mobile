function loadRegisterModule({
  unlocked = false,
  apnsToken = null,
  notificationEnabled = true,
  launchNotification = null,
}: {
  unlocked?: boolean;
  apnsToken?: string | null;
  notificationEnabled?: boolean;
  launchNotification?: { getData: () => Record<string, unknown> } | null;
} = {}) {
  jest.resetModules();

  const mockBindDevice = jest.fn(async (_params: unknown) => ({}));
  const mockSetDeviceActiveStatus = jest.fn(async (_params: unknown) => ({}));
  const mockPublishTap = jest.fn();
  const mockSubscribe = jest.fn();
  const notificationSwitch = { enabled: notificationEnabled };
  const iosListeners: Record<string, (payload: unknown) => unknown> = {};

  jest.doMock('react-native', () => ({
    Platform: { OS: 'ios' },
    AppState: { isAvailable: true, currentState: 'active' },
  }));
  jest.doMock('@react-native-firebase/messaging', () => ({
    __esModule: true,
    default: () => ({ getAPNSToken: async () => apnsToken }),
  }));
  jest.doMock('@react-native-community/push-notification-ios', () => ({
    __esModule: true,
    default: {
      addEventListener: (
        type: string,
        handler: (payload: unknown) => unknown,
      ) => {
        iosListeners[type] = handler;
      },
      removeEventListener: jest.fn(),
      getInitialNotification: async () => launchNotification,
    },
  }));
  jest.doMock('@/constant', () => ({
    APP_FEATURE_SWITCH: { transactionNotification: true },
  }));
  jest.doMock('@/core/serviceApi/keyring', () => ({
    isKeyringUnlockedSnapshot: () => unlocked,
  }));
  jest.doMock('../native/utils', () => ({ IS_IOS: true }));
  jest.doMock('../serviceApi/preference', () => ({}));
  jest.doMock('../storage/mmkv', () => ({
    zustandByMMKV: jest.fn(),
    zMutativeByMMKV: () => ({ setState: jest.fn() }),
  }));
  jest.doMock('../utils/reexports', () => ({
    zCreate: () => ({ setState: jest.fn() }),
    zMutative: (initializer: unknown) => initializer,
  }));
  jest.doMock('../apis/account', () => ({
    accountEvents: { addListener: jest.fn() },
  }));
  jest.doMock('./openapi', () => ({
    notificationOpenapi: {
      bindDevice: (params: unknown) => mockBindDevice(params),
      setDeviceActiveStatus: (params: unknown) =>
        mockSetDeviceActiveStatus(params),
    },
  }));
  jest.doMock('./switch', () => ({
    checkIfEnabledNotificationWithPermission: async () => ({
      enabled: notificationSwitch.enabled,
    }),
    iosCheckPermission: async () => ({ alert: true }),
  }));
  jest.doMock('./data', () => ({
    notificationEvents: { emit: mockPublishTap, subscribe: mockSubscribe },
    parseRemoteData: () => ({ _parseSuccess: true }),
  }));
  jest.doMock('./utils', () => ({
    getTopMyAccountsOnNotifications: async () => ({
      top100Addresses: ['0x1'],
    }),
  }));

  const registerModule = require('./register') as typeof import('./register');
  const { perfEvents } =
    require('../utils/perf') as typeof import('../utils/perf');

  return {
    ...registerModule,
    perfEvents,
    iosListeners,
    mockBindDevice,
    mockSetDeviceActiveStatus,
    mockPublishTap,
    mockSubscribe,
    notificationSwitch,
  };
}

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('core/notifications/register', () => {
  afterEach(() => {
    jest.resetModules();
  });

  it('binds right away when the wallet is already unlocked', async () => {
    const { startBindPushServerOnDemand, mockBindDevice } = loadRegisterModule({
      unlocked: true,
    });

    await startBindPushServerOnDemand('token');
    await flushPromises();

    expect(mockBindDevice).toHaveBeenCalledTimes(1);
    expect(mockBindDevice).toHaveBeenCalledWith({
      platform: 'ios',
      pushToken: 'token',
      userAddrs: ['0x1'],
    });
  });

  it('waits for the unlock when the wallet is still locked', async () => {
    const { startBindPushServerOnDemand, perfEvents, mockBindDevice } =
      loadRegisterModule();

    await startBindPushServerOnDemand('token');
    await flushPromises();
    expect(mockBindDevice).not.toHaveBeenCalled();

    perfEvents.emit('POST_UNLOCK_UI_READY', { isFirstTimeAfterLaunch: true });
    await flushPromises();
    expect(mockBindDevice).toHaveBeenCalledTimes(1);
  });

  it('does not bind while notifications are disabled', async () => {
    const { startBindPushServerOnDemand, perfEvents, mockBindDevice } =
      loadRegisterModule({ unlocked: true, notificationEnabled: false });

    await startBindPushServerOnDemand('token');
    perfEvents.emit('POST_UNLOCK_UI_READY', { isFirstTimeAfterLaunch: true });
    await flushPromises();

    expect(mockBindDevice).not.toHaveBeenCalled();
  });

  it('binds without repeating the activation request once the user enables notifications', async () => {
    const {
      startBindPushServerOnDemand,
      perfEvents,
      mockBindDevice,
      mockSetDeviceActiveStatus,
      notificationSwitch,
    } = loadRegisterModule({ unlocked: true, notificationEnabled: false });

    await startBindPushServerOnDemand('token');
    await flushPromises();
    expect(mockBindDevice).not.toHaveBeenCalled();

    notificationSwitch.enabled = true;
    perfEvents.emit('PREFERENCE_UPDATED', {
      key: 'enabledTransactionNofification',
      value: true,
    });
    await flushPromises();

    expect(mockBindDevice).toHaveBeenCalledTimes(1);
    expect(mockSetDeviceActiveStatus).not.toHaveBeenCalled();
  });

  it.each([
    [false, true, 0],
    [true, false, 0],
    [true, true, 1],
  ] as const)(
    'rebinds on host changes only when unlocked=%s and enabled=%s',
    async (unlocked, notificationEnabled, count) => {
      const { startBindPushServerOnDemand, mockBindDevice, mockSubscribe } =
        loadRegisterModule({ unlocked, notificationEnabled });
      await startBindPushServerOnDemand('token');
      await flushPromises();
      mockBindDevice.mockClear();
      const [, onChange] = mockSubscribe.mock.calls.find(
        ([event]) => event === 'onNotificationHostChanged',
      )!;
      onChange();
      await flushPromises();
      expect(mockBindDevice).toHaveBeenCalledTimes(count);
    },
  );

  it('reads the APNs token Firebase already holds', async () => {
    const { registerForPushNotifications } = loadRegisterModule({
      apnsToken: 'AB12',
    });

    await expect(registerForPushNotifications()).resolves.toEqual({
      pushToken: 'ab12',
    });
  });

  it('falls back to the register event while APNs registration is pending', async () => {
    const { registerForPushNotifications, iosListeners } = loadRegisterModule();

    const pending = registerForPushNotifications();
    await flushPromises();
    iosListeners.register('cd34');

    await expect(pending).resolves.toEqual({ pushToken: 'cd34' });
  });

  it('publishes the tap that cold-started the app exactly once', async () => {
    const tapped = {
      getData: () => ({
        userInteraction: 1,
        bizType: 'perps_market',
        bizJson: '{"coin":"BTC"}',
      }),
    };
    const { startSubscribePushNotifications, iosListeners, mockPublishTap } =
      loadRegisterModule({ launchNotification: tapped });

    await startSubscribePushNotifications();
    await flushPromises();
    expect(mockPublishTap).toHaveBeenCalledTimes(1);

    // The same tap arriving as an event is not a second tap...
    await iosListeners.localNotification(tapped);
    expect(mockPublishTap).toHaveBeenCalledTimes(1);
    // ...while every later one is.
    await iosListeners.localNotification(tapped);
    expect(mockPublishTap).toHaveBeenCalledTimes(2);
  });
});

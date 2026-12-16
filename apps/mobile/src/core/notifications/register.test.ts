function loadRegisterModule({
  unlocked = false,
  apnsToken = null,
}: {
  unlocked?: boolean;
  apnsToken?: string | null;
} = {}) {
  jest.resetModules();

  const mockBindDevice = jest.fn(async (_params: unknown) => ({}));
  const iosListeners: Record<string, (payload: string) => void> = {};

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
      addEventListener: (type: string, handler: (payload: string) => void) => {
        iosListeners[type] = handler;
      },
      removeEventListener: jest.fn(),
    },
  }));
  jest.doMock('@/constant', () => ({
    APP_FEATURE_SWITCH: { transactionNotification: true },
  }));
  jest.doMock('@/core/serviceApi/keyring', () => ({
    isKeyringUnlockedSnapshot: () => unlocked,
  }));
  jest.doMock('../native/utils', () => ({ IS_IOS: true }));
  jest.doMock('../storage/mmkv', () => ({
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
    },
  }));
  jest.doMock('./switch', () => ({
    checkIfEnabledNotificationWithPermission: jest.fn(),
    iosCheckPermission: async () => ({ alert: true }),
  }));
  jest.doMock('./data', () => ({
    notificationEvents: { emit: jest.fn() },
    parseRemoteData: jest.fn(),
  }));
  jest.doMock('./utils', () => ({
    getTopMyAccountsOnNotifications: async () => ({
      top100Addresses: ['0x1'],
    }),
  }));

  const registerModule = require('./register') as typeof import('./register');
  const { perfEvents } =
    require('../utils/perf') as typeof import('../utils/perf');

  return { ...registerModule, perfEvents, iosListeners, mockBindDevice };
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
});

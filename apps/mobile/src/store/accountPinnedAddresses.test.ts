import { WalletUnlockCancelledError } from '@/utils/walletUnlockError';

describe('accountStore pinned address hydration', () => {
  const persistedAddress = {
    address: '0xAbCd000000000000000000000000000000001234',
    brandName: 'Rabby',
  };

  const mockGetPinnedAddresses = jest.fn();
  const mockUpdatePinnedAddresses = jest.fn();
  const mockGetAllAccounts = jest.fn();
  const mockRemoveAddress = jest.fn();
  const mockFetchAllAccounts = jest.fn();
  const mockInvalidateFetchAllAccountsCache = jest.fn();
  const mockRunAfterHomePostStartupReady = jest.fn();
  const mockPerfSubscribe = jest.fn();
  const mockBindKeyringEvent = jest.fn(() => Promise.resolve());
  const mockBindKeyringStore = jest.fn(() => Promise.resolve());
  let resolvePinnedAddresses:
    | ((addresses: (typeof persistedAddress)[]) => void)
    | null;
  let accountStore: typeof import('./account').default;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    resolvePinnedAddresses = null;

    mockGetPinnedAddresses.mockImplementation(
      () =>
        new Promise<(typeof persistedAddress)[]>(resolve => {
          resolvePinnedAddresses = resolve;
        }),
    );
    mockUpdatePinnedAddresses.mockResolvedValue(undefined);
    mockRemoveAddress.mockResolvedValue(undefined);
    mockFetchAllAccounts.mockResolvedValue([]);
    mockRunAfterHomePostStartupReady.mockImplementation((cb: () => void) =>
      cb(),
    );
    mockPerfSubscribe.mockImplementation(() => ({ remove: jest.fn() }));
    mockBindKeyringEvent.mockResolvedValue(undefined);
    mockBindKeyringStore.mockResolvedValue(undefined);

    jest.doMock('react-native', () => ({
      InteractionManager: {
        runAfterInteractions: (callback: () => void) => callback(),
      },
    }));
    jest.doMock('@/core/utils/reexports', () => {
      const { create } = require('zustand');
      return {
        mCreate: <T>(input: T) => input,
        zCreate: create,
        zMutative: <T>(input: T) => input,
      };
    });
    jest.doMock('@/core/apis/account', () => ({
      accountEvents: { emit: jest.fn(), on: jest.fn() },
      fetchAllAccounts: (...args: unknown[]) => mockFetchAllAccounts(...args),
      invalidateFetchAllAccountsCache: (...args: unknown[]) =>
        mockInvalidateFetchAllAccountsCache(...args),
    }));
    jest.doMock('@/core/apis/mnemonic', () => ({
      getMnemonicAddressInfo: jest.fn(),
    }));
    jest.doMock('@/core/apis/address', () => ({
      getAllAccounts: () => mockGetAllAccounts(),
      removeAddress: (...args: unknown[]) => mockRemoveAddress(...args),
    }));
    jest.doMock('@/databases/entities/accountInfo', () => ({
      AccountInfoEntity: {
        deleteByAccount: jest.fn(),
        getAccountsAddedIn: jest.fn().mockResolvedValue([]),
        recordNewAccount: jest.fn(),
        trimExpiredAccounts: jest.fn(),
      },
    }));
    jest.doMock('@/databases/entities/base', () => ({
      EntityAccountBase: { buildDBId: jest.fn() },
    }));
    jest.doMock('@/databases/entities/_helpers', () => ({
      ormEvents: { on: jest.fn() },
    }));
    jest.doMock('@/databases/sync/assets', () => ({
      deleteDBResourceForAddress: jest.fn(),
    }));
    jest.doMock('@/core/serviceApi/keyring', () => ({
      bindKeyringEvent: (...args: unknown[]) => mockBindKeyringEvent(...args),
      bindKeyringStore: (...args: unknown[]) => mockBindKeyringStore(...args),
    }));
    jest.doMock('@/core/serviceApi/preference', () => ({
      clearNeedsBackupReminder: jest.fn(),
      getPinnedAddresses: (...args: unknown[]) =>
        mockGetPinnedAddresses(...args),
      getPinnedAddressSnapshot: () => [],
      setNeedsBackupReminder: jest.fn(),
      updatePinnedAddresses: (...args: unknown[]) =>
        mockUpdatePinnedAddresses(...args),
    }));
    jest.doMock('@/core/serviceApi/transactionHistory', () => ({
      transactionHistoryServiceApi: { clearSuccessAndFailList: jest.fn() },
    }));
    jest.doMock('@/core/utils/perf', () => ({
      perfEvents: {
        subscribe: (...args: unknown[]) => mockPerfSubscribe(...args),
      },
    }));
    jest.doMock('@/utils/events', () => ({
      EVENT_SWITCH_ACCOUNT: 'EVENT_SWITCH_ACCOUNT',
      eventBus: { on: jest.fn() },
    }));
    jest.doMock('@rabby-wallet/base-utils/dist/isomorphic/address', () => ({
      isSameAddress: (left: string, right: string) =>
        left.toLowerCase() === right.toLowerCase(),
    }));
    jest.doMock('@rabby-wallet/keyring-utils', () => ({
      KEYRING_TYPE: { HdKeyring: 'HdKeyring' },
    }));
    jest.doMock('@/hooks/historyTokenDict', () => ({
      updateHistoryTimeSingleAddress: jest.fn(),
    }));
    jest.doMock('@/utils/autoLoginGasAccount', () => ({
      checkAddedAccountsGasAccountIfNeeded: jest.fn(),
    }));
    jest.doMock('@/core/utils/homeStartupReady', () => ({
      runAfterHomePostStartupReady: (...args: unknown[]) =>
        mockRunAfterHomePostStartupReady(...args),
    }));

    accountStore = require('./account').default;
  });

  it('hydrates after delayed service readiness and prevents a duplicate pin', async () => {
    expect(accountStore.getState().pinnedAddresses).toEqual([]);

    const firstHydration = accountStore.ensurePinnedAddressesHydrated();
    const concurrentHydration = accountStore.ensurePinnedAddressesHydrated();

    expect(mockGetPinnedAddresses).toHaveBeenCalledTimes(1);
    resolvePinnedAddresses?.([persistedAddress]);

    await expect(firstHydration).resolves.toEqual([persistedAddress]);
    await expect(concurrentHydration).resolves.toEqual([persistedAddress]);
    expect(accountStore.getState().pinnedAddresses).toEqual([persistedAddress]);

    await accountStore.togglePinAddressAsync({
      ...persistedAddress,
      nextPinned: true,
    });

    expect(mockGetPinnedAddresses).toHaveBeenCalledTimes(1);
    expect(mockUpdatePinnedAddresses).toHaveBeenCalledWith([persistedAddress]);
    expect(accountStore.getState().pinnedAddresses).toEqual([persistedAddress]);
  });

  it.each([
    new WalletUnlockCancelledError(),
    new Error('Account removal failed'),
  ])('preserves the pin and account when removal rejects: %s', async error => {
    const account = { ...persistedAddress, type: 'Ledger Hardware' as const };
    mockGetAllAccounts.mockResolvedValue([account]);
    mockGetPinnedAddresses.mockResolvedValue([persistedAddress]);
    mockRemoveAddress.mockRejectedValue(error);
    await accountStore.ensurePinnedAddressesHydrated();
    accountStore.setAccounts([account]);

    await expect(accountStore.removeAccount(account)).rejects.toBe(error);

    expect(accountStore.getState().accounts).toEqual([account]);
    expect(accountStore.getState().pinnedAddresses).toEqual([persistedAddress]);
    expect(mockUpdatePinnedAddresses).not.toHaveBeenCalled();
    expect(mockFetchAllAccounts).not.toHaveBeenCalled();
  });

  it('unpins and refreshes the account list after successful removal', async () => {
    const account = { ...persistedAddress, type: 'Ledger Hardware' as const };
    mockGetAllAccounts.mockResolvedValue([account]);
    mockGetPinnedAddresses.mockResolvedValue([persistedAddress]);
    await accountStore.ensurePinnedAddressesHydrated();
    accountStore.setAccounts([account]);
    mockRemoveAddress.mockImplementationOnce(async () => {
      expect(accountStore.getState().pinnedAddresses).toEqual([
        persistedAddress,
      ]);
      expect(mockUpdatePinnedAddresses).not.toHaveBeenCalled();
    });

    await accountStore.removeAccount(account);

    expect(mockUpdatePinnedAddresses).toHaveBeenCalledWith([]);
    expect(accountStore.getState().pinnedAddresses).toEqual([]);
    expect(mockFetchAllAccounts).toHaveBeenCalledWith({ force: true });
    expect(accountStore.getState().accounts).toEqual([]);
  });

  it('hydrates pinned addresses after Home post-startup ready on POST_UNLOCK_UI_READY', async () => {
    jest.useFakeTimers();
    try {
      let postUnlockListener: (() => void) | undefined;
      mockPerfSubscribe.mockImplementation(
        (event: string, listener: () => void) => {
          if (event === 'POST_UNLOCK_UI_READY') {
            postUnlockListener = listener;
          }
          return { remove: jest.fn() };
        },
      );
      mockGetPinnedAddresses.mockResolvedValueOnce([persistedAddress]);

      accountStore.startLifecycle();
      expect(postUnlockListener).toBeDefined();

      postUnlockListener?.();
      await Promise.resolve();
      await Promise.resolve();

      expect(mockRunAfterHomePostStartupReady).toHaveBeenCalled();
      expect(mockGetPinnedAddresses).toHaveBeenCalledTimes(1);
      expect(accountStore.getState().pinnedAddresses).toEqual([
        persistedAddress,
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('re-runs a forced fetch when fetchAccounts({ force: true }) arrives while a stale fetch is in flight', async () => {
    const staleList = [
      {
        address: '0x1111111111111111111111111111111111111111',
        type: 'Simple Key Pair' as const,
        brandName: 'Private Key',
        aliasName: 'Old',
      },
    ];
    const freshList = [
      ...staleList,
      {
        address: '0x2222222222222222222222222222222222222222',
        type: 'Gnosis' as const,
        brandName: 'Gnosis',
        aliasName: 'Safe 1',
      },
    ];
    let resolveStale!: (list: typeof staleList) => void;
    mockFetchAllAccounts
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveStale = resolve;
          }),
      )
      .mockResolvedValueOnce(freshList);

    const firstCall = accountStore.fetchAccounts();
    const forcedCall = accountStore.fetchAccounts({ force: true });

    resolveStale(staleList);
    const [firstResult, forcedResult] = await Promise.all([
      firstCall,
      forcedCall,
    ]);

    expect(mockFetchAllAccounts).toHaveBeenCalledTimes(2);
    expect(mockFetchAllAccounts).toHaveBeenLastCalledWith({ force: true });
    expect(mockInvalidateFetchAllAccountsCache).toHaveBeenCalled();
    expect(firstResult).toEqual(freshList);
    expect(forcedResult).toEqual(freshList);
    expect(accountStore.getState().accounts).toEqual(freshList);
  });
});

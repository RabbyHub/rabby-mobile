type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
};

type MockAccountState = {
  accounts: Array<{
    address: string;
    type: string;
    brandName: string;
  }>;
  hasFetchedAccounts: boolean;
  isFetchingAccounts?: boolean;
  pinnedAddresses: Array<{
    address: string;
    brandName: string;
  }>;
};

const createDeferred = (): Deferred => {
  let resolve!: () => void;
  const promise = new Promise<void>(nextResolve => {
    resolve = nextResolve;
  });

  return {
    promise,
    resolve,
  };
};

const flushPromises = () =>
  new Promise<void>(resolve => {
    setImmediate(resolve);
  });

describe('account balance selection lifecycle', () => {
  const mockHydrateCachedBalancesForAccounts = jest.fn();
  const mockBatchGetTotalBalance = jest.fn();
  const mockApplyAccountBalanceSelectionSnapshot = jest.fn();
  const mockReconcileHomeActiveAddress = jest.fn();
  const mockFilterMyAccounts = jest.fn(
    (accounts: MockAccountState['accounts']) => accounts,
  );
  const mockFilterOutTop10Accounts = jest.fn(
    (accounts: Array<{ address: string }>) => ({
      top10Accounts: accounts.slice(0, 10),
      top10Addresses: accounts.slice(0, 10).map(account => account.address),
      top10Records: new Set(
        accounts.slice(0, 10).map(account => account.address.toLowerCase()),
      ),
      restAccounts: accounts.slice(10),
    }),
  );
  const mockFilterOutTopAccounts = jest.fn(
    (
      accounts: Array<{ address: string }>,
      options: { topCount: number; gatherSameAddress: boolean },
    ) => {
      const topRecords = new Set<string>();
      accounts.forEach(account => {
        if (topRecords.size < options.topCount) {
          topRecords.add(account.address.toLowerCase());
        }
      });
      const topAccounts = options.gatherSameAddress
        ? accounts.filter(account =>
            topRecords.has(account.address.toLowerCase()),
          )
        : accounts.slice(0, options.topCount);
      const restAccounts = options.gatherSameAddress
        ? accounts.filter(
            account => !topRecords.has(account.address.toLowerCase()),
          )
        : accounts.slice(options.topCount);

      return {
        topAccounts,
        topAddresses: Array.from(topRecords),
        topRecords,
        restAccounts,
      };
    },
  );
  const mockGetAccountList = jest.fn();
  const mockSortAccountList = jest.fn((accounts: unknown[]) => accounts);
  const mockSubscribeHomeAssetSelectionSettings = jest.fn();
  let homeAssetSelectionSettings = {
    topN: 10,
    includeWatchAddresses: false,
  };

  let accountSubscriber: ((state: MockAccountState) => void) | undefined;
  let accountState: MockAccountState;
  let homeActiveAddressState: {
    mode: 'all' | 'single';
    singleAccount: {
      address: string;
      type: string;
      brandName: string;
    } | null;
  };
  let homeActiveAddressSubscriber: (() => void) | undefined;
  let homeAssetSelectionSettingsSubscriber:
    | ((settings: typeof homeAssetSelectionSettings) => void)
    | undefined;
  let committedAddresses: string[];
  let mockKeyringUnlocked = true;
  let mockUnlockSessionValid = false;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    mockKeyringUnlocked = true;
    mockUnlockSessionValid = false;
    accountSubscriber = undefined;
    homeActiveAddressSubscriber = undefined;
    homeActiveAddressState = {
      mode: 'all',
      singleAccount: null,
    };
    committedAddresses = [];
    homeAssetSelectionSettings = {
      topN: 10,
      includeWatchAddresses: false,
    };
    homeAssetSelectionSettingsSubscriber = undefined;
    accountState = {
      accounts: [],
      hasFetchedAccounts: false,
      pinnedAddresses: [],
    };
    mockSubscribeHomeAssetSelectionSettings.mockImplementation(listener => {
      homeAssetSelectionSettingsSubscriber = listener;
      return jest.fn();
    });

    jest.doMock('@/core/apis/account', () => ({
      filterMyAccounts: mockFilterMyAccounts,
      filterOutTop10Accounts: mockFilterOutTop10Accounts,
      filterOutTopAccounts: mockFilterOutTopAccounts,
      getAccountList: mockGetAccountList,
      sortAccountList: mockSortAccountList,
    }));
    jest.doMock('@/hooks/appSettings', () => ({
      getHomeAssetSelectionSettings: () => homeAssetSelectionSettings,
      getHomeAssetSelectionSettingsKey: () =>
        `${homeAssetSelectionSettings.topN}:${homeAssetSelectionSettings.includeWatchAddresses}`,
      isHomeAssetSelectionExperimentEnabled: (
        settings = homeAssetSelectionSettings,
      ) => settings.topN !== 10 || settings.includeWatchAddresses,
      subscribeHomeAssetSelectionSettings:
        mockSubscribeHomeAssetSelectionSettings,
    }));
    jest.doMock('@/core/apis/lock', () => ({
      isUnlockSessionValid: () => mockUnlockSessionValid,
    }));
    jest.doMock('@/core/serviceApi/keyring', () => ({
      bindKeyringEventAfterRegistration: jest.fn(),
      isKeyringUnlockedSnapshot: () => mockKeyringUnlocked,
    }));
    jest.doMock('@/core/utils/androidTrace', () => ({
      traceAndroidInstant: jest.fn(),
    }));
    jest.doMock('./account', () => ({
      __esModule: true,
      default: {
        getState: () => accountState,
        subscribe: (subscriber: typeof accountSubscriber) => {
          accountSubscriber = subscriber;
          return jest.fn();
        },
      },
    }));
    jest.doMock('./balance', () => ({
      __esModule: true,
      default: {
        hydrateCachedBalancesForAccounts: (...args: unknown[]): Promise<void> =>
          mockHydrateCachedBalancesForAccounts(...args),
        batchGetTotalBalance: (...args: unknown[]): Promise<void> =>
          mockBatchGetTotalBalance(...args),
      },
      applyAccountBalanceSelectionSnapshot: async (
        snapshot: {
          selectedAccounts: unknown[];
          selectedAddresses: string[];
        },
        options: {
          hydrate: boolean;
        },
      ) => {
        if (options.hydrate) {
          await mockHydrateCachedBalancesForAccounts(snapshot.selectedAccounts);
        }
        committedAddresses = snapshot.selectedAddresses;
        mockApplyAccountBalanceSelectionSnapshot(snapshot, options);
        return {};
      },
      commitAccountBalanceSelectionSnapshot: (
        snapshot: {
          selectedAddresses: string[];
        },
        options: {
          source: string;
        },
      ) => {
        committedAddresses = snapshot.selectedAddresses;
        mockApplyAccountBalanceSelectionSnapshot(snapshot, {
          ...options,
          hydrate: false,
        });
        return {};
      },
      setAccountBalanceSelectionScopeKeyGetter: jest.fn(),
      setAccountBalanceSelectionSnapshotGetter: jest.fn(),
      startProcessAddressBalanceEvents: jest.fn(),
    }));
    jest.doMock('./homeActiveAddress', () => ({
      getHomeActiveStateKey: (state: typeof homeActiveAddressState) =>
        state.mode === 'single' && state.singleAccount
          ? `single:${state.singleAccount.type}:${
              state.singleAccount.brandName
            }:${state.singleAccount.address.toLowerCase()}`
          : 'all',
      homeActiveAddressStore: {
        getState: () => homeActiveAddressState,
        subscribe: (listener: () => void) => {
          homeActiveAddressSubscriber = listener;
          return jest.fn();
        },
      },
      reconcileHomeActiveAddress: (...args: unknown[]) =>
        mockReconcileHomeActiveAddress(...args),
      resolveEffectiveHomeAddress: (
        state: typeof homeActiveAddressState,
        accounts: MockAccountState['accounts'],
      ) => {
        if (accounts.length === 1) {
          return {
            mode: 'single',
            singleAccount: accounts[0],
            canUseAllMode: false,
            isUsingAllMode: false,
          };
        }
        if (state.mode === 'single' && state.singleAccount) {
          const matched = accounts.find(
            acc =>
              acc.address.toLowerCase() ===
                state.singleAccount!.address.toLowerCase() &&
              acc.type === state.singleAccount!.type &&
              acc.brandName === state.singleAccount!.brandName,
          );
          if (matched) {
            return {
              mode: 'single',
              singleAccount: matched,
              canUseAllMode: true,
              isUsingAllMode: false,
            };
          }
        }
        return {
          mode: 'all',
          singleAccount: null,
          canUseAllMode: accounts.length > 1,
          isUsingAllMode: true,
        };
      },
    }));
  });

  it('does not let a pre-delete hydrate overwrite the latest account selection', async () => {
    const preDeleteHydrate = createDeferred();
    const postDeleteHydrate = createDeferred();
    mockHydrateCachedBalancesForAccounts
      .mockReturnValueOnce(preDeleteHydrate.promise)
      .mockReturnValueOnce(postDeleteHydrate.promise);

    const stableAccounts = Array.from({ length: 9 }, (_, index) => ({
      address: `0xstable${index}`,
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    }));
    const deletedAccount = {
      address: '0xdeleted',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const promotedAccount = {
      address: '0xpromoted',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const preDeleteAccounts = [
      deletedAccount,
      ...stableAccounts,
      promotedAccount,
    ];
    const postDeleteAccounts = [...stableAccounts, promotedAccount];

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    expect(accountSubscriber).toBeDefined();

    accountSubscriber?.({
      accounts: preDeleteAccounts,
      hasFetchedAccounts: true,
      pinnedAddresses: [],
    });
    accountSubscriber?.({
      accounts: postDeleteAccounts,
      hasFetchedAccounts: true,
      pinnedAddresses: [],
    });

    expect(mockHydrateCachedBalancesForAccounts).toHaveBeenCalledTimes(2);
    expect(mockHydrateCachedBalancesForAccounts.mock.calls[1][0]).toEqual(
      postDeleteAccounts,
    );
    expect(committedAddresses).toEqual(
      postDeleteAccounts.map(account => account.address),
    );

    postDeleteHydrate.resolve();
    await flushPromises();
    expect(committedAddresses).toEqual(
      postDeleteAccounts.map(account => account.address),
    );

    preDeleteHydrate.resolve();
    await flushPromises();

    expect(committedAddresses).toEqual(
      postDeleteAccounts.map(account => account.address),
    );
    expect(mockApplyAccountBalanceSelectionSnapshot).toHaveBeenCalledTimes(3);
    expect(committedAddresses).not.toContain(deletedAccount.address);
    expect(committedAddresses).toContain(promotedAccount.address);
    expect(mockSubscribeHomeAssetSelectionSettings).toHaveBeenCalledTimes(1);
  });

  it('uses the configured Top-100 selection for all account types', () => {
    homeAssetSelectionSettings = {
      topN: 100,
      includeWatchAddresses: true,
    };

    const accounts = Array.from({ length: 240 }, (_, index) => ({
      address:
        '0x' +
        Math.floor(index / 2)
          .toString(16)
          .padStart(40, '0'),
      type: index % 2 ? 'WatchAddressKeyring' : 'SimpleKeyring',
      brandName: 'Rabby',
    }));

    const { pickSelectedAccountsFromSortedAccounts } =
      require('./balanceAccountSelection') as {
        pickSelectedAccountsFromSortedAccounts: (input: typeof accounts) => {
          selectedAccounts: typeof accounts;
          selectedAddresses: string[];
        };
      };

    const selection = pickSelectedAccountsFromSortedAccounts(accounts);

    expect(selection.selectedAddresses).toHaveLength(100);
    expect(selection.selectedAccounts).toHaveLength(100);
    expect(selection.selectedAddresses).toEqual(
      Array.from(
        { length: 100 },
        (_, index) => '0x' + index.toString(16).padStart(40, '0'),
      ),
    );
    expect(mockFilterOutTop10Accounts).not.toHaveBeenCalled();
    expect(mockFilterOutTopAccounts).toHaveBeenCalledWith(accounts, {
      topCount: 100,
      gatherSameAddress: true,
    });
  });

  it('keeps the committed high-cardinality address order when building UI selection', () => {
    const accounts = [
      {
        address: '0xaaa',
        type: 'SimpleKeyring',
        brandName: 'Rabby',
      },
      {
        address: '0xbbb',
        type: 'WatchAddressKeyring',
        brandName: 'Rabby',
      },
      {
        address: '0xccc',
        type: 'GnosisKeyring',
        brandName: 'Rabby',
      },
    ];
    const { pickHomeAccountSelectionFromAddresses } =
      require('./homePortfolio/accountSelection') as {
        pickHomeAccountSelectionFromAddresses: (
          input: typeof accounts,
          addresses: string[],
        ) => {
          selectedAccounts: typeof accounts;
          selectedAddresses: string[];
          restAccounts: typeof accounts;
        };
      };

    const selection = pickHomeAccountSelectionFromAddresses(accounts, [
      '0xCCC',
      '0xAAA',
      '0xmissing',
      '0xccc',
    ]);

    expect(selection.selectedAddresses).toEqual(['0xccc', '0xaaa']);
    expect(selection.selectedAccounts.map(account => account.address)).toEqual([
      '0xccc',
      '0xaaa',
    ]);
    expect(selection.restAccounts.map(account => account.address)).toEqual([
      '0xbbb',
    ]);
  });

  it('keeps the legacy Top-10 selector for the default policy', () => {
    const accounts = Array.from({ length: 12 }, (_, index) => ({
      address: '0xlegacy' + index,
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    }));

    const { pickSelectedAccountsFromSortedAccounts } =
      require('./balanceAccountSelection') as {
        pickSelectedAccountsFromSortedAccounts: (input: typeof accounts) => {
          selectedAccounts: typeof accounts;
          selectedAddresses: string[];
        };
      };

    const selection = pickSelectedAccountsFromSortedAccounts(accounts);

    expect(mockFilterOutTop10Accounts).toHaveBeenCalledWith(accounts, {
      gatherSameAddress: false,
    });
    expect(selection.selectedAddresses).toEqual(
      accounts.slice(0, 10).map(account => account.address),
    );
  });

  it('refreshes the selection after changing the non-production Top-N policy', async () => {
    const accounts = Array.from({ length: 240 }, (_, index) => ({
      address:
        '0x' +
        Math.floor(index / 2)
          .toString(16)
          .padStart(40, '0'),
      type: index % 2 ? 'WatchAddressKeyring' : 'SimpleKeyring',
      brandName: 'Rabby',
    }));
    accountState = {
      accounts,
      hasFetchedAccounts: true,
      pinnedAddresses: [],
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    expect(committedAddresses).toHaveLength(10);
    expect(homeAssetSelectionSettingsSubscriber).toBeDefined();

    homeAssetSelectionSettings = {
      topN: 100,
      includeWatchAddresses: true,
    };
    homeAssetSelectionSettingsSubscriber?.(homeAssetSelectionSettings);
    await flushPromises();
    await flushPromises();

    expect(committedAddresses).toHaveLength(100);
    expect(mockFilterMyAccounts).toHaveBeenCalledTimes(1);
    expect(mockSortAccountList).toHaveBeenLastCalledWith(accounts, {
      highlightedAddresses: [],
    });
  });

  it('scopes Home balance selection to a selected Watch/Safe single address and back to All', async () => {
    const myAccount = {
      address: '0xAAA',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const watchAccount = {
      address: '0xBBB',
      type: 'WatchAddressKeyring',
      brandName: 'Watch',
    };
    mockFilterMyAccounts.mockImplementation(list =>
      list.filter(item => item.type !== 'WatchAddressKeyring'),
    );
    accountState = {
      accounts: [myAccount, watchAccount],
      hasFetchedAccounts: true,
      pinnedAddresses: [],
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    expect(committedAddresses).toEqual(['0xaaa']);
    expect(mockReconcileHomeActiveAddress).toHaveBeenCalled();

    homeActiveAddressState = {
      mode: 'single',
      singleAccount: watchAccount,
    };
    homeActiveAddressSubscriber?.();
    await flushPromises();
    await flushPromises();

    expect(committedAddresses).toEqual(['0xbbb']);
    expect(mockBatchGetTotalBalance).toHaveBeenCalledWith(
      ['0xbbb'],
      false,
      expect.objectContaining({
        scene: 'Home',
        requester: 'homeActiveAddressSwitch',
      }),
    );

    homeActiveAddressState = {
      mode: 'all',
      singleAccount: null,
    };
    homeActiveAddressSubscriber?.();
    await flushPromises();
    await flushPromises();

    expect(committedAddresses).toEqual(['0xaaa']);
  });

  it('skips reconcile while fetching or on unrelated accountStore mutations, then reconciles and fetches balance when newly added single account arrives', async () => {
    const accountA = {
      address: '0xAAA',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const accountB = {
      address: '0xBBB',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const newlyImportedC = {
      address: '0xCCC',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    accountState = {
      accounts: [accountA, accountB],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [],
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    mockReconcileHomeActiveAddress.mockClear();
    mockBatchGetTotalBalance.mockClear();

    // 模拟新建/导入钱包：先切换首页目标为新账户 C，此时 fetchAccounts 正在拉取中
    homeActiveAddressState = {
      mode: 'single',
      singleAccount: newlyImportedC,
    };

    accountState = {
      accounts: [accountA, accountB],
      hasFetchedAccounts: true,
      isFetchingAccounts: true,
      pinnedAddresses: [],
    };
    accountSubscriber?.(accountState);

    // 账户列表未变但 pinnedAddresses 等其他字段更新也不应误触发对账
    accountState = {
      accounts: [accountA, accountB],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [{ address: '0xAAA', brandName: 'Rabby' }],
    };
    accountSubscriber?.(accountState);

    expect(mockReconcileHomeActiveAddress).not.toHaveBeenCalled();

    // fetchAccounts 完成并返回包含新账户 C 的账户列表
    accountState = {
      accounts: [accountA, accountB, newlyImportedC],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [{ address: '0xAAA', brandName: 'Rabby' }],
    };
    accountSubscriber?.(accountState);
    await flushPromises();
    await flushPromises();

    expect(mockReconcileHomeActiveAddress).toHaveBeenCalledTimes(1);
    expect(mockReconcileHomeActiveAddress).toHaveBeenCalledWith(
      [accountA, accountB, newlyImportedC],
      { hasFetchedAccounts: true },
    );
    expect(committedAddresses).toEqual(['0xccc']);
    expect(mockBatchGetTotalBalance).toHaveBeenCalledWith(
      ['0xccc'],
      false,
      expect.objectContaining({
        scene: 'Home',
        requester: 'homeActiveAddressSwitch',
      }),
    );
  });

  it('registers Home wallet switch subscription during post-unlock exempt session when keyring is still locked', async () => {
    mockKeyringUnlocked = false;
    mockUnlockSessionValid = true;
    const accountA = {
      address: '0xAAA',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const accountB = {
      address: '0xBBB',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    accountState = {
      accounts: [accountA, accountB],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [],
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    expect(committedAddresses).toEqual(['0xaaa', '0xbbb']);

    homeActiveAddressState = {
      mode: 'single',
      singleAccount: accountB,
    };
    homeActiveAddressSubscriber?.();
    await flushPromises();
    await flushPromises();

    expect(committedAddresses).toEqual(['0xbbb']);
    expect(mockBatchGetTotalBalance).toHaveBeenCalledWith(
      ['0xbbb'],
      false,
      expect.objectContaining({
        scene: 'Home',
        requester: 'homeActiveAddressSwitch',
      }),
    );
  });

  it('does not trigger a duplicate balance fetch when 0->1 creation persists the already-effective single address', async () => {
    const newlyCreated = {
      address: '0xAAA',
      type: 'HdKeyring',
      brandName: 'Mnemonic',
    };
    accountState = {
      accounts: [],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [],
    };
    homeActiveAddressState = {
      mode: 'all',
      singleAccount: null,
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    mockBatchGetTotalBalance.mockClear();

    // 1. fetchAccounts 返回唯一新钱包，生效范围已切到 single:0xaaa 并触发一次余额拉取
    accountState = {
      accounts: [newlyCreated],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [],
    };
    accountSubscriber?.(accountState);
    await flushPromises();
    await flushPromises();
    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);

    // 2. 紧接着 navigateToHomeWithAccount 持久化 setHomeActiveSingle(newlyCreated)，生效范围未变化，不再重复拉取
    homeActiveAddressState = {
      mode: 'single',
      singleAccount: newlyCreated,
    };
    homeActiveAddressSubscriber?.();
    await flushPromises();
    await flushPromises();
    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);
  });

  it('marks manual single-address selections non-persistent and hydrates missing balances before committing on Home switch', async () => {
    const accountA = {
      address: '0xAAA',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const accountB = {
      address: '0xBBB',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    accountState = {
      accounts: [accountA, accountB],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [],
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    expect(
      mockApplyAccountBalanceSelectionSnapshot.mock.calls[0]?.[0],
    ).toMatchObject({
      selectedAddresses: ['0xaaa', '0xbbb'],
      persistSelection: true,
    });

    mockApplyAccountBalanceSelectionSnapshot.mockClear();
    const singleHydrate = createDeferred();
    const events: string[] = [];
    mockHydrateCachedBalancesForAccounts.mockImplementationOnce(async () => {
      events.push('hydrate:start');
      await singleHydrate.promise;
      events.push('hydrate:end');
    });
    mockApplyAccountBalanceSelectionSnapshot.mockImplementationOnce(() => {
      events.push('commit');
    });

    homeActiveAddressState = {
      mode: 'single',
      singleAccount: accountB,
    };
    homeActiveAddressSubscriber?.();
    await flushPromises();

    // Must wait for local cache hydration before committing the switched selection
    expect(events).toEqual(['hydrate:start']);
    expect(mockApplyAccountBalanceSelectionSnapshot).not.toHaveBeenCalled();

    singleHydrate.resolve();
    await flushPromises();
    await flushPromises();

    expect(events).toEqual(['hydrate:start', 'hydrate:end', 'commit']);
    expect(
      mockApplyAccountBalanceSelectionSnapshot.mock.calls[0]?.[0],
    ).toMatchObject({
      selectedAddresses: ['0xbbb'],
      persistSelection: false,
    });

    // Switching back to All Wallets restores persistSelection: true
    mockApplyAccountBalanceSelectionSnapshot.mockClear();
    homeActiveAddressState = {
      mode: 'all',
      singleAccount: null,
    };
    homeActiveAddressSubscriber?.();
    await flushPromises();
    await flushPromises();

    expect(
      mockApplyAccountBalanceSelectionSnapshot.mock.calls[0]?.[0],
    ).toMatchObject({
      selectedAddresses: ['0xaaa', '0xbbb'],
      persistSelection: true,
    });
  });

  it('drops stale switch hydration if another Home address switch supersedes it', async () => {
    const accountA = {
      address: '0xAAA',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    const accountB = {
      address: '0xBBB',
      type: 'SimpleKeyring',
      brandName: 'Rabby',
    };
    accountState = {
      accounts: [accountA, accountB],
      hasFetchedAccounts: true,
      isFetchingAccounts: false,
      pinnedAddresses: [],
    };

    const { ensureAccountBalanceSelectionLifecycle } =
      require('./balanceAccountSelection') as typeof import('./balanceAccountSelection');

    await ensureAccountBalanceSelectionLifecycle();
    mockApplyAccountBalanceSelectionSnapshot.mockClear();

    const firstHydrate = createDeferred();
    const secondHydrate = createDeferred();
    mockHydrateCachedBalancesForAccounts
      .mockReturnValueOnce(firstHydrate.promise)
      .mockReturnValueOnce(secondHydrate.promise);

    homeActiveAddressState = {
      mode: 'single',
      singleAccount: accountB,
    };
    homeActiveAddressSubscriber?.();

    homeActiveAddressState = {
      mode: 'all',
      singleAccount: null,
    };
    homeActiveAddressSubscriber?.();

    secondHydrate.resolve();
    await flushPromises();
    await flushPromises();
    expect(committedAddresses).toEqual(['0xaaa', '0xbbb']);

    firstHydrate.resolve();
    await flushPromises();
    await flushPromises();
    expect(committedAddresses).toEqual(['0xaaa', '0xbbb']);
    expect(mockApplyAccountBalanceSelectionSnapshot).toHaveBeenCalledTimes(1);
  });
});

import type { AppChainItem } from '@rabby-wallet/rabby-api/dist/types';

describe('store/appchain batch refresh', () => {
  const mockGetAppChainList = jest.fn();
  const mockIsExpired = jest.fn();
  const mockQueryByOwner = jest.fn();
  const mockPersist = jest.fn();
  const mockRemoteError = jest.fn();
  let store: typeof import('./appchain').useAppChainStore;
  let loadAppChainsWithFallback: typeof import('./appchain').loadAppChainsWithFallback;
  let loadAppChainsForAddressesWithFallback: typeof import('./appchain').loadAppChainsForAddressesWithFallback;
  const app: AppChainItem = {
    id: 'test-app',
    name: 'Test',
    site_url: '',
    logo_url: '',
    is_support_portfolio: true,
    is_visible: true,
    portfolio_item_list: [],
  };

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    mockGetAppChainList.mockReset().mockResolvedValue({ apps: [app] });
    mockIsExpired.mockReset();
    mockIsExpired.mockResolvedValue(true);
    mockQueryByOwner.mockResolvedValue([app]);
    mockPersist.mockResolvedValue(undefined);
    jest.doMock('@/core/request', () => ({
      openapi: { getAppChainList: mockGetAppChainList },
    }));
    jest.doMock('@/core/utils/reexports', () => ({
      zCreate: require('zustand').create,
    }));
    jest.doMock('@/databases/entities/appchain', () => ({
      APPCHAIN_EXPIRED_TIME: 10 * 60 * 1000,
      AppChainEntity: {
        queryAllForStartup: jest.fn(async () => []),
        isExpired: mockIsExpired,
        queryByOwner: mockQueryByOwner,
        getExpirationByAddresses: jest.fn(async (addresses: string[]) =>
          Object.fromEntries(
            await Promise.all(
              addresses.map(
                async address =>
                  [address, await mockIsExpired(address)] as const,
              ),
            ),
          ),
        ),
        queryByOwners: jest.fn(async (addresses: string[]) =>
          Object.fromEntries(
            await Promise.all(
              addresses.map(
                async address =>
                  [address, await mockQueryByOwner(address)] as const,
              ),
            ),
          ),
        ),
      },
    }));
    jest.doMock('@/databases/sync/_task', () => ({
      batchSaveWithPQueueAndTransaction: jest.fn(),
    }));
    jest.doMock('@/core/utils/startupDiagnostics', () => ({
      traceStartupDiagnostic: jest.fn(),
    }));
    jest.doMock('@/core/utils/homeStartupReady', () => ({
      runAfterHomePostStartupReady: jest.fn(),
    }));
    jest.doMock('@/databases/sync/abort', () => ({
      registerSyncAbortHandler: jest.fn(),
    }));
    jest.doMock('./appchainResource', () => ({
      appChainResourceStore: {
        markHydrateStartedFor: jest.fn(),
        markHydrateSkippedFor: jest.fn(),
        hydrate: jest.fn(),
        startRemoteFetchFor: jest.fn(),
        applyRemoteValueFor: jest.fn(),
        markRemoteErrorFor: mockRemoteError,
        persistInBackgroundFor: mockPersist,
      },
    }));
    const appchainModule = require('./appchain');
    store = appchainModule.useAppChainStore;
    loadAppChainsWithFallback = appchainModule.loadAppChainsWithFallback;
    loadAppChainsForAddressesWithFallback =
      appchainModule.loadAppChainsForAddressesWithFallback;
  });

  it('requests and persists each distinct address separately', async () => {
    await store.getState().batchGetAppChains(['0xA', '0xB', '0xa']);

    expect(mockGetAppChainList.mock.calls).toEqual([['0xa'], ['0xb']]);
    expect(mockPersist).toHaveBeenCalledTimes(2);
    expect(Object.keys(store.getState().appChainMap)).toHaveLength(2);
    expect(store.getState().isLoadingByAddress).toEqual({
      '0xa': false,
      '0xb': false,
    });
  });

  it('does not request or rewrite fresh caches', async () => {
    mockIsExpired.mockResolvedValue(false);
    await store.getState().batchGetAppChains(['0xA', '0xB']);
    expect(mockGetAppChainList).not.toHaveBeenCalled();
    expect(mockPersist).not.toHaveBeenCalled();
    expect(store.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);
  });

  it('bypasses fresh caches for forced refreshes', async () => {
    mockIsExpired.mockResolvedValue(false);
    await store.getState().batchGetAppChains(['0xA', '0xB'], true);
    expect(mockIsExpired).not.toHaveBeenCalled();
    expect(mockGetAppChainList.mock.calls).toEqual([['0xa'], ['0xb']]);
    expect(mockPersist).toHaveBeenCalledTimes(2);
  });

  it('keeps fresh and failed addresses and accepts a successful empty list', async () => {
    const oldValue = [{ ...app, netWorth: 99 }];
    store.setState({ appChainMap: { '0xb': oldValue, '0xc': oldValue } });
    mockIsExpired.mockImplementation(
      async (address: string) => address !== '0xa',
    );
    mockGetAppChainList
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ apps: [] });
    await store.getState().batchGetAppChains(['0xA', '0xB', '0xC']);

    expect(mockGetAppChainList.mock.calls).toEqual([['0xb'], ['0xc']]);
    expect(store.getState().appChainMap['0xb']).toBe(oldValue);
    expect(store.getState().appChainMap['0xc']).toEqual([]);
    expect(mockPersist).toHaveBeenCalledTimes(1);
    expect(mockPersist).toHaveBeenCalledWith(
      '0xc',
      expect.any(Function),
      expect.any(Object),
    );
    expect(mockRemoteError).toHaveBeenCalledTimes(1);
    expect(store.getState().isLoadingByAddress).toEqual({
      '0xa': false,
      '0xb': false,
      '0xc': false,
    });
  });

  it('keeps stale data without writing when the request fails', async () => {
    const oldValue = [{ ...app, netWorth: 99 }];
    store.setState({ appChainMap: { '0xa': oldValue } });
    mockGetAppChainList.mockRejectedValue(new Error('offline'));
    await store.getState().batchGetAppChains(['0xA']);
    expect(store.getState().appChainMap['0xa']).toBe(oldValue);
    expect(store.getState().isLoadingByAddress['0xa']).toBe(false);
    expect(mockPersist).not.toHaveBeenCalled();
    expect(mockRemoteError).toHaveBeenCalledTimes(1);
  });

  it('treats non-empty error_apps as failure without overwriting or persisting empty data', async () => {
    const oldValue = [{ ...app, netWorth: 99 }];
    store.setState({ appChainMap: { '0xa': oldValue } });
    mockGetAppChainList
      .mockResolvedValueOnce({
        apps: [],
        error_apps: [{ id: 'hyperliquid' }],
      })
      .mockResolvedValueOnce({
        apps: [],
        error_apps: [{ id: 'hyperliquid' }],
      });

    await store.getState().batchGetAppChains(['0xA', '0xB'], true);

    expect(store.getState().appChainMap['0xa']).toBe(oldValue);
    expect(
      Object.prototype.hasOwnProperty.call(store.getState().appChainMap, '0xb'),
    ).toBe(false);
    expect(mockPersist).not.toHaveBeenCalled();
    expect(mockRemoteError).toHaveBeenCalledTimes(2);
  });

  it('treats non-empty error_apps as failure in getAppChains and accepts empty error_apps', async () => {
    const warnError = jest.spyOn(console, 'error').mockImplementation();
    try {
      mockGetAppChainList.mockResolvedValueOnce({
        apps: [],
        error_apps: [{ id: 'hyperliquid' }],
      });

      const failedResult = await store.getState().getAppChains('0xA', true);
      expect(failedResult).toBeUndefined();
      expect(
        Object.prototype.hasOwnProperty.call(
          store.getState().appChainMap,
          '0xa',
        ),
      ).toBe(false);
      expect(mockPersist).not.toHaveBeenCalled();

      mockGetAppChainList.mockResolvedValueOnce({
        apps: [],
        error_apps: [],
      });

      const emptyResult = await store.getState().getAppChains('0xA', true);
      expect(emptyResult).toEqual([]);
      expect(store.getState().appChainMap['0xa']).toEqual([]);
      expect(mockPersist).toHaveBeenCalledTimes(1);
    } finally {
      warnError.mockRestore();
    }
  });

  it('reuses in-flight batchGetAppChains request when getAppChains(addr, false) is called concurrently', async () => {
    let resolveA!: (value: { apps: AppChainItem[]; error_apps: [] }) => void;
    let resolveB!: (value: { apps: AppChainItem[]; error_apps: [] }) => void;
    mockGetAppChainList
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveA = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveB = resolve;
          }),
      );

    const batchPromise = store
      .getState()
      .batchGetAppChains(['0xA', '0xB'], true);
    await Promise.resolve();
    await Promise.resolve();

    const singlePromise = store.getState().getAppChains('0xA', false);

    resolveA({ apps: [app], error_apps: [] });
    const singleResult = await singlePromise;

    expect(singleResult).toEqual([{ ...app, netWorth: 0 }]);
    expect(store.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(2);

    resolveB({ apps: [], error_apps: [] });
    await batchPromise;
  });

  it('reuses fresh in-memory data after remote fetch even before DB persistence completes', async () => {
    mockIsExpired.mockResolvedValue(true);
    mockGetAppChainList.mockResolvedValue({ apps: [app], error_apps: [] });

    await store.getState().batchGetAppChains(['0xA'], true);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(1);

    const cachedResult = await store.getState().getAppChains('0xA', false);
    expect(cachedResult).toEqual([{ ...app, netWorth: 0 }]);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(1);

    await store.getState().getAppChains('0xA', true);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(2);
  });

  it('does not return stale empty array when getAppChains(A, false) is called while batchGetAppChains([A, B]) is waiting on B', async () => {
    store.setState({ appChainMap: { '0xa': [] } });
    let resolveA!: (value: { apps: AppChainItem[]; error_apps: [] }) => void;
    let resolveB!: (value: { apps: AppChainItem[]; error_apps: [] }) => void;
    mockGetAppChainList
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveA = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveB = resolve;
          }),
      );

    const batchPromise = store
      .getState()
      .batchGetAppChains(['0xA', '0xB'], true);
    await Promise.resolve();
    await Promise.resolve();

    resolveA({ apps: [app], error_apps: [] });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const singlePromise = store.getState().getAppChains('0xA', false);
    resolveB({ apps: [], error_apps: [] });

    const [singleResult] = await Promise.all([singlePromise, batchPromise]);
    expect(singleResult).toEqual([{ ...app, netWorth: 0 }]);
    expect(store.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(2);
  });

  it('reuses in-flight getAppChains request when batchGetAppChains(addr, false) runs concurrently', async () => {
    let resolveSingle!: (value: {
      apps: AppChainItem[];
      error_apps: [];
    }) => void;
    mockGetAppChainList.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveSingle = resolve;
        }),
    );

    const singlePromise = store.getState().getAppChains('0xA', false);
    await Promise.resolve();
    await Promise.resolve();

    const batchPromise = store.getState().batchGetAppChains(['0xA'], false);
    await Promise.resolve();

    resolveSingle({ apps: [app], error_apps: [] });
    const [singleResult] = await Promise.all([singlePromise, batchPromise]);

    expect(singleResult).toEqual([{ ...app, netWorth: 0 }]);
    expect(store.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);
    expect(store.getState().isLoadingByAddress['0xa']).toBe(false);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(1);
  });

  it('ignores out-of-order stale response so an earlier empty response cannot overwrite newer positions', async () => {
    let resolveSlow!: (value: { apps: AppChainItem[]; error_apps: [] }) => void;
    let resolveFast!: (value: { apps: AppChainItem[]; error_apps: [] }) => void;
    mockGetAppChainList
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveSlow = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFast = resolve;
          }),
      );

    const slowSingle = store.getState().getAppChains('0xA', false);
    await Promise.resolve();
    await Promise.resolve();

    const fastBatch = store.getState().batchGetAppChains(['0xA'], true);
    await Promise.resolve();
    await Promise.resolve();

    resolveFast({ apps: [app], error_apps: [] });
    await fastBatch;
    expect(store.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);

    resolveSlow({ apps: [], error_apps: [] });
    await slowSingle;

    expect(store.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);
    expect(mockPersist).toHaveBeenCalledTimes(1);
    expect(await store.getState().getAppChains('0xA', false)).toEqual([
      { ...app, netWorth: 0 },
    ]);
  });

  it('deduplicates concurrent getAppChains(addr, false) calls across the async isExpired check', async () => {
    let resolveExpired!: (expired: boolean) => void;
    mockIsExpired.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveExpired = resolve;
        }),
    );
    mockGetAppChainList.mockResolvedValueOnce({ apps: [app], error_apps: [] });

    const first = store.getState().getAppChains('0xA', false);
    const second = store.getState().getAppChains('0xA', false);
    await Promise.resolve();

    resolveExpired(true);
    const [res1, res2] = await Promise.all([first, second]);

    expect(res1).toEqual([{ ...app, netWorth: 0 }]);
    expect(res2).toEqual([{ ...app, netWorth: 0 }]);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(1);
  });

  it('reuses in-flight force=true request when another force=true refresh arrives concurrently', async () => {
    let resolveForce!: (value: {
      apps: AppChainItem[];
      error_apps: [];
    }) => void;
    mockGetAppChainList.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveForce = resolve;
        }),
    );

    const batchForce = store.getState().batchGetAppChains(['0xA'], true);
    await Promise.resolve();
    await Promise.resolve();

    const singleForce = store.getState().getAppChains('0xA', true);
    await Promise.resolve();

    resolveForce({ apps: [app], error_apps: [] });
    const [singleResult] = await Promise.all([singleForce, batchForce]);

    expect(singleResult).toEqual([{ ...app, netWorth: 0 }]);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(1);

    mockGetAppChainList.mockResolvedValueOnce({ apps: [], error_apps: [] });
    const nextResult = await store.getState().getAppChains('0xA', true);
    expect(nextResult).toEqual([]);
    expect(mockGetAppChainList).toHaveBeenCalledTimes(2);
  });

  it('uses batch DB queries when getExpirationByAddresses and queryByOwners are available', async () => {
    const mockBatchExpiration = jest.fn(async () => ({
      '0xa': false,
      '0xb': true,
    }));
    const mockQueryByOwners = jest.fn(async () => ({
      '0xa': [app],
    }));

    jest.resetModules();
    jest.doMock('@/databases/entities/appchain', () => ({
      APPCHAIN_EXPIRED_TIME: 10 * 60 * 1000,
      AppChainEntity: {
        queryAllForStartup: jest.fn(async () => []),
        isExpired: mockIsExpired,
        queryByOwner: mockQueryByOwner,
        getExpirationByAddresses: mockBatchExpiration,
        queryByOwners: mockQueryByOwners,
      },
    }));
    const batchStore = require('./appchain').useAppChainStore;

    mockGetAppChainList.mockResolvedValueOnce({ apps: [], error_apps: [] });
    await batchStore.getState().batchGetAppChains(['0xA', '0xB'], false);

    expect(mockBatchExpiration).toHaveBeenCalledTimes(1);
    expect(mockBatchExpiration).toHaveBeenCalledWith(['0xa', '0xb']);
    expect(mockQueryByOwners).toHaveBeenCalledTimes(1);
    expect(mockQueryByOwners).toHaveBeenCalledWith(['0xa']);
    expect(mockIsExpired).not.toHaveBeenCalled();
    expect(mockQueryByOwner).not.toHaveBeenCalled();
    expect(batchStore.getState().appChainMap['0xa']).toEqual([
      { ...app, netWorth: 0 },
    ]);
    expect(batchStore.getState().appChainMap['0xb']).toEqual([]);
  });

  it('coalesces repeated batchGetAppChains force=true within 2s while retrying failures and refreshing after 2s', async () => {
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      mockGetAppChainList.mockResolvedValue({ apps: [app], error_apps: [] });

      await store.getState().batchGetAppChains(['0xA', '0xB'], true);
      expect(mockGetAppChainList).toHaveBeenCalledTimes(2);

      now += 1_000;
      await store.getState().batchGetAppChains(['0xA', '0xB'], true);
      expect(mockGetAppChainList).toHaveBeenCalledTimes(2);

      now += 2_500;
      await store.getState().batchGetAppChains(['0xA'], true);
      expect(mockGetAppChainList).toHaveBeenCalledTimes(3);

      mockGetAppChainList.mockRejectedValueOnce(new Error('network error'));
      now += 3_000;
      await store.getState().batchGetAppChains(['0xC'], true);
      expect(mockGetAppChainList).toHaveBeenCalledTimes(4);

      now += 500;
      mockGetAppChainList.mockResolvedValueOnce({ apps: [], error_apps: [] });
      await store.getState().batchGetAppChains(['0xC'], true);
      expect(mockGetAppChainList).toHaveBeenCalledTimes(5);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('falls back to AppChainEntity.queryByOwner in loadAppChainsWithFallback when remote fails and memory is empty', async () => {
    const warnError = jest.spyOn(console, 'error').mockImplementation();
    try {
      mockGetAppChainList.mockRejectedValueOnce(new Error('offline'));
      mockQueryByOwner.mockResolvedValueOnce([app]);

      const fallbackResult = await loadAppChainsWithFallback('0xCcDd', false);
      expect(mockQueryByOwner).toHaveBeenCalledWith('0xccdd');
      expect(fallbackResult).toEqual([{ ...app, netWorth: 0 }]);

      store.setState({
        appChainMap: { '0xccdd': [{ ...app, netWorth: 99 }] },
      });
      mockGetAppChainList.mockRejectedValueOnce(new Error('offline'));
      const memoryResult = await loadAppChainsWithFallback('0xCcDd', false);
      expect(mockQueryByOwner).toHaveBeenCalledTimes(1);
      expect(memoryResult).toEqual([{ ...app, netWorth: 99 }]);
    } finally {
      warnError.mockRestore();
    }
  });

  it('combines in-memory hits with AppChainEntity.queryByOwners fallback in loadAppChainsForAddressesWithFallback', async () => {
    const warnError = jest.spyOn(console, 'error').mockImplementation();
    try {
      store.setState({
        appChainMap: { '0xaaaa': [{ ...app, netWorth: 120 }] },
      });
      mockGetAppChainList.mockRejectedValue(new Error('offline'));
      mockQueryByOwner.mockResolvedValueOnce([app]);

      const result = await loadAppChainsForAddressesWithFallback(
        ['0xAaaa', '0xBbbb'],
        true,
      );

      expect(result['0xaaaa']).toEqual([{ ...app, netWorth: 120 }]);
      expect(result['0xbbbb']).toEqual([{ ...app, netWorth: 0 }]);
    } finally {
      warnError.mockRestore();
    }
  });
});

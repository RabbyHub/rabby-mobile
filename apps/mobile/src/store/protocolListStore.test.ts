import type { ComplexProtocol } from '@rabby-wallet/rabby-api/dist/types';
import type { IProtocolItem } from '@/types/assets';

jest.mock('@/databases/entities/portocolItem', () => {
  const isExpired = jest.fn(async (_address: string) => true);
  return {
    ProtocolItemEntity: {
      batchMultiAddressProtocolsByResourceIds: jest.fn(async () => []),
      batchQueryProtocols: jest.fn(async () => []),
      getDefaultProtocolsByAddresses: jest.fn(async () => ({})),
      getExpirationByAddresses: jest.fn(async (addresses: string[]) =>
        Object.fromEntries(
          await Promise.all(
            addresses.map(
              async address => [address, await isExpired(address)] as const,
            ),
          ),
        ),
      ),
      isExpired,
    },
  };
});
jest.mock('@/databases/entities/appchain', () => ({
  AppChainEntity: {
    queryByProtocolResourceIds: jest.fn(async () => ({})),
    queryByOwners: jest.fn(async () => ({})),
  },
}));
jest.mock('@/databases/hooks/assets', () => ({
  loadProtocols: jest.fn(),
  loadProtocolsForAddresses: jest.fn(),
  syncSpecificProtocol: jest.fn(),
}));
jest.mock('@/databases/sync/assets', () => ({
  syncRemoteProtocols: jest.fn(),
  syncRemoteProtocolsForAddresses: jest.fn(),
}));
jest.mock('@/utils/appchain', () => ({
  formatAppChain: jest.fn(value => ({
    ...value,
    chain: `RABBY_APP_CHAIN_${value.id}`,
    has_supported_portfolio: true,
    tvl: 0,
  })),
  isAppChain: jest.fn((chain: string) => chain.startsWith('RABBY_APP_CHAIN_')),
}));
jest.mock('./appchain', () => {
  const state = {
    appChainMap: {} as Record<string, any[]>,
    getAppChains: jest.fn(async () => undefined),
    batchGetAppChains: jest.fn(async () => undefined),
  };
  let listeners: Array<(nextState: typeof state) => void> = [];
  return {
    ensureAppChainStoreInitialized: jest.fn(async () => undefined),
    useAppChainStore: {
      getState: () => state,
      setState: (next: Partial<typeof state>) => {
        Object.assign(state, next);
        listeners.forEach(listener => listener({ ...state }));
      },
      subscribe: (listener: (nextState: typeof state) => void) => {
        listeners.push(listener);
        return () => {
          listeners = listeners.filter(item => item !== listener);
        };
      },
    },
  };
});
jest.mock('@/utils/protocol', () => ({
  complexProtocol2ProtocolItem: jest.fn((value, address) => ({
    ...value,
    _portfolios: value._portfolios || [],
    owner_addr: address.toLowerCase(),
  })),
}));
jest.mock('@/core/utils/startupPerfMarks', () => ({
  markStartupPerf: jest.fn(),
}));
jest.mock('@/store/balance', () => ({
  getSelectedBalanceAddressesSnapshot: jest.fn(() => []),
}));
jest.mock('@/core/utils/assetDataLoadDiagnostics', () => ({
  beginAssetDataLoadDiagnostic: jest.fn(() => ({
    fail: jest.fn(),
    finish: jest.fn(),
    mark: jest.fn(),
  })),
}));
jest.mock('./assetProjectionPersistence', () => ({
  isAssetProjectionPersistenceActive: jest.fn(() => false),
  restoreAssetProjection: jest.fn(async () => null),
  scheduleAssetProjectionPersistence: jest.fn(),
  subscribeAssetProjectionDatabaseCommits: jest.fn(),
}));
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

import {
  loadProtocols,
  loadProtocolsForAddresses,
  syncSpecificProtocol,
} from '@/databases/hooks/assets';
import {
  syncRemoteProtocols,
  syncRemoteProtocolsForAddresses,
} from '@/databases/sync/assets';
import { ProtocolItemEntity } from '@/databases/entities/portocolItem';
import { AppChainEntity } from '@/databases/entities/appchain';
import { useAppChainStore } from './appchain';
import useProtocolListStore, {
  buildProtocolEntityId,
  protocolEntityResourceStore,
  useProtocolListComputedStore,
} from './protocols';
import {
  restoreAssetProjection,
  scheduleAssetProjectionPersistence,
} from './assetProjectionPersistence';

const ADDRESS = '0xAbCd';
const NORMALIZED_ADDRESS = ADDRESS.toLowerCase();

const mockedLoadProtocols = jest.mocked(loadProtocols);
const mockedLoadProtocolsForAddresses = jest.mocked(loadProtocolsForAddresses);
const mockedSyncSpecificProtocol = jest.mocked(syncSpecificProtocol);
const mockedSyncRemoteProtocols = jest.mocked(syncRemoteProtocols);
const mockedSyncRemoteProtocolsForAddresses = jest.mocked(
  syncRemoteProtocolsForAddresses,
);
const mockedProtocolItemEntity = jest.mocked(ProtocolItemEntity);
const mockedScheduleAssetProjectionPersistence = jest.mocked(
  scheduleAssetProjectionPersistence,
);
const mockedRestoreAssetProjection = jest.mocked(restoreAssetProjection);
const mockedAppChainEntity = jest.mocked(AppChainEntity);

const createProtocol = (id: string, netWorth: number): IProtocolItem =>
  ({
    _portfolios: [],
    chain: 'eth',
    id,
    name: id,
    netWorth,
    owner_addr: NORMALIZED_ADDRESS,
  } as IProtocolItem);

const createRemoteProtocol = (id: string): ComplexProtocol =>
  ({
    chain: 'eth',
    id,
    name: id,
    portfolio_item_list: [],
  } as unknown as ComplexProtocol);

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
};

const waitFor = async (predicate: () => boolean) => {
  for (let index = 0; index < 20; index += 1) {
    if (predicate()) {
      return;
    }
    await Promise.resolve();
  }
  throw new Error('condition was not reached');
};

describe('protocol list request freshness', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {},
    });
    useProtocolListComputedStore.setState({
      multiProtocolsIndexCache: {},
      singleProtocolsIndexCache: {},
      multiProtocolsAvailabilityByKey: {},
      singleProtocolsAvailabilityByKey: {},
    });
    useProtocolListStore.setState({
      hasLoadedByAddress: {},
      isLoading: false,
      isLoadingByAddress: {},
      protocolMap: {},
      sourceSnapshotReadyByAddress: {},
    });
  });

  it('restores a persisted projection through exact protocol resources only', async () => {
    const restored = createProtocol('restored-projection', 20);
    const protocolId = buildProtocolEntityId(restored);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [{ type: 'protocol', id: protocolId }],
      groups: [],
      metadata: {
        defaultVisibleProtocolCount: 1,
        foldedProtocolUsdValue: '',
      },
    } as never);
    mockedProtocolItemEntity.batchMultiAddressProtocolsByResourceIds.mockResolvedValueOnce(
      [restored] as never,
    );

    const key = useProtocolListComputedStore
      .getState()
      .registerSingleProtocols(ADDRESS);

    await waitFor(
      () =>
        mockedProtocolItemEntity.batchMultiAddressProtocolsByResourceIds.mock
          .calls.length > 0,
    );
    await waitFor(
      () =>
        useProtocolListComputedStore.getState().singleProtocolsIndexCache[key]
          ?.protocolIds.length === 1,
    );

    expect(
      mockedProtocolItemEntity.batchMultiAddressProtocolsByResourceIds,
    ).toHaveBeenCalledWith([protocolId]);
    expect(
      mockedProtocolItemEntity.getDefaultProtocolsByAddresses,
    ).not.toHaveBeenCalled();
    expect(
      mockedAppChainEntity.queryByProtocolResourceIds,
    ).toHaveBeenCalledWith([protocolId]);
  });

  it('does not let a late multi-address response overwrite a newer single-address response', async () => {
    const cached = createProtocol('cached', 1);
    const stale = createProtocol('stale', 2);
    const latest = createProtocol('latest', 3);
    const staleRemote = createRemoteProtocol('stale');
    const latestRemote = createRemoteProtocol('latest');
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    const pendingStale = deferred<{
      protocolMap: Record<string, IProtocolItem[]>;
      remoteProtocolMap: Record<string, ComplexProtocol[]>;
    }>();
    mockedLoadProtocolsForAddresses.mockReturnValueOnce(pendingStale.promise);
    mockedLoadProtocols.mockResolvedValueOnce({
      address: NORMALIZED_ADDRESS,
      protocols: [latest],
      remoteProtocols: [latestRemote],
    });

    const staleRequest = useProtocolListStore
      .getState()
      .batchGetProtocols([ADDRESS], true);
    await waitFor(() => mockedLoadProtocolsForAddresses.mock.calls.length > 0);
    await useProtocolListStore.getState().getProtocols(ADDRESS, true);
    pendingStale.resolve({
      protocolMap: { [NORMALIZED_ADDRESS]: [stale] },
      remoteProtocolMap: { [NORMALIZED_ADDRESS]: [staleRemote] },
    });
    await staleRequest;

    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([latest]);
    expect(mockedSyncRemoteProtocols).toHaveBeenCalledWith(NORMALIZED_ADDRESS, [
      latestRemote,
    ]);
    expect(mockedSyncRemoteProtocolsForAddresses).not.toHaveBeenCalled();
  });

  it('shares an in-flight multi-address refresh with a later manual force refresh', async () => {
    const pendingRemote = deferred<{
      protocolMap: Record<string, IProtocolItem[]>;
      remoteProtocolMap: Record<string, ComplexProtocol[]>;
    }>();
    mockedLoadProtocolsForAddresses.mockReturnValueOnce(pendingRemote.promise);

    const initialRequest = useProtocolListStore
      .getState()
      .batchGetProtocols([ADDRESS], false);
    await waitFor(
      () => mockedLoadProtocolsForAddresses.mock.calls.length === 1,
    );

    const manualRefresh = useProtocolListStore
      .getState()
      .batchGetProtocols([ADDRESS], true);

    expect(mockedLoadProtocolsForAddresses).toHaveBeenCalledTimes(1);
    pendingRemote.resolve({
      protocolMap: { [NORMALIZED_ADDRESS]: [createProtocol('fresh', 1)] },
      remoteProtocolMap: {
        [NORMALIZED_ADDRESS]: [createRemoteProtocol('fresh')],
      },
    });
    await Promise.all([initialRequest, manualRefresh]);

    expect(mockedLoadProtocolsForAddresses).toHaveBeenCalledTimes(1);
  });

  it('does not cancel active remote work when a newer call only uses fresh memory', async () => {
    const cached = createProtocol('cached', 1);
    const refreshed = createProtocol('refreshed', 2);
    const refreshedRemote = createRemoteProtocol('refreshed');
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    mockedProtocolItemEntity.isExpired.mockResolvedValueOnce(false);
    const pendingRefresh = deferred<{
      address: string;
      protocols: IProtocolItem[];
      remoteProtocols: ComplexProtocol[];
    }>();
    mockedLoadProtocols.mockReturnValueOnce(pendingRefresh.promise);

    const remoteRefresh = useProtocolListStore
      .getState()
      .getProtocols(ADDRESS, true);
    await waitFor(() => mockedLoadProtocols.mock.calls.length > 0);
    await useProtocolListStore.getState().getProtocols(ADDRESS, false);
    pendingRefresh.resolve({
      address: NORMALIZED_ADDRESS,
      protocols: [refreshed],
      remoteProtocols: [refreshedRemote],
    });
    await remoteRefresh;

    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([refreshed]);
  });

  it('does not let an older local hydration overwrite a remote refresh', async () => {
    const stale = createProtocol('stale', 1);
    const refreshed = createProtocol('refreshed', 2);
    const refreshedRemote = createRemoteProtocol('refreshed');
    mockedProtocolItemEntity.isExpired.mockResolvedValueOnce(false);
    const pendingHydration = deferred<Record<string, IProtocolItem[]>>();
    mockedProtocolItemEntity.getDefaultProtocolsByAddresses.mockReturnValueOnce(
      pendingHydration.promise as never,
    );
    mockedLoadProtocols.mockResolvedValueOnce({
      address: NORMALIZED_ADDRESS,
      protocols: [refreshed],
      remoteProtocols: [refreshedRemote],
    });

    const hydration = useProtocolListStore
      .getState()
      .getProtocols(ADDRESS, false);
    await waitFor(
      () =>
        mockedProtocolItemEntity.getDefaultProtocolsByAddresses.mock.calls
          .length > 0,
    );
    await useProtocolListStore.getState().getProtocols(ADDRESS, true);
    pendingHydration.resolve({ [NORMALIZED_ADDRESS]: [stale] });
    await hydration;

    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([refreshed]);
  });

  it('retains a usable snapshot when the current remote request fails', async () => {
    const cached = createProtocol('cached', 1);
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    mockedLoadProtocols.mockRejectedValueOnce(new Error('network failed'));

    await expect(
      useProtocolListStore.getState().getProtocols(ADDRESS, true),
    ).rejects.toThrow('network failed');

    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([cached]);
    expect(mockedSyncRemoteProtocols).not.toHaveBeenCalled();
  });

  it('publishes and persists a successful empty remote snapshot', async () => {
    const cached = createProtocol('cached', 1);
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    mockedLoadProtocols.mockResolvedValueOnce({
      address: NORMALIZED_ADDRESS,
      protocols: [],
      remoteProtocols: [],
    });

    await useProtocolListStore.getState().getProtocols(ADDRESS, true);

    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([]);
    expect(mockedSyncRemoteProtocols).toHaveBeenCalledWith(
      NORMALIZED_ADDRESS,
      [],
    );
  });

  it('shares protocol entities while keeping scene projections independent', () => {
    const secondAddress = '0xDef0';
    const normalizedSecondAddress = secondAddress.toLowerCase();
    const first = createProtocol('aave', 20);
    const second = {
      ...createProtocol('curve', 30),
      owner_addr: normalizedSecondAddress,
    };
    useProtocolListStore.setState({
      protocolMap: {
        [NORMALIZED_ADDRESS]: [first],
        [normalizedSecondAddress]: [second],
      },
    });

    const singleKey = useProtocolListComputedStore
      .getState()
      .registerSingleProtocols(ADDRESS);
    const multiKey = useProtocolListComputedStore
      .getState()
      .registerMultiProtocols([ADDRESS, secondAddress]);
    const firstId = buildProtocolEntityId(first);
    const secondId = buildProtocolEntityId(second);

    expect(
      useProtocolListComputedStore.getState().singleProtocolsIndexCache[
        singleKey
      ]?.protocolIds,
    ).toEqual([firstId]);
    expect(
      useProtocolListComputedStore.getState().multiProtocolsIndexCache[multiKey]
        ?.protocolIds,
    ).toEqual([secondId, firstId]);

    const updatedFirst = { ...first, netWorth: 40 };
    useProtocolListStore.setState({
      protocolMap: {
        [NORMALIZED_ADDRESS]: [updatedFirst],
        [normalizedSecondAddress]: [second],
      },
    });

    const computed = useProtocolListComputedStore.getState();
    expect(computed.singleProtocolsIndexCache[singleKey]?.protocolIds).toEqual([
      firstId,
    ]);
    expect(computed.multiProtocolsIndexCache[multiKey]?.protocolIds).toEqual([
      firstId,
      secondId,
    ]);
    expect(protocolEntityResourceStore.getValue(firstId)?.netWorth).toBe(40);
    expect(computed.singleProtocolsIndexCache[singleKey]?.protocolIds[0]).toBe(
      computed.multiProtocolsIndexCache[multiKey]?.protocolIds[0],
    );
  });

  it('marks an explicit empty protocol snapshot as a ready projection', () => {
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [] },
      sourceSnapshotReadyByAddress: {},
    });

    const key = useProtocolListComputedStore
      .getState()
      .registerMultiProtocols([ADDRESS]);

    expect(
      useProtocolListComputedStore.getState().multiProtocolsIndexCache[key]
        ?.protocolIds,
    ).toEqual([]);
    expect(
      useProtocolListComputedStore.getState().multiProtocolsAvailabilityByKey[
        key
      ],
    ).toBe('unresolved');
    expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();

    useProtocolListStore.setState({
      sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
    });

    expect(
      useProtocolListComputedStore.getState().multiProtocolsAvailabilityByKey[
        key
      ],
    ).toBe('ready');
    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeKey: key,
        rows: [],
        scene: 'multi-address',
      }),
    );
  });

  it('syncs updated AppChain slices from useAppChainStore into loaded protocolMap without touching unloaded addresses', () => {
    const unloadedAddr = '0x9999';
    const normal = createProtocol('aave', 100);
    const oldAppChain = {
      ...createProtocol('hyperliquid', 50),
      chain: 'RABBY_APP_CHAIN_hyperliquid',
    };
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [normal, oldAppChain] },
    });

    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [
          {
            id: 'hyperliquid',
            name: 'Hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 220,
          },
        ],
        [unloadedAddr]: [
          {
            id: 'hyperliquid',
            name: 'Hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 99,
          },
        ],
      },
    });

    expect(
      useProtocolListStore
        .getState()
        .protocolMap[NORMALIZED_ADDRESS]?.map(p => p.id),
    ).toEqual(['aave', 'hyperliquid']);
    expect(
      Object.prototype.hasOwnProperty.call(
        useProtocolListStore.getState().protocolMap,
        unloadedAddr,
      ),
    ).toBe(false);

    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [],
      },
    });

    expect(
      useProtocolListStore
        .getState()
        .protocolMap[NORMALIZED_ADDRESS]?.map(p => p.id),
    ).toEqual(['aave']);
  });

  it('prefers in-memory appChainMap over SQLite during cache hydration', async () => {
    mockedProtocolItemEntity.isExpired.mockResolvedValueOnce(false);
    mockedProtocolItemEntity.getDefaultProtocolsByAddresses.mockResolvedValueOnce(
      {
        [NORMALIZED_ADDRESS]: [createProtocol('aave', 20)],
      },
    );
    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [
          {
            id: 'hyperliquid',
            name: 'Hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 180,
          },
        ],
      },
    });

    await useProtocolListStore.getState().batchGetProtocols([ADDRESS], false);

    expect(mockedAppChainEntity.queryByOwners).not.toHaveBeenCalled();
    expect(
      useProtocolListStore
        .getState()
        .protocolMap[NORMALIZED_ADDRESS]?.map(p => p.id),
    ).toEqual(['aave', 'hyperliquid']);
  });

  it('matches AppChain by id only and normal protocols by id + chain in updateSpecificProtocol', async () => {
    const ethAave = { ...createProtocol('aave', 10), chain: 'eth' };
    const arbAave = { ...createProtocol('aave', 20), chain: 'arb' };
    const hl = {
      ...createProtocol('hyperliquid', 30),
      chain: 'RABBY_APP_CHAIN_hyperliquid',
    };
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [ethAave, arbAave, hl] },
    });

    mockedSyncSpecificProtocol.mockResolvedValueOnce(undefined);
    await useProtocolListStore
      .getState()
      .updateSpecificProtocol(ADDRESS, 'aave', 'eth');
    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([arbAave, hl]);

    const updatedHl = {
      ...hl,
      netWorth: 80,
      _portfolios: [{ id: 'p1', name: 'Perp', netWorth: 80 }] as any,
    };
    mockedSyncSpecificProtocol.mockResolvedValueOnce(updatedHl);
    await useProtocolListStore
      .getState()
      .updateSpecificProtocol(ADDRESS, 'hyperliquid', 'RABBY_APP_CHAIN_other');
    expect(
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS],
    ).toEqual([arbAave, updatedHl]);
  });

  it('patches an existing projected protocol in place without writing a partial protocolMap snapshot when unhydrated', async () => {
    const aave = { ...createProtocol('aave', 10), chain: 'eth' };
    const uniswap = { ...createProtocol('uniswap', 20), chain: 'eth' };
    const updatedAave = {
      ...aave,
      netWorth: 99,
      _portfolios: [{ id: 'p1', name: 'Lending', netWorth: 99 }] as any,
    };
    useProtocolListStore.setState({
      protocolMap: {},
    });
    protocolEntityResourceStore.upsertProtocols([aave, uniswap], 'hydrate');

    mockedSyncSpecificProtocol.mockResolvedValueOnce(updatedAave);
    await useProtocolListStore
      .getState()
      .updateSpecificProtocol(ADDRESS, 'aave', 'eth');

    expect(
      Object.prototype.hasOwnProperty.call(
        useProtocolListStore.getState().protocolMap,
        NORMALIZED_ADDRESS,
      ),
    ).toBe(false);
    expect(
      protocolEntityResourceStore.getValue(buildProtocolEntityId(aave)),
    ).toEqual(updatedAave);
    expect(
      protocolEntityResourceStore.getValue(buildProtocolEntityId(uniswap)),
    ).toEqual(uniswap);

    mockedSyncSpecificProtocol.mockResolvedValueOnce(undefined);
    await useProtocolListStore
      .getState()
      .updateSpecificProtocol(ADDRESS, 'aave', 'eth');

    expect(
      Object.prototype.hasOwnProperty.call(
        useProtocolListStore.getState().protocolMap,
        NORMALIZED_ADDRESS,
      ),
    ).toBe(false);
    expect(
      protocolEntityResourceStore.getValue(buildProtocolEntityId(uniswap)),
    ).toEqual(uniswap);
  });

  it('does not insert a protocol into protocolMap or resource store when unhydrated and not in projection', async () => {
    const aave = { ...createProtocol('aave', 10), chain: 'eth' };
    const updatedAave = {
      ...aave,
      netWorth: 50,
      _portfolios: [{ id: 'p1', name: 'Lending', netWorth: 50 }] as any,
    };
    useProtocolListStore.setState({
      protocolMap: {},
    });

    mockedSyncSpecificProtocol.mockResolvedValueOnce(updatedAave);
    await useProtocolListStore
      .getState()
      .updateSpecificProtocol(ADDRESS, 'aave', 'eth');

    expect(
      Object.prototype.hasOwnProperty.call(
        useProtocolListStore.getState().protocolMap,
        NORMALIZED_ADDRESS,
      ),
    ).toBe(false);
    expect(
      protocolEntityResourceStore.getValue(buildProtocolEntityId(aave)),
    ).toBeUndefined();
  });

  it('skips duplicate syncFromProtocolMap scans for the same protocolMap reference', () => {
    const spy = jest.spyOn(protocolEntityResourceStore, 'upsertProtocols');
    const map = { [NORMALIZED_ADDRESS]: [createProtocol('aave', 10)] };

    protocolEntityResourceStore.syncFromProtocolMap(map, 'remote');
    protocolEntityResourceStore.syncFromProtocolMap(map, 'remote');

    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('propagates AppChain portfolio detail changes even when netWorth stays equal, and ignores AppChain ordering changes', () => {
    const initialPortfolio = {
      id: 'perp-btc',
      name: 'Perpetuals',
      netWorth: 100,
      _sumTokenRealUsdValue: 100,
      _originPortfolio: {
        detail: { pnl_usd_value: 10, mark_price: 90000, leverage: 5 },
      },
    };
    const updatedPortfolio = {
      ...initialPortfolio,
      _originPortfolio: {
        detail: { pnl_usd_value: 25, mark_price: 92000, leverage: 5 },
      },
    };

    const hl1 = {
      ...createProtocol('hyperliquid', 100),
      chain: 'RABBY_APP_CHAIN_hyperliquid',
      site_url: '',
      _portfolios: [initialPortfolio] as any,
    };
    const poly1 = {
      ...createProtocol('polymarket', 50),
      chain: 'RABBY_APP_CHAIN_polymarket',
      site_url: '',
      _portfolios: [{ id: 'poly', name: 'Predict', netWorth: 50 }] as any,
    };

    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [hl1, poly1] },
    });

    const mapBeforeOrderSwap = useProtocolListStore.getState().protocolMap;
    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [
          {
            id: 'polymarket',
            name: 'polymarket',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 50,
            _portfolios: [{ id: 'poly', name: 'Predict', netWorth: 50 }],
          },
          {
            id: 'hyperliquid',
            name: 'hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 100,
            _portfolios: [initialPortfolio],
          },
        ],
      },
    });
    expect(useProtocolListStore.getState().protocolMap).toBe(
      mapBeforeOrderSwap,
    );

    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [
          {
            id: 'hyperliquid',
            name: 'hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 100,
            _portfolios: [updatedPortfolio],
          },
          {
            id: 'polymarket',
            name: 'polymarket',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 50,
            _portfolios: [{ id: 'poly', name: 'Predict', netWorth: 50 }],
          },
        ],
      },
    });

    const updatedSlice =
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS] || [];
    const updatedHl = updatedSlice.find(item => item.id === 'hyperliquid');
    expect(updatedHl?._portfolios[0]?._originPortfolio).toEqual({
      detail: { pnl_usd_value: 25, mark_price: 92000, leverage: 5 },
    });
  });

  it('reconciles with latest in-memory appChainMap on commit so slow loadProtocols cannot resurrect dismissed AppChain', async () => {
    const aave = createProtocol('aave', 100);
    const oldHl = {
      ...createProtocol('hyperliquid', 200),
      chain: 'RABBY_APP_CHAIN_hyperliquid',
    };
    const loadDeferred = deferred<{
      address: string;
      protocols: IProtocolItem[];
    }>();
    mockedLoadProtocols.mockReturnValueOnce(loadDeferred.promise as any);

    const requestPromise = useProtocolListStore
      .getState()
      .getProtocols(ADDRESS, true);
    await waitFor(() => mockedLoadProtocols.mock.calls.length === 1);

    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [],
      },
    });

    loadDeferred.resolve({
      address: NORMALIZED_ADDRESS,
      protocols: [aave, oldHl],
    });
    await requestPromise;

    expect(
      (
        useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS] || []
      ).map(p => p.id),
    ).toEqual(['aave']);
  });

  it('triggers non-force AppChain refresh when normal protocols are fresh in local DB', async () => {
    mockedProtocolItemEntity.isExpired.mockResolvedValue(false);
    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [createProtocol('aave', 10)] },
    });

    await useProtocolListStore.getState().getProtocols(ADDRESS, false);
    const appChainState = useAppChainStore.getState() as unknown as {
      getAppChains: jest.Mock;
      batchGetAppChains: jest.Mock;
    };
    expect(appChainState.getAppChains).toHaveBeenCalledWith(
      NORMALIZED_ADDRESS,
      false,
    );
    expect(mockedLoadProtocols).not.toHaveBeenCalled();

    await useProtocolListStore.getState().batchGetProtocols([ADDRESS], false);
    expect(appChainState.batchGetAppChains).toHaveBeenCalledWith(
      [NORMALIZED_ADDRESS],
      false,
    );
    expect(mockedLoadProtocolsForAddresses).not.toHaveBeenCalled();
  });

  it('ignores unrendered backend update_at / token metadata changes but propagates visible token swaps', () => {
    const baseToken = {
      id: 'usdc',
      chain: 'hyperliquid',
      amount: 100,
      price: 1,
      symbol: 'USDC',
      display_symbol: 'USDC',
      optimized_symbol: 'USDC',
      logo_url: 'https://example.com/usdc.png',
      time_at: 1000,
      raw_amount: '100000000',
    };
    const spotPortfolio = {
      id: 'spot-1',
      name: 'Deposit',
      netWorth: 100,
      _sumTokenRealUsdValue: 100,
      _originPortfolio: {
        update_at: 1000,
        detail_types: ['common'],
        detail: {
          supply_token_list: [baseToken],
        },
      },
    };
    const initialHl = {
      ...createProtocol('hyperliquid', 100),
      chain: 'RABBY_APP_CHAIN_hyperliquid',
      site_url: '',
      _portfolios: [spotPortfolio] as any,
    };

    useProtocolListStore.setState({
      protocolMap: { [NORMALIZED_ADDRESS]: [initialHl] },
    });

    const mapBeforeNoiseUpdate = useProtocolListStore.getState().protocolMap;
    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [
          {
            id: 'hyperliquid',
            name: 'hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 100,
            _portfolios: [
              {
                ...spotPortfolio,
                _originPortfolio: {
                  update_at: 9999,
                  detail_types: ['common'],
                  detail: {
                    supply_token_list: [
                      {
                        ...baseToken,
                        time_at: 9999,
                        raw_amount: '100000001',
                      },
                    ],
                  },
                },
              },
            ],
          },
        ],
      },
    });
    expect(useProtocolListStore.getState().protocolMap).toBe(
      mapBeforeNoiseUpdate,
    );

    (useAppChainStore as unknown as { setState: (s: any) => void }).setState({
      appChainMap: {
        [NORMALIZED_ADDRESS]: [
          {
            id: 'hyperliquid',
            name: 'hyperliquid',
            site_url: '',
            logo_url: '',
            is_support_portfolio: true,
            is_visible: true,
            portfolio_item_list: [],
            netWorth: 100,
            _portfolios: [
              {
                ...spotPortfolio,
                _originPortfolio: {
                  update_at: 10000,
                  detail_types: ['common'],
                  detail: {
                    supply_token_list: [
                      {
                        ...baseToken,
                        id: 'usdt',
                        symbol: 'USDT',
                        display_symbol: 'USDT',
                        optimized_symbol: 'USDT',
                      },
                    ],
                  },
                },
              },
            ],
          },
        ],
      },
    });

    const nextHl = (
      useProtocolListStore.getState().protocolMap[NORMALIZED_ADDRESS] || []
    ).find(item => item.id === 'hyperliquid');
    expect(
      nextHl?._portfolios[0]?._originPortfolio?.detail?.supply_token_list?.[0]
        ?.symbol,
    ).toBe('USDT');
  });
});

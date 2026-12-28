import type { ITokenItem } from '@/types/assets';

jest.mock('@/core/apis/account', () => ({
  getTop10MyAccounts: jest.fn(() => []),
}));
jest.mock('@/core/apis/tokenCache', () => ({
  queryTokensCache: jest.fn(async () => []),
}));
jest.mock('@/core/request', () => ({
  openapi: {
    usedChainList: jest.fn(async () => []),
  },
}));
jest.mock('@/databases/entities/tokenitem', () => {
  const isExpired = jest.fn(async () => false);
  return {
    TokenItemEntity: {
      batchMultiAddressTokens: jest.fn(async () => []),
      batchMultiAddressTokensByResourceIds: jest.fn(async () => []),
      batchQueryNoCoreTokens: jest.fn(async () => []),
      isExpired,
      getExpirationByAddresses: jest.fn(async (addresses: string[]) =>
        Object.fromEntries(
          await Promise.all(
            addresses.map(
              async address => [address, await isExpired(address)] as const,
            ),
          ),
        ),
      ),
    },
  };
});
jest.mock('@/databases/sync/assets', () => ({
  syncRemoteTokens: jest.fn(async () => true),
  syncRemoteTokensForAddresses: jest.fn(async () => true),
}));
jest.mock('@/store/assetProjectionPersistence', () => ({
  isAssetProjectionPersistenceActive: jest.fn(() => false),
  restoreAssetProjection: jest.fn(async () => null),
  scheduleAssetProjectionPersistence: jest.fn(),
  subscribeAssetProjectionDatabaseCommits: jest.fn(),
}));
jest.mock('@/utils/openapi', () => ({
  requestOpenApiWithChainId: jest.fn(),
}));
jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token: ITokenItem) => token.symbol,
  tokenItemEntityToTokenItem: (token: ITokenItem) => token,
  tokenItemToITokenItem: (token: ITokenItem) => token,
}));
jest.mock('@/utils/events', () => ({
  EVENT_PATCH_SINGLE_TOKEN: 'EVENT_PATCH_SINGLE_TOKEN',
  eventBus: {
    on: jest.fn(),
  },
}));
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));
jest.mock('@/store/protocols', () => {
  const { zCreate } = require('@/core/utils/reexports');
  const store = zCreate(() => ({ protocolMap: {} }));
  return {
    __esModule: true,
    default: store,
  };
});
jest.mock('./hooks/store', () => {
  const { zCreate } = require('@/core/utils/reexports');
  const assetsMapStore = zCreate(() => ({ nftsMap: {} }));
  return {
    assetsMapStore,
  };
});
jest.mock('@/store/balance', () => {
  const { zCreate } = require('@/core/utils/reexports');
  const balanceAccountsStore = zCreate(() => ({
    selectedAddresses: [] as string[],
    hasResolvedSelection: false,
    totalBalance: 0,
  }));
  return {
    balanceAccountsStore,
    getSelectedBalanceAddressesSnapshot: () =>
      balanceAccountsStore.getState().selectedAddresses,
  };
});
jest.mock('@/store/homeActiveAddress', () => {
  const { zCreate } = require('@/core/utils/reexports');
  const homeActiveAddressStore = zCreate(() => ({
    mode: 'all',
    account: null,
  }));
  return {
    homeActiveAddressStore,
    getHomeActiveStateKey: (state: { mode: string }) => state.mode,
  };
});

import tokenListStore, {
  buildTokenEntityId,
  getTokenSnapshotsForAddresses,
  prepareMultiAddressTokenAssetsProjection,
  tokenEntityResourceStore,
  useTokenAssetsIndexStore,
  useTokenIndexStore,
} from '@/store/tokens';
import { TokenItemEntity } from '@/databases/entities/tokenitem';
import { restoreAssetProjection } from '@/store/assetProjectionPersistence';
import { notifySyncAbortHandlers } from '@/databases/sync/abort';
import { balanceAccountsStore } from '@/store/balance';
import { assetsMapStore } from './hooks/store';
import * as chainDistribution from './singleAddressChainDistribution';
import { getComputedChainInfo } from './useChainInfo';

const ADDRESS = '0x1111111111111111111111111111111111111111';
const mockedTokenItemEntity = jest.mocked(TokenItemEntity);
const mockedRestoreAssetProjection = jest.mocked(restoreAssetProjection);

const makeToken = (
  chain: string,
  id: string,
  usdValue: number,
  overrides: Partial<ITokenItem> = {},
): ITokenItem =>
  ({
    owner_addr: ADDRESS,
    chain,
    id,
    symbol: id.toUpperCase(),
    name: id.toUpperCase(),
    decimals: 18,
    amount: 1,
    price: usdValue,
    usd_value: usdValue,
    is_core: true,
    is_verified: true,
    is_suspicious: false,
    is_scam: false,
    is_wallet: true,
    logo_url: '',
    ...overrides,
  } as ITokenItem);

const flushChainDebounce = async () => {
  await Promise.resolve();
  jest.advanceTimersByTime(150);
  await Promise.resolve();
};

const resetStores = () => {
  balanceAccountsStore.setState({
    selectedAddresses: [],
    hasResolvedSelection: false,
    totalBalance: 0,
  });
  tokenListStore.setState({
    tokenListMap: {},
    sourceSnapshotReadyByAddress: {},
    isLoading: false,
    isLoadingByAddress: {},
  });
  tokenEntityResourceStore.syncFromTokenListMap({}, 'hydrate');
  useTokenIndexStore.setState({
    addressTokenIds: {},
    addressVersions: {},
  });
  useTokenAssetsIndexStore.setState({
    multiAssetsConfigByKey: {},
    multiAssetsResultByKey: {},
    multiDisplayAssetsResultByKey: {},
    multiAssetsAvailabilityByKey: {},
  });
};

describe('useChainInfo cold-start local-projection fallback', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    resetStores();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('computes chain stats from restored local-projection tokens even while tokenListMap is empty', async () => {
    const ethToken = makeToken('eth', 'eth', 120);
    const arbToken = makeToken('arb', 'usdc', 30);
    const ethId = buildTokenEntityId(ethToken);
    const arbId = buildTokenEntityId(arbToken);

    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS] });
    await flushChainDebounce();
    expect(getComputedChainInfo().chainLength).toBe(0);

    mockedTokenItemEntity.isExpired.mockResolvedValue(false);
    mockedRestoreAssetProjection.mockResolvedValue({
      rows: [
        { type: 'token', id: ethId },
        { type: 'token', id: arbId },
      ],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        defaultVisibleTokenCount: 2,
        additionalTokenCount: 0,
        lowValueTokenCount: 0,
        additionalCoreUsdValue: 0,
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        hasAdditionalTokens: false,
        hasLpTokens: false,
        tokenDisplayMode: 'byAddress',
        selectedSegmentMode: 'default',
        segmentRowCounts: {
          primary: 2,
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
        },
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValue(
      [ethToken, arbToken] as never,
    );

    const projectionKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
      preferredMultiAssetsProjectionKey: projectionKey,
    });

    // Confirm we actually took the local-projection shortcut without hydrating tokenListMap.
    expect(tokenListStore.getState().tokenListMap).toEqual({});
    expect(tokenListStore.getState().sourceSnapshotReadyByAddress).toEqual({
      [ADDRESS]: true,
    });

    await flushChainDebounce();

    expect(getComputedChainInfo()).toEqual({
      chainAssets: [
        { chain: 'eth', total: 120, percentage: 80 },
        { chain: 'arb', total: 30, percentage: 20 },
      ],
      chainLength: 2,
      top3Chains: ['eth', 'arb'],
    });
  });

  it('merges deferred staged entity batches into chain stats and ignores filtered single-chain projections', async () => {
    const ethToken = makeToken('eth', 'eth', 100);
    const opToken = makeToken('op', 'op', 25);
    const ethId = buildTokenEntityId(ethToken);
    const opId = buildTokenEntityId(opToken);

    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS] });
    const tokensById: Record<string, ITokenItem> = {
      [ethId]: ethToken,
      [opId]: opToken,
    };
    mockedTokenItemEntity.isExpired.mockResolvedValue(false);
    mockedRestoreAssetProjection.mockImplementation(async target => {
      if (target.runtimeKey.includes('chain:eth')) {
        return {
          rows: [{ type: 'token', id: ethId }],
          groups: [],
          metadata: {
            entityRestoreMode: 'staged-v1',
            groupPrimaryTokenIds: {},
            defaultVisibleTokenCount: 1,
            additionalTokenCount: 0,
            lowValueTokenCount: 0,
            additionalCoreUsdValue: 0,
            lowValueTokenPreviewLogoUrls: [],
            lpLowValueTokenPreviewLogoUrls: [],
            hasAdditionalTokens: false,
            hasLpTokens: false,
            tokenDisplayMode: 'byAddress',
            selectedSegmentMode: 'default',
            segmentRowCounts: {
              primary: 1,
              additionalDefault: 0,
              additionalLp: 0,
              lowValueDefault: 0,
              lowValueLp: 0,
            },
          },
        } as never;
      }
      return {
        rows: [
          { type: 'token', id: ethId },
          { type: 'token', id: opId },
        ],
        groups: [],
        metadata: {
          entityRestoreMode: 'staged-v1',
          groupPrimaryTokenIds: {},
          defaultVisibleTokenCount: 1,
          additionalTokenCount: 1,
          lowValueTokenCount: 0,
          additionalCoreUsdValue: 25,
          lowValueTokenPreviewLogoUrls: [],
          lpLowValueTokenPreviewLogoUrls: [],
          hasAdditionalTokens: true,
          hasLpTokens: false,
          tokenDisplayMode: 'byAddress',
          selectedSegmentMode: 'default',
          segmentRowCounts: {
            primary: 1,
            additionalDefault: 1,
            additionalLp: 0,
            lowValueDefault: 0,
            lowValueLp: 0,
          },
        },
      } as never;
    });
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockImplementation(
      async (ids: string[]) =>
        ids.map(id => tokensById[id]).filter(Boolean) as never,
    );

    const fullKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      chainServerId: 'eth',
      tokenDisplayMode: 'byAddress',
    });

    await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
      preferredMultiAssetsProjectionKey: fullKey,
    });

    await flushChainDebounce();
    await flushChainDebounce();
    expect(getComputedChainInfo().top3Chains).toEqual(['eth', 'op']);
    expect(getComputedChainInfo().chainLength).toBe(2);
  });

  it('prefers authoritative empty tokenListMap over restored fallback and drops stale projections on sync abort', async () => {
    const ethToken = makeToken('eth', 'eth', 50);
    const ethId = buildTokenEntityId(ethToken);

    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS] });
    mockedTokenItemEntity.isExpired.mockResolvedValue(false);
    mockedRestoreAssetProjection.mockResolvedValue({
      rows: [{ type: 'token', id: ethId }],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        defaultVisibleTokenCount: 1,
        additionalTokenCount: 0,
        lowValueTokenCount: 0,
        additionalCoreUsdValue: 0,
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        hasAdditionalTokens: false,
        hasLpTokens: false,
        tokenDisplayMode: 'byAddress',
        selectedSegmentMode: 'default',
        segmentRowCounts: {
          primary: 1,
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
        },
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValue(
      [ethToken] as never,
    );

    const projectionKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
      preferredMultiAssetsProjectionKey: projectionKey,
    });
    await flushChainDebounce();
    expect(getComputedChainInfo().chainLength).toBe(1);

    // Sync abort invalidates the restored projection provenance.
    notifySyncAbortHandlers();
    expect(getTokenSnapshotsForAddresses([ADDRESS])).toEqual([]);

    // Authoritative empty snapshot must win over any lingering entities.
    tokenEntityResourceStore.upsertTokens([ethToken], 'hydrate');
    tokenListStore.setState({
      tokenListMap: { [ADDRESS]: [] },
    });
    await flushChainDebounce();
    expect(getComputedChainInfo().chainLength).toBe(0);
  });

  it('reuses computedResult references when chain distribution is unchanged and skips recompute on balance-only updates', async () => {
    const ethToken = makeToken('eth', 'eth', 120);
    const arbToken = makeToken('arb', 'usdc', 30);

    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS] });
    tokenListStore.setState({
      tokenListMap: { [ADDRESS]: [ethToken, arbToken] },
    });
    await flushChainDebounce();

    const firstComputed = getComputedChainInfo();
    expect(firstComputed.top3Chains).toEqual(['eth', 'arb']);
    const nftComputeSpy = jest.spyOn(
      chainDistribution,
      'computeNftMapChainAssets',
    );

    try {
      // Unrelated balance-store updates without selection-address changes must not trigger recompute.
      balanceAccountsStore.setState({
        selectedAddresses: [ADDRESS],
      });
      await flushChainDebounce();
      expect(nftComputeSpy).not.toHaveBeenCalled();

      // New tokenListMap reference with identical chain assets must preserve computedResult/top3Chains references.
      tokenListStore.setState({
        tokenListMap: { [ADDRESS]: [{ ...ethToken }, { ...arbToken }] },
      });
      await flushChainDebounce();
      expect(nftComputeSpy).toHaveBeenCalledTimes(1);
      expect(getComputedChainInfo()).toBe(firstComputed);
      expect(getComputedChainInfo().top3Chains).toBe(firstComputed.top3Chains);

      // Value change that keeps the same top3 chain ordering must still reuse the top3Chains reference.
      tokenListStore.setState({
        tokenListMap: { [ADDRESS]: [makeToken('eth', 'eth', 121), arbToken] },
      });
      await flushChainDebounce();
      expect(getComputedChainInfo()).not.toBe(firstComputed);
      expect(getComputedChainInfo().chainAssets[0]?.total).toBe(121);
      expect(getComputedChainInfo().top3Chains).toBe(firstComputed.top3Chains);
    } finally {
      nftComputeSpy.mockRestore();
    }
  });

  it('includes NFT-only chains from assetsMapStore without shallow-copying NFTs', async () => {
    const mixedAddress = '0xAaAa111111111111111111111111111111111111';
    balanceAccountsStore.setState({ selectedAddresses: [mixedAddress] });
    assetsMapStore.setState({
      nftsMap: {
        [mixedAddress]: [
          { id: 'nft-1', chain: 'base' } as never,
          { id: '', chain: 'ignored' } as never,
        ],
      },
    });
    await flushChainDebounce();

    expect(getComputedChainInfo().top3Chains).toEqual(['base']);
    expect(getComputedChainInfo().chainLength).toBe(1);

    assetsMapStore.setState({ nftsMap: {} });
  });

  it('still completes first chain projection when cold-start selection matches cached addresses, then ignores later balance-only updates', async () => {
    jest.clearAllTimers();
    let isolatedGetChainProjectionReady!: () => boolean;
    let isolatedNftComputeSpy!: jest.SpyInstance;
    let isolatedBalanceStore!: typeof balanceAccountsStore;

    jest.isolateModules(() => {
      const balanceModule = require('@/store/balance');
      isolatedBalanceStore = balanceModule.balanceAccountsStore;
      // Simulate MMKV-hydrated cached selectedAddresses present before useChainInfo loads.
      isolatedBalanceStore.setState({
        selectedAddresses: [ADDRESS],
        hasResolvedSelection: false,
        totalBalance: 0,
      });

      const distributionModule = require('./singleAddressChainDistribution');
      isolatedNftComputeSpy = jest.spyOn(
        distributionModule,
        'computeNftMapChainAssets',
      );

      const chainInfoModule = require('./useChainInfo');
      isolatedGetChainProjectionReady = chainInfoModule.getChainProjectionReady;
    });

    try {
      expect(isolatedGetChainProjectionReady()).toBe(false);

      // Cold-start selection resolves with the exact same cached address set and zero assets.
      isolatedBalanceStore.setState({
        selectedAddresses: [ADDRESS],
        hasResolvedSelection: true,
      });
      await flushChainDebounce();

      expect(isolatedNftComputeSpy).toHaveBeenCalledTimes(1);
      expect(isolatedGetChainProjectionReady()).toBe(true);

      // Once settled, subsequent balance-only updates with the same address set must not recompute.
      isolatedNftComputeSpy.mockClear();
      isolatedBalanceStore.setState({ totalBalance: 999 });
      await flushChainDebounce();
      expect(isolatedNftComputeSpy).not.toHaveBeenCalled();
    } finally {
      isolatedNftComputeSpy.mockRestore();
    }
  });

  it('does not schedule chain computation on import when selection is already resolved, and settles once useChainProjectionReady mounts', async () => {
    jest.clearAllTimers();
    let isolatedGetChainProjectionReady!: () => boolean;
    let isolatedUseChainProjectionReady!: () => boolean;
    let isolatedNftComputeSpy!: jest.SpyInstance;
    let isolatedRenderHook!: typeof import('@testing-library/react-native/pure').renderHook;
    let isolatedAct!: typeof import('@testing-library/react-native/pure').act;
    let isolatedCleanup!: typeof import('@testing-library/react-native/pure').cleanup;

    jest.isolateModules(() => {
      const balanceModule = require('@/store/balance');
      balanceModule.balanceAccountsStore.setState({
        selectedAddresses: [ADDRESS],
        hasResolvedSelection: true,
        totalBalance: 0,
      });

      const distributionModule = require('./singleAddressChainDistribution');
      isolatedNftComputeSpy = jest.spyOn(
        distributionModule,
        'computeNftMapChainAssets',
      );

      const testingLibrary = require('@testing-library/react-native/pure');
      isolatedRenderHook = testingLibrary.renderHook;
      isolatedAct = testingLibrary.act;
      isolatedCleanup = testingLibrary.cleanup;

      const chainInfoModule = require('./useChainInfo');
      isolatedGetChainProjectionReady = chainInfoModule.getChainProjectionReady;
      isolatedUseChainProjectionReady = chainInfoModule.useChainProjectionReady;
    });

    try {
      await flushChainDebounce();
      expect(isolatedNftComputeSpy).not.toHaveBeenCalled();
      expect(isolatedGetChainProjectionReady()).toBe(false);

      const { result, unmount } = isolatedRenderHook(() =>
        isolatedUseChainProjectionReady(),
      );
      expect(result.current).toBe(false);

      isolatedAct(() => {
        jest.advanceTimersByTime(150);
      });

      expect(isolatedNftComputeSpy).toHaveBeenCalledTimes(1);
      expect(isolatedGetChainProjectionReady()).toBe(true);
      expect(result.current).toBe(true);

      unmount();
    } finally {
      isolatedCleanup();
      isolatedNftComputeSpy.mockRestore();
    }
  });
});

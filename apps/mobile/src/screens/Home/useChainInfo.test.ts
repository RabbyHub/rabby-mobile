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
    computeAssetsApis: {
      memoNfts: jest.fn(() => []),
    },
  };
});
jest.mock('@/store/balance', () => {
  const { zCreate } = require('@/core/utils/reexports');
  const balanceAccountsStore = zCreate(() => ({
    selectedAddresses: [] as string[],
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
  balanceAccountsStore.setState({ selectedAddresses: [] });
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
    singleAssetsConfigByKey: {},
    singleAssetsResultByKey: {},
    singleAssetsAvailabilityByKey: {},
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

  it('ignores balance-only notifications but keeps selection order and asset updates', async () => {
    const second = '0x2222222222222222222222222222222222222222';
    const lists = {
      [ADDRESS]: [makeToken('eth', 'eth', 10)],
      [second]: [makeToken('op', 'op', 10, { owner_addr: second })],
    };
    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS, second] });
    tokenListStore.setState({ tokenListMap: lists });
    await flushChainDebounce();
    const initial = getComputedChainInfo();
    expect(initial.top3Chains).toEqual(['eth', 'op']);

    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS, second] });
    await flushChainDebounce();
    expect(getComputedChainInfo()).toBe(initial);

    balanceAccountsStore.setState({ selectedAddresses: [second, ADDRESS] });
    await flushChainDebounce();
    expect(getComputedChainInfo().top3Chains).toEqual(['op', 'eth']);

    tokenListStore.setState({
      tokenListMap: { ...lists, [second]: [] },
    });
    await flushChainDebounce();
    expect(getComputedChainInfo().top3Chains).toEqual(['eth']);
    balanceAccountsStore.setState({ selectedAddresses: [second] });
    await flushChainDebounce();
    expect(getComputedChainInfo().chainLength).toBe(0);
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
    balanceAccountsStore.setState({ selectedAddresses: [ADDRESS] });
    await flushChainDebounce();
    expect(getComputedChainInfo().chainLength).toBe(0);

    // Authoritative empty snapshot must win over any lingering entities.
    tokenEntityResourceStore.upsertTokens([ethToken], 'hydrate');
    tokenListStore.setState({
      tokenListMap: { [ADDRESS]: [] },
    });
    await flushChainDebounce();
    expect(getComputedChainInfo().chainLength).toBe(0);
  });
});

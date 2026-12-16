import type { ITokenItem } from '@/types/assets';

jest.mock('@/core/apis/account', () => ({
  getTop10MyAccounts: jest.fn(() => []),
}));
jest.mock('@/core/apis/tokenCache', () => ({
  queryTokensCache: jest.fn(async () => []),
}));
jest.mock('@/core/request', () => ({
  openapi: {
    usedChainList: jest.fn(async () => [{ id: 'eth' }, { id: 'arb' }]),
  },
}));
jest.mock('@/store/balance', () => ({
  getSelectedBalanceAddressesSnapshot: jest.fn(() => []),
}));
jest.mock('@/databases/entities/tokenitem', () => ({
  TokenItemEntity: {
    batchMultiAddressTokens: jest.fn(async () => []),
    batchMultiAddressTokensByResourceIds: jest.fn(async () => []),
    batchQueryNoCoreTokens: jest.fn(async () => []),
    isExpired: jest.fn(async () => true),
    getExpirationByAddresses: jest.fn(async (addresses: string[]) =>
      Object.fromEntries(addresses.map(address => [address, true])),
    ),
  },
}));
jest.mock('@/databases/sync/assets', () => ({
  syncRemoteTokens: jest.fn(async () => true),
  syncRemoteTokensForAddresses: jest.fn(async () => true),
}));
jest.mock('./assetProjectionPersistence', () => ({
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
  tokenItemToITokenItem: (token: ITokenItem, ownerAddr?: string) => ({
    ...token,
    owner_addr: (ownerAddr || token.owner_addr || '').toLowerCase(),
  }),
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

import tokenListStore from './tokens';
import { queryTokensCache } from '@/core/apis/tokenCache';
import { requestOpenApiWithChainId } from '@/utils/openapi';
import { syncRemoteTokens } from '@/databases/sync/assets';
import { TokenItemEntity } from '@/databases/entities/tokenitem';

const ADDR = '0x1111111111111111111111111111111111111111';

const makeToken = (
  id: string,
  chain: string,
  amount: number,
  price = 10,
): ITokenItem =>
  ({
    id,
    chain,
    symbol: id.toUpperCase(),
    name: id.toUpperCase(),
    decimals: 18,
    amount,
    price,
    usd_value: amount * price,
    is_core: true,
    is_verified: true,
    is_suspicious: false,
    owner_addr: ADDR,
  } as ITokenItem);

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('tokens single-chain sync isolation', () => {
  const mockedRequest = jest.mocked(requestOpenApiWithChainId);
  const mockedCache = jest.mocked(queryTokensCache);
  const mockedSyncRemoteTokens = jest.mocked(syncRemoteTokens);
  const mockedBatchMultiAddressTokens = jest.mocked(
    TokenItemEntity.batchMultiAddressTokens,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    tokenListStore.setState({
      tokenListMap: {},
      sourceSnapshotReadyByAddress: {},
      isLoading: false,
      isLoadingByAddress: {},
    });
  });

  it('does not supersede in-flight Home batchGetTokenList when Swap triggers single-chain getTokenList', async () => {
    const homeEth = deferred<ITokenItem[]>();
    const homeArb = deferred<ITokenItem[]>();
    const swapEth = deferred<ITokenItem[]>();
    let ethCallCount = 0;

    mockedRequest.mockImplementation(async runner => {
      return runner({
        openapi: {
          listToken: (_address: string, chain: string) => {
            if (chain === 'eth') {
              ethCallCount += 1;
              return ethCallCount === 1 ? homeEth.promise : swapEth.promise;
            }
            return homeArb.promise;
          },
        } as any,
      });
    });

    const homePromise = tokenListStore.getState().batchGetTokenList([ADDR]);
    // 等待首页全链请求发出
    await new Promise(resolve => setTimeout(resolve, 10));

    const swapPromise = tokenListStore
      .getState()
      .getTokenList(ADDR, true, 'eth');
    await new Promise(resolve => setTimeout(resolve, 10));

    // Swap 单链先返回，随后首页全链返回
    swapEth.resolve([makeToken('usdc', 'eth', 50, 1)]);
    await swapPromise;

    homeEth.resolve([makeToken('usdc', 'eth', 50, 1)]);
    homeArb.resolve([makeToken('arb', 'arb', 20, 2)]);
    await homePromise;

    const latestState = tokenListStore.getState();
    expect(latestState.sourceSnapshotReadyByAddress[ADDR]).toBe(true);
    expect(
      latestState.tokenListMap[ADDR]?.map(t => `${t.chain}:${t.id}`).sort(),
    ).toEqual(['arb:arb', 'eth:usdc']);
  });

  it('hydrates local SQLite tokens on cold-start single-chain refresh, skips cache_token_list, and passes cleanupStaleChainServerId', async () => {
    mockedBatchMultiAddressTokens.mockResolvedValueOnce([
      makeToken('old_usdc', 'eth', 100, 1) as any,
      makeToken('arb', 'arb', 15, 2) as any,
    ]);
    mockedRequest.mockResolvedValueOnce([makeToken('weth', 'eth', 1, 3000)]);

    await tokenListStore.getState().getTokenList(ADDR, true, 'eth');

    expect(mockedCache).not.toHaveBeenCalled();
    expect(
      tokenListStore
        .getState()
        .tokenListMap[ADDR]?.map(t => `${t.chain}:${t.id}`)
        .sort(),
    ).toEqual(['arb:arb', 'eth:weth']);
    expect(mockedSyncRemoteTokens).toHaveBeenCalledWith(
      ADDR,
      [expect.objectContaining({ chain: 'eth', id: 'weth' })],
      {
        cleanupStale: false,
        cleanupStaleChainServerId: 'eth',
      },
    );
  });

  it('persists empty single-chain results without rewriting untouched chains in SQLite', async () => {
    tokenListStore.setState({
      tokenListMap: {
        [ADDR]: [
          makeToken('old_usdc', 'eth', 100, 1),
          makeToken('arb', 'arb', 15, 2),
        ],
      },
    });
    mockedRequest.mockResolvedValueOnce([]);

    await tokenListStore.getState().getTokenList(ADDR, true, 'eth');

    expect(
      tokenListStore
        .getState()
        .tokenListMap[ADDR]?.map(t => `${t.chain}:${t.id}`)
        .sort(),
    ).toEqual(['arb:arb']);
    expect(mockedSyncRemoteTokens).toHaveBeenCalledWith(ADDR, [], {
      cleanupStale: false,
      cleanupStaleChainServerId: 'eth',
    });
  });
});

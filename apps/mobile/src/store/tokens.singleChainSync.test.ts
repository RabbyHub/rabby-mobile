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
import { openapi } from '@/core/request';
import { queryTokensCache } from '@/core/apis/tokenCache';
import { requestOpenApiWithChainId } from '@/utils/openapi';
import {
  syncRemoteTokens,
  syncRemoteTokensForAddresses,
} from '@/databases/sync/assets';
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
  const mockedUsedChainList = jest.mocked(openapi.usedChainList);
  const mockedCache = jest.mocked(queryTokensCache);
  const mockedSyncRemoteTokens = jest.mocked(syncRemoteTokens);
  const mockedSyncRemoteTokensForAddresses = jest.mocked(
    syncRemoteTokensForAddresses,
  );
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

  it('preserves newer Swap single-chain balance in memory and SQLite when older Home batchGetTokenList finishes later', async () => {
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
    await new Promise(resolve => setTimeout(resolve, 10));

    // 首页先拿到 eth 旧余额 20，arb 仍在途
    homeEth.resolve([makeToken('usdc', 'eth', 20, 1)]);
    await new Promise(resolve => setTimeout(resolve, 10));

    // Swap 单链刷新返回最新余额 50
    const swapPromise = tokenListStore
      .getState()
      .getTokenList(ADDR, true, 'eth');
    await new Promise(resolve => setTimeout(resolve, 10));
    swapEth.resolve([makeToken('usdc', 'eth', 50, 1)]);
    await swapPromise;

    // 首页 arb 随后返回，全链提交不得把 eth 倒覆盖回 20
    homeArb.resolve([makeToken('arb', 'arb', 10, 2)]);
    await homePromise;

    const latestTokens = tokenListStore.getState().tokenListMap[ADDR] || [];
    const ethUsdc = latestTokens.find(
      t => t.chain === 'eth' && t.id === 'usdc',
    );
    const arbToken = latestTokens.find(
      t => t.chain === 'arb' && t.id === 'arb',
    );
    expect(ethUsdc?.amount).toBe(50);
    expect(arbToken?.amount).toBe(10);

    expect(mockedSyncRemoteTokensForAddresses).toHaveBeenCalledWith({
      [ADDR]: expect.arrayContaining([
        expect.objectContaining({ chain: 'eth', id: 'usdc', amount: 50 }),
        expect.objectContaining({ chain: 'arb', id: 'arb', amount: 10 }),
      ]),
    });
  });

  it('does not resurrect sold-out single-chain tokens when older Home batchGetTokenList finishes later', async () => {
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
    await new Promise(resolve => setTimeout(resolve, 10));
    homeEth.resolve([makeToken('usdc', 'eth', 20, 1)]);

    const swapPromise = tokenListStore
      .getState()
      .getTokenList(ADDR, true, 'eth');
    await new Promise(resolve => setTimeout(resolve, 10));
    swapEth.resolve([]);
    await swapPromise;

    homeArb.resolve([makeToken('arb', 'arb', 10, 2)]);
    await homePromise;

    const latestTokens = tokenListStore.getState().tokenListMap[ADDR] || [];
    expect(latestTokens.map(t => `${t.chain}:${t.id}`)).toEqual(['arb:arb']);
    expect(mockedSyncRemoteTokensForAddresses).toHaveBeenCalledWith({
      [ADDR]: [
        expect.objectContaining({ chain: 'arb', id: 'arb', amount: 10 }),
      ],
    });
  });

  it('ignores stale single-chain response that started before a newer Home batchGetTokenList commit', async () => {
    const staleSwapEth = deferred<ITokenItem[]>();
    const newerHomeEth = deferred<ITokenItem[]>();
    const newerHomeArb = deferred<ITokenItem[]>();
    let ethCallCount = 0;

    mockedRequest.mockImplementation(async runner => {
      return runner({
        openapi: {
          listToken: (_address: string, chain: string) => {
            if (chain === 'eth') {
              ethCallCount += 1;
              return ethCallCount === 1
                ? staleSwapEth.promise
                : newerHomeEth.promise;
            }
            return newerHomeArb.promise;
          },
        } as any,
      });
    });

    // 先发起旧单链请求（慢返回）
    const staleSwapPromise = tokenListStore
      .getState()
      .getTokenList(ADDR, true, 'eth');
    await new Promise(resolve => setTimeout(resolve, 10));

    // 后发起新全链请求并先完成
    const newerHomePromise = tokenListStore
      .getState()
      .batchGetTokenList([ADDR], true);
    await new Promise(resolve => setTimeout(resolve, 10));
    newerHomeEth.resolve([makeToken('usdc', 'eth', 80, 1)]);
    newerHomeArb.resolve([makeToken('arb', 'arb', 15, 2)]);
    await newerHomePromise;

    // 旧单链回包 20 到达，不得倒覆盖 80，也不得落盘
    staleSwapEth.resolve([makeToken('usdc', 'eth', 20, 1)]);
    await staleSwapPromise;

    const latestTokens = tokenListStore.getState().tokenListMap[ADDR] || [];
    const ethUsdc = latestTokens.find(
      t => t.chain === 'eth' && t.id === 'usdc',
    );
    expect(ethUsdc?.amount).toBe(80);
    expect(mockedSyncRemoteTokens).not.toHaveBeenCalled();
  });

  it('treats freshly synced empty address as non-expired for non-forced follow-up refreshes while still honoring force=true and retrying failures', async () => {
    // 首次失败不得写入空地址新鲜态，后续应正常重试
    mockedUsedChainList.mockRejectedValueOnce(new Error('429'));
    await tokenListStore.getState().batchGetTokenList([ADDR], false);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);

    // 重试成功返回空链列表
    mockedUsedChainList.mockResolvedValueOnce([]);
    await tokenListStore.getState().batchGetTokenList([ADDR], false);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(2);
    expect(tokenListStore.getState().sourceSnapshotReadyByAddress[ADDR]).toBe(
      true,
    );

    // 紧接着切前台等非强制刷新，即便 SQLite 0 行判过期也不得同秒重打 used_chain_list
    await tokenListStore.getState().batchGetTokenList([ADDR], false);
    await tokenListStore.getState().getTokenList(ADDR, false);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(2);

    // 下拉强刷 force=true 仍正常请求远端
    mockedUsedChainList.mockResolvedValueOnce([]);
    await tokenListStore.getState().batchGetTokenList([ADDR], true);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(3);
  });

  it('deduplicates concurrent usedChainList requests between getTokenList and batchGetTokenList for the same address', async () => {
    const usedChains = deferred<Array<{ id: string }>>();
    mockedUsedChainList.mockReturnValueOnce(usedChains.promise as never);

    const singlePromise = tokenListStore.getState().getTokenList(ADDR, false);
    const batchPromise = tokenListStore
      .getState()
      .batchGetTokenList([ADDR], false);
    await new Promise(resolve => setTimeout(resolve, 10));

    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);

    usedChains.resolve([]);
    await Promise.all([singlePromise, batchPromise]);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);
  });
});

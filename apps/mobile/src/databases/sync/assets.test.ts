import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { TokenItemEntity } from '../entities/tokenitem';
import { batchSaveWithPQueueAndTransaction } from './_task';
import { syncRemoteTokens } from './assets';

jest.mock('typeorm/browser', () => require('typeorm'));
jest.mock('@op-engineering/op-sqlite', () => ({
  ANDROID_DATABASE_PATH: '',
  IOS_LIBRARY_PATH: '',
  open: jest.fn(),
}));
jest.mock('@/utils/token', () => ({ tokenItemEntityToTokenItem: jest.fn() }));
jest.mock('@/core/request', () => ({ openapi: {} }));
jest.mock('../imports', () => ({
  prepareAppDataSource: jest.fn(async () => undefined),
}));
jest.mock('./_task', () => ({
  batchSaveWithPQueueAndTransaction: jest.fn(async () => ({
    taskKey: 'token-test',
    taskSignal: new AbortController().signal,
    queueCompleted: true,
  })),
}));

const NOW = 1_800_000_000_000;
const OLDEST = NOW - 8 * 60_000;
const makeToken = (id: string, chain = 'eth') =>
  ({ id, chain, amount: 2, price: 3 } as TokenItem);
const write = jest.mocked(batchSaveWithPQueueAndTransaction);

const makeAfterBatchesCtx = () => ({
  owner_addr: '0xabcd',
  taskFor: 'token' as const,
  signal: new AbortController().signal,
  totalRows: 0,
  batchSize: 300,
  totalBatches: 0,
});

const getFirstWrittenRows = () =>
  (write.mock.calls[0]?.[1] ?? []) as TokenItemEntity[];

describe('Token sync cache timestamps', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
    write.mockClear();
    jest.spyOn(TokenItemEntity, 'getOldestUpdatedAt').mockResolvedValue(OLDEST);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  async function sync(tokens: TokenItem[], cleanupStale = false) {
    const pending = syncRemoteTokens('0xAbCd', tokens, { cleanupStale });
    jest.advanceTimersByTime(100);
    expect(await pending).toBe(true);
    return getFirstWrittenRows();
  }

  it.each([
    [makeToken('eth'), makeToken('arb', 'arb')],
    [makeToken('eth')],
    [],
  ])(
    'keeps the previous expiry for a partial snapshot: %j',
    async (...tokens) => {
      const rows = await sync(tokens);

      expect(TokenItemEntity.getOldestUpdatedAt).toHaveBeenCalledWith('0xabcd');
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every(row => row._local_updated_at === OLDEST)).toBe(true);
      for (const token of tokens) {
        expect(rows.find(row => row.id === token.id)).toMatchObject(token);
      }
    },
  );

  it('does not mark a partial snapshot fresh when there was no full cache', async () => {
    jest.mocked(TokenItemEntity.getOldestUpdatedAt).mockResolvedValue(0);
    const rows = await sync([makeToken('eth')]);

    expect(rows[0]?._local_updated_at).toBe(0);
  });

  it('still timestamps a full refresh with the current time', async () => {
    const rows = await sync([makeToken('eth')], true);

    expect(TokenItemEntity.getOldestUpdatedAt).not.toHaveBeenCalled();
    expect(rows[0]?._local_updated_at).toBeGreaterThanOrEqual(NOW);
    expect(rows[0]?._local_updated_at).toBeLessThanOrEqual(Date.now());
  });

  it('cleans stale rows only on the refreshed chain while preserving full-address expiry', async () => {
    const cleanupByChainSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokensByChain')
      .mockResolvedValue({ deletedCount: 1, success: true });
    const cleanupAllSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokens')
      .mockResolvedValue({ deletedCount: 0, success: true });
    write.mockImplementationOnce(async (_entity, _items, options) => {
      await options?.afterBatches?.(makeAfterBatchesCtx());
      return {
        taskKey: 'token-chain-test',
        taskSignal: new AbortController().signal,
        queueCompleted: true,
      };
    });

    const pending = syncRemoteTokens(
      '0xAbCd',
      [makeToken('weth', 'eth'), makeToken('arb', 'arb')],
      { cleanupStale: false, cleanupStaleChainServerId: 'ETH' },
    );
    jest.advanceTimersByTime(100);
    expect(await pending).toBe(true);

    expect(TokenItemEntity.getOldestUpdatedAt).toHaveBeenCalledWith('0xabcd');
    expect(cleanupAllSpy).not.toHaveBeenCalled();
    expect(cleanupByChainSpy).toHaveBeenCalledWith('0xabcd', 'eth', ['weth']);
  });

  it('skips EMPTY_TOKEN_ITEM placeholder when a single-chain refresh returns empty and cleans that chain', async () => {
    const cleanupByChainSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokensByChain')
      .mockResolvedValue({ deletedCount: 2, success: true });
    const cleanupAllSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokens')
      .mockResolvedValue({ deletedCount: 0, success: true });
    write.mockImplementationOnce(async (_entity, _items, options) => {
      await options?.afterBatches?.(makeAfterBatchesCtx());
      return {
        taskKey: 'token-empty-chain-test',
        taskSignal: new AbortController().signal,
        queueCompleted: true,
      };
    });

    const pending = syncRemoteTokens('0xAbCd', [], {
      cleanupStale: false,
      cleanupStaleChainServerId: 'ETH',
    });
    jest.advanceTimersByTime(100);
    expect(await pending).toBe(true);

    expect(getFirstWrittenRows()).toEqual([]);
    expect(cleanupAllSpy).not.toHaveBeenCalled();
    expect(cleanupByChainSpy).toHaveBeenCalledWith('0xabcd', 'eth', []);
  });

  it('merges coalesced single-chain refreshes on different chains without wiping earlier chain tokens', async () => {
    const cleanupByChainSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokensByChain')
      .mockResolvedValue({ deletedCount: 0, success: true });
    const cleanupAllSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokens')
      .mockResolvedValue({ deletedCount: 0, success: true });
    write.mockImplementationOnce(async (_entity, _items, options) => {
      await options?.afterBatches?.(makeAfterBatchesCtx());
      return {
        taskKey: 'token-multi-chain-coalesce',
        taskSignal: new AbortController().signal,
        queueCompleted: true,
      };
    });

    const p1 = syncRemoteTokens(
      '0xAbCd',
      [makeToken('eth', 'eth'), makeToken('usdc', 'eth')],
      { cleanupStale: false, cleanupStaleChainServerId: 'eth' },
    );
    const p2 = syncRemoteTokens('0xAbCd', [makeToken('arb', 'arb')], {
      cleanupStale: false,
      cleanupStaleChainServerId: 'arb',
    });

    jest.advanceTimersByTime(100);
    expect(await Promise.all([p1, p2])).toEqual([true, true]);

    const rows = getFirstWrittenRows();
    expect(rows.map(r => `${r.chain}:${r.id}`).sort()).toEqual([
      'arb:arb',
      'eth:eth',
      'eth:usdc',
    ]);
    expect(cleanupAllSpy).not.toHaveBeenCalled();
    expect(cleanupByChainSpy).toHaveBeenCalledWith('0xabcd', 'eth', [
      'eth',
      'usdc',
    ]);
    expect(cleanupByChainSpy).toHaveBeenCalledWith('0xabcd', 'arb', ['arb']);
  });

  it('preserves other chains when a single-chain refresh coalesces after a full refresh', async () => {
    const cleanupByChainSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokensByChain')
      .mockResolvedValue({ deletedCount: 0, success: true });
    const cleanupAllSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokens')
      .mockResolvedValue({ deletedCount: 0, success: true });
    write.mockImplementationOnce(async (_entity, _items, options) => {
      await options?.afterBatches?.(makeAfterBatchesCtx());
      return {
        taskKey: 'token-full-then-chain',
        taskSignal: new AbortController().signal,
        queueCompleted: true,
      };
    });

    const p1 = syncRemoteTokens(
      '0xAbCd',
      [makeToken('eth-old', 'eth'), makeToken('arb', 'arb')],
      { cleanupStale: true },
    );
    const p2 = syncRemoteTokens('0xAbCd', [makeToken('eth-new', 'eth')], {
      cleanupStale: false,
      cleanupStaleChainServerId: 'eth',
    });

    jest.advanceTimersByTime(100);
    expect(await Promise.all([p1, p2])).toEqual([true, true]);

    const rows = getFirstWrittenRows();
    expect(rows.map(r => `${r.chain}:${r.id}`).sort()).toEqual([
      'arb:arb',
      'eth:eth-new',
    ]);
    expect(cleanupAllSpy).toHaveBeenCalledTimes(1);
    expect(cleanupByChainSpy).not.toHaveBeenCalled();
  });

  it('replaces pending single-chain state when a full refresh coalesces afterwards', async () => {
    const cleanupByChainSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokensByChain')
      .mockResolvedValue({ deletedCount: 0, success: true });
    const cleanupAllSpy = jest
      .spyOn(TokenItemEntity, 'cleanupStaleTokens')
      .mockResolvedValue({ deletedCount: 0, success: true });
    write.mockImplementationOnce(async (_entity, _items, options) => {
      await options?.afterBatches?.(makeAfterBatchesCtx());
      return {
        taskKey: 'token-chain-then-full',
        taskSignal: new AbortController().signal,
        queueCompleted: true,
      };
    });

    const p1 = syncRemoteTokens('0xAbCd', [makeToken('eth-old', 'eth')], {
      cleanupStale: false,
      cleanupStaleChainServerId: 'eth',
    });
    const p2 = syncRemoteTokens(
      '0xAbCd',
      [makeToken('eth-new', 'eth'), makeToken('arb', 'arb')],
      { cleanupStale: true },
    );

    jest.advanceTimersByTime(100);
    expect(await Promise.all([p1, p2])).toEqual([true, true]);

    const rows = getFirstWrittenRows();
    expect(rows.map(r => `${r.chain}:${r.id}`).sort()).toEqual([
      'arb:arb',
      'eth:eth-new',
    ]);
    expect(cleanupAllSpy).toHaveBeenCalledTimes(1);
    expect(cleanupByChainSpy).not.toHaveBeenCalled();
  });
});

const mockGetBridgeHistoryList = jest.fn();
let mockOpenApiHost = 'https://app-api.rabby.io';

jest.mock('@/core/request', () => ({
  openapi: {
    getHost: () => mockOpenApiHost,
    getBridgeHistoryList: (...args: unknown[]) =>
      mockGetBridgeHistoryList(...args),
  },
}));

import {
  fetchLatestBridgeHistoryCached,
  invalidateLatestBridgeHistoryCache,
  resetLatestBridgeHistoryCacheForTest,
} from './latestBridgeHistoryCache';

describe('fetchLatestBridgeHistoryCached', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    mockOpenApiHost = 'https://app-api.rabby.io';
    resetLatestBridgeHistoryCacheForTest();
    mockGetBridgeHistoryList.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('hits 60s TTL cache regardless of address casing and isolates by host', async () => {
    mockGetBridgeHistoryList
      .mockResolvedValueOnce({ history_list: [{ id: 'tx1' }], total_cnt: 1 })
      .mockResolvedValueOnce({ history_list: [{ id: 'tx2' }], total_cnt: 1 });

    const first = await fetchLatestBridgeHistoryCached(
      '0xAbCdEf1234567890aBcDeF1234567890AbCdEf12',
    );
    const second = await fetchLatestBridgeHistoryCached(
      '0xabcdef1234567890abcdef1234567890abcdef12',
    );

    expect(first).toEqual({ history_list: [{ id: 'tx1' }], total_cnt: 1 });
    expect(second).toEqual(first);
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(1);

    // Host switch isolates cache
    mockOpenApiHost = 'https://mirror-api.example.com';
    const third = await fetchLatestBridgeHistoryCached(
      '0xabcdef1234567890abcdef1234567890abcdef12',
    );
    expect(third).toEqual({ history_list: [{ id: 'tx2' }], total_cnt: 1 });
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent in-flight requests and does not cache errors', async () => {
    let rejectFirst!: (err: Error) => void;
    mockGetBridgeHistoryList
      .mockImplementationOnce(
        () =>
          new Promise((_res, rej) => {
            rejectFirst = rej;
          }),
      )
      .mockResolvedValueOnce({ history_list: [{ id: 'ok' }], total_cnt: 1 });

    const p1 = fetchLatestBridgeHistoryCached('0x1111');
    const p2 = fetchLatestBridgeHistoryCached('0x1111');
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(1);

    rejectFirst(new Error('timeout'));
    await expect(p1).rejects.toThrow('timeout');
    await expect(p2).rejects.toThrow('timeout');

    const retry = await fetchLatestBridgeHistoryCached('0x1111');
    expect(retry).toEqual({ history_list: [{ id: 'ok' }], total_cnt: 1 });
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(2);
  });

  it('invalidates cached entries and prevents in-flight pre-submit responses from poisoning cache', async () => {
    let resolveInFlight!: (val: unknown) => void;
    mockGetBridgeHistoryList
      .mockImplementationOnce(
        () =>
          new Promise(res => {
            resolveInFlight = res;
          }),
      )
      .mockResolvedValueOnce({ history_list: [{ id: 'fresh' }], total_cnt: 1 });

    const pending = fetchLatestBridgeHistoryCached('0xAAA');
    invalidateLatestBridgeHistoryCache('0xaaa');
    resolveInFlight({ history_list: [{ id: 'stale' }], total_cnt: 1 });
    await pending;

    const afterSubmit = await fetchLatestBridgeHistoryCached('0xaaa');
    expect(afterSubmit).toEqual({
      history_list: [{ id: 'fresh' }],
      total_cnt: 1,
    });
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(2);
  });

  it('evicts matching in-flight requests so a post-submit call fetches fresh data immediately', async () => {
    let resolveInFlight!: (val: unknown) => void;
    mockGetBridgeHistoryList
      .mockImplementationOnce(
        () =>
          new Promise(res => {
            resolveInFlight = res;
          }),
      )
      .mockResolvedValueOnce({
        history_list: [{ id: 'fresh2' }],
        total_cnt: 1,
      });

    const stalePending = fetchLatestBridgeHistoryCached('0xBBB');
    invalidateLatestBridgeHistoryCache('0xbbb');

    const freshCall = await fetchLatestBridgeHistoryCached('0xbbb');
    expect(freshCall).toEqual({
      history_list: [{ id: 'fresh2' }],
      total_cnt: 1,
    });
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(2);

    resolveInFlight({ history_list: [{ id: 'stale2' }], total_cnt: 1 });
    await stalePending;
  });

  it('global invalidation without address blocks in-flight first request from poisoning cache', async () => {
    let resolveInFlight!: (val: unknown) => void;
    mockGetBridgeHistoryList
      .mockImplementationOnce(
        () =>
          new Promise(res => {
            resolveInFlight = res;
          }),
      )
      .mockResolvedValueOnce({
        history_list: [{ id: 'after-clear' }],
        total_cnt: 1,
      });

    const firstPending = fetchLatestBridgeHistoryCached('0xCCC');
    invalidateLatestBridgeHistoryCache(undefined);
    resolveInFlight({ history_list: [{ id: 'stale-first' }], total_cnt: 1 });
    await firstPending;

    const afterClear = await fetchLatestBridgeHistoryCached('0xccc');
    expect(afterClear).toEqual({
      history_list: [{ id: 'after-clear' }],
      total_cnt: 1,
    });
    expect(mockGetBridgeHistoryList).toHaveBeenCalledTimes(2);
  });
});

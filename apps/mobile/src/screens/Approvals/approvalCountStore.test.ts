import { act, renderHook } from '@testing-library/react-native';

const mockGetApprovalCount = jest.fn();

jest.mock('@/core/request', () => ({
  openapi: {
    getApprovalCount: (...args: unknown[]) => mockGetApprovalCount(...args),
  },
}));

import {
  APPROVAL_COUNT_CONCURRENCY,
  APPROVAL_COUNT_FLUSH_MS,
  APPROVAL_COUNT_RATE_LIMIT,
  APPROVAL_COUNT_RATE_WINDOW_MS,
  APPROVAL_COUNT_TTL_MS,
  invalidateApprovalCount,
  prefetchApprovalCounts,
  resetApprovalCountCache,
  useApprovalsSelectorCounts,
} from './approvalCountStore';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const makeAddr = (n: number) =>
  `0x${n.toString(16).padStart(40, '0')}` as const;

describe('approvalCountStore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-11T00:00:00Z'));
    mockGetApprovalCount.mockReset();
    resetApprovalCountCache();
  });

  afterEach(() => {
    resetApprovalCountCache();
    jest.useRealTimers();
  });

  it('deduplicates mixed-case addresses and in-flight requests, and respects TTL + invalidation', async () => {
    const deferred = createDeferred<{ total_asset_cnt: number }>();
    mockGetApprovalCount.mockReturnValueOnce(deferred.promise);

    const addrLower = makeAddr(1);
    const addrUpper = `0x${addrLower.slice(2).toUpperCase()}`;

    // 同批混合大小写 + 并发第二次调用均复用同一个在途请求
    const p1 = prefetchApprovalCounts([addrLower, addrUpper]);
    const p2 = prefetchApprovalCounts([addrLower]);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(1);

    deferred.resolve({ total_asset_cnt: 7 });
    await Promise.all([p1, p2]);

    // TTL 内复用缓存，不再发网络请求
    await prefetchApprovalCounts([addrLower]);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(1);

    // 主动失效后立刻重拉
    mockGetApprovalCount.mockResolvedValueOnce({ total_asset_cnt: 3 });
    invalidateApprovalCount(addrUpper);
    await prefetchApprovalCounts([addrLower]);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(2);

    // 超过 TTL 后重新拉取
    jest.advanceTimersByTime(APPROVAL_COUNT_TTL_MS + 1);
    mockGetApprovalCount.mockResolvedValueOnce({ total_asset_cnt: 9 });
    await prefetchApprovalCounts([addrLower]);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(3);
  });

  it('caps concurrency and enforces sliding-window rate limiting', async () => {
    let active = 0;
    let peakActive = 0;
    const deferreds: Deferred<{ total_asset_cnt: number }>[] = [];
    mockGetApprovalCount.mockImplementation(() => {
      active += 1;
      peakActive = Math.max(peakActive, active);
      const d = createDeferred<{ total_asset_cnt: number }>();
      deferreds.push(d);
      return d.promise.finally(() => {
        active -= 1;
      });
    });

    const addrs = Array.from({ length: 7 }, (_, i) => makeAddr(i + 1));
    const allDone = prefetchApprovalCounts(addrs);

    // 首批最多并发 3 个
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(
      APPROVAL_COUNT_CONCURRENCY,
    );
    expect(peakActive).toBe(APPROVAL_COUNT_CONCURRENCY);

    // 完成前 3 个后，同 1 秒窗口内最多再起 2 个（总数达速率上限 5）
    deferreds[0]?.resolve({ total_asset_cnt: 1 });
    deferreds[1]?.resolve({ total_asset_cnt: 2 });
    deferreds[2]?.resolve({ total_asset_cnt: 3 });
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve();
    }

    expect(mockGetApprovalCount).toHaveBeenCalledTimes(
      APPROVAL_COUNT_RATE_LIMIT,
    );

    deferreds[3]?.resolve({ total_asset_cnt: 4 });
    deferreds[4]?.resolve({ total_asset_cnt: 5 });
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve();
    }

    // 窗口未过，第 6/7 个尚未发出
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(
      APPROVAL_COUNT_RATE_LIMIT,
    );

    // 推进 1 秒窗口后，剩余 2 个开始执行
    jest.advanceTimersByTime(APPROVAL_COUNT_RATE_WINDOW_MS);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(7);

    deferreds[5]?.resolve({ total_asset_cnt: 6 });
    deferreds[6]?.resolve({ total_asset_cnt: 7 });
    await allDone;
    expect(peakActive).toBeLessThanOrEqual(APPROVAL_COUNT_CONCURRENCY);
  });

  it('cancels queued unstarted requests immediately on AbortController abort', async () => {
    const deferreds: Deferred<{ total_asset_cnt: number }>[] = [];
    mockGetApprovalCount.mockImplementation(() => {
      const d = createDeferred<{ total_asset_cnt: number }>();
      deferreds.push(d);
      return d.promise;
    });

    const controller = new AbortController();
    const addrs = Array.from({ length: 6 }, (_, i) => makeAddr(i + 10));
    const task = prefetchApprovalCounts(addrs, { signal: controller.signal });

    expect(mockGetApprovalCount).toHaveBeenCalledTimes(
      APPROVAL_COUNT_CONCURRENCY,
    );

    // 弹窗关闭触发 abort：队列中剩余 3 个地址立刻取消，永远不再发起请求
    controller.abort();
    deferreds.forEach(d => d.resolve({ total_asset_cnt: 2 }));
    await task;
    await Promise.resolve();

    expect(mockGetApprovalCount).toHaveBeenCalledTimes(
      APPROVAL_COUNT_CONCURRENCY,
    );
  });

  it('does not poison TTL cache with 0 on failure and retries on next sheet mount', async () => {
    const addr = makeAddr(99);
    mockGetApprovalCount.mockRejectedValueOnce(new Error('network error'));

    const first = renderHook(() => useApprovalsSelectorCounts([addr]));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    // 当前弹窗会话回退显示 0 避免无限骨架屏
    expect(first.result.current[addr]).toBe(0);
    first.unmount();

    // 下次打开弹窗重新请求并拿到真实数量（证明失败未污染 TTL 缓存）
    mockGetApprovalCount.mockResolvedValueOnce({ total_asset_cnt: 4 });
    const second = renderHook(() => useApprovalsSelectorCounts([addr]));
    expect(second.result.current[addr]).toBeUndefined();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(2);
    expect(second.result.current[addr]).toBe(4);
    second.unmount();
  });

  it('prevents an invalidated in-flight request from writing stale counts and lets new callers refetch immediately', async () => {
    const addr = makeAddr(123);
    const staleInFlight = createDeferred<{ total_asset_cnt: number }>();
    const freshAfterRevoke = createDeferred<{ total_asset_cnt: number }>();

    mockGetApprovalCount
      .mockReturnValueOnce(staleInFlight.promise)
      .mockReturnValueOnce(freshAfterRevoke.promise);

    // 1. 撤销前发起在途计数请求
    const staleTask = prefetchApprovalCounts([addr]);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(1);

    // 2. 在途期间完成撤销并失效缓存
    invalidateApprovalCount(addr);

    // 3. 再次打开弹窗不会复用已失效的旧 Promise，而是立刻发起新请求
    const freshTask = prefetchApprovalCounts([addr]);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(2);

    // 4. 新请求先落库（count=2），随后旧在途请求才返回（count=9），绝不能覆盖新缓存
    freshAfterRevoke.resolve({ total_asset_cnt: 2 });
    await freshTask;

    staleInFlight.resolve({ total_asset_cnt: 9 });
    await staleTask;

    const view = renderHook(() => useApprovalsSelectorCounts([addr]));
    expect(view.result.current[addr]).toBe(2);
    expect(mockGetApprovalCount).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it('batches concurrent count arrivals within the flush window into a single store commit', async () => {
    const deferreds: Deferred<{ total_asset_cnt: number }>[] = [];
    mockGetApprovalCount.mockImplementation(() => {
      const d = createDeferred<{ total_asset_cnt: number }>();
      deferreds.push(d);
      return d.promise;
    });

    const addrs = [makeAddr(201), makeAddr(202), makeAddr(203), makeAddr(204)];
    let renderCount = 0;
    const view = renderHook(() => {
      renderCount += 1;
      return useApprovalsSelectorCounts(addrs);
    });
    const baselineRenders = renderCount;

    // 前 2 个先返回，但第 3/4 个仍在途或排队，应先合批缓冲而不是连续触发两次重绘
    await act(async () => {
      deferreds[0]?.resolve({ total_asset_cnt: 1 });
      deferreds[1]?.resolve({ total_asset_cnt: 2 });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(renderCount).toBe(baselineRenders);

    // 150ms 合批窗口到期后一次性落库，仅触发 1 次重绘
    act(() => {
      jest.advanceTimersByTime(APPROVAL_COUNT_FLUSH_MS);
    });
    expect(renderCount).toBe(baselineRenders + 1);
    expect(view.result.current[addrs[0]!]).toBe(1);
    expect(view.result.current[addrs[1]!]).toBe(2);

    // 剩余 2 个完成后队列清空，立刻提交最后一批
    await act(async () => {
      deferreds[2]?.resolve({ total_asset_cnt: 3 });
      deferreds[3]?.resolve({ total_asset_cnt: 4 });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(view.result.current[addrs[2]!]).toBe(3);
    expect(view.result.current[addrs[3]!]).toBe(4);
    view.unmount();
  });
});

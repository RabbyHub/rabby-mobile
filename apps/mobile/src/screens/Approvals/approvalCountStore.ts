import { useEffect, useMemo, useState } from 'react';
import { openapi } from '@/core/request';
import { zCreate } from '@/core/utils/reexports';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

type ApprovalCountEntry = {
  count: number;
  updatedAt: number;
};

type ApprovalCountStoreState = {
  entries: Record<string, ApprovalCountEntry>;
};

export const APPROVAL_COUNT_TTL_MS = 60 * 1000;
export const APPROVAL_COUNT_CONCURRENCY = 3;
export const APPROVAL_COUNT_RATE_LIMIT = 5;
export const APPROVAL_COUNT_RATE_WINDOW_MS = 1000;
export const APPROVAL_COUNT_FLUSH_MS = 150;

const approvalCountStore = zCreate<ApprovalCountStoreState>(() => ({
  entries: {},
}));

type QueuedTask = {
  lowerAddress: string;
  rawAddress: string;
  ttlMs: number;
  signal?: AbortSignal;
  onError?: (lowerAddress: string) => void;
  cleanupAbort?: () => void;
  resolve: (value: number | undefined) => void;
};

const inFlightRequests = new Map<string, Promise<number | undefined>>();
const invalidationVersions = new Map<string, number>();
let globalInvalidationVersion = 0;
const pendingQueue: QueuedTask[] = [];
let activeCount = 0;
let recentStartTimestamps: number[] = [];
let drainTimer: ReturnType<typeof setTimeout> | null = null;
let pendingEntryUpdates: Record<string, ApprovalCountEntry> = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function clearFlushTimer() {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

function flushPendingEntries() {
  clearFlushTimer();
  const keys = Object.keys(pendingEntryUpdates);
  if (!keys.length) {
    return;
  }
  const batch = pendingEntryUpdates;
  pendingEntryUpdates = {};
  approvalCountStore.setState(prev => ({
    entries: {
      ...prev.entries,
      ...batch,
    },
  }));
}

function enqueueEntryUpdate(lowerAddress: string, entry: ApprovalCountEntry) {
  pendingEntryUpdates[lowerAddress] = entry;
  // 若已无在途与排队任务（如单地址拉取或整批最后一条），立刻落库避免多余等待
  if (activeCount <= 1 && pendingQueue.length === 0) {
    flushPendingEntries();
    return;
  }
  if (flushTimer === null) {
    flushTimer = setTimeout(flushPendingEntries, APPROVAL_COUNT_FLUSH_MS);
  }
}

function getLatestCachedEntry(lowerAddress: string) {
  return (
    pendingEntryUpdates[lowerAddress] ??
    approvalCountStore.getState().entries[lowerAddress]
  );
}

function normalizeAddress(address?: string | null): string {
  return typeof address === 'string' ? address.trim().toLowerCase() : '';
}

function isFreshEntry(
  entry: ApprovalCountEntry | undefined,
  now: number,
  ttlMs: number,
): entry is ApprovalCountEntry {
  return (
    !!entry &&
    Number.isFinite(entry.count) &&
    now >= entry.updatedAt &&
    now - entry.updatedAt < ttlMs
  );
}

function clearDrainTimer() {
  if (drainTimer !== null) {
    clearTimeout(drainTimer);
    drainTimer = null;
  }
}

function pruneRateWindow(now: number) {
  recentStartTimestamps = recentStartTimestamps.filter(
    ts => now >= ts && now - ts < APPROVAL_COUNT_RATE_WINDOW_MS,
  );
}

function removeTaskFromQueue(task: QueuedTask) {
  const index = pendingQueue.indexOf(task);
  if (index >= 0) {
    pendingQueue.splice(index, 1);
  }
  task.cleanupAbort?.();
  task.cleanupAbort = undefined;
  if (!pendingQueue.length) {
    clearDrainTimer();
  }
}

function scheduleDrain(delayMs: number) {
  if (drainTimer !== null) {
    return;
  }
  drainTimer = setTimeout(() => {
    drainTimer = null;
    drainQueue();
  }, Math.max(1, delayMs));
}

function runFetchForAddress(
  lowerAddress: string,
  rawAddress: string,
): Promise<number | undefined> {
  const existing = inFlightRequests.get(lowerAddress);
  if (existing) {
    return existing;
  }

  activeCount += 1;
  recentStartTimestamps.push(Date.now());
  const startGlobalVersion = globalInvalidationVersion;
  const startAddrVersion = invalidationVersions.get(lowerAddress) ?? 0;

  const requestPromise = openapi
    .getApprovalCount(rawAddress)
    .then(res => {
      // 在途期间若触发了撤销失效，禁止旧响应回写 60s 缓存
      if (
        globalInvalidationVersion !== startGlobalVersion ||
        (invalidationVersions.get(lowerAddress) ?? 0) !== startAddrVersion
      ) {
        return undefined;
      }
      const rawCount = res?.total_asset_cnt;
      const count =
        typeof rawCount === 'number' && Number.isFinite(rawCount)
          ? Math.max(0, rawCount)
          : 0;
      const updatedAt = Date.now();
      enqueueEntryUpdate(lowerAddress, { count, updatedAt });
      return count;
    })
    .catch(() => {
      // 请求失败绝不以 0 写入长 TTL 缓存，保留下次打开弹窗时的重试能力
      return undefined;
    })
    .finally(() => {
      if (inFlightRequests.get(lowerAddress) === requestPromise) {
        inFlightRequests.delete(lowerAddress);
      }
      activeCount = Math.max(0, activeCount - 1);
      drainQueue();
      // 所有请求结束且无排队任务时立刻合批提交剩余缓冲，不拖延 150ms
      if (activeCount === 0 && pendingQueue.length === 0) {
        flushPendingEntries();
      }
    });

  inFlightRequests.set(lowerAddress, requestPromise);
  return requestPromise;
}

function drainQueue() {
  while (pendingQueue.length > 0 && activeCount < APPROVAL_COUNT_CONCURRENCY) {
    const nextTask = pendingQueue[0];
    if (!nextTask) {
      break;
    }

    if (nextTask.signal?.aborted) {
      pendingQueue.shift();
      nextTask.cleanupAbort?.();
      nextTask.cleanupAbort = undefined;
      nextTask.resolve(undefined);
      continue;
    }

    // 排队期间若已有其他调用方拉到最新缓存或在途请求，直接复用
    const cached = getLatestCachedEntry(nextTask.lowerAddress);
    if (isFreshEntry(cached, Date.now(), nextTask.ttlMs)) {
      pendingQueue.shift();
      nextTask.cleanupAbort?.();
      nextTask.cleanupAbort = undefined;
      nextTask.resolve(cached.count);
      continue;
    }

    const inFlight = inFlightRequests.get(nextTask.lowerAddress);
    if (inFlight) {
      pendingQueue.shift();
      nextTask.cleanupAbort?.();
      nextTask.cleanupAbort = undefined;
      inFlight
        .then(count => {
          if (count === undefined && !nextTask.signal?.aborted) {
            nextTask.onError?.(nextTask.lowerAddress);
          }
          nextTask.resolve(count);
        })
        .catch(() => {
          nextTask.resolve(undefined);
        });
      continue;
    }

    const now = Date.now();
    pruneRateWindow(now);
    if (recentStartTimestamps.length >= APPROVAL_COUNT_RATE_LIMIT) {
      const oldest = recentStartTimestamps[0] ?? now;
      scheduleDrain(APPROVAL_COUNT_RATE_WINDOW_MS - (now - oldest));
      return;
    }

    pendingQueue.shift();
    nextTask.cleanupAbort?.();
    nextTask.cleanupAbort = undefined;

    runFetchForAddress(nextTask.lowerAddress, nextTask.rawAddress)
      .then(count => {
        if (count === undefined && !nextTask.signal?.aborted) {
          nextTask.onError?.(nextTask.lowerAddress);
        }
        nextTask.resolve(count);
      })
      .catch(() => {
        nextTask.resolve(undefined);
      });
  }

  if (!pendingQueue.length) {
    clearDrainTimer();
  }
}

/**
 * 仅限 Approvals 选址弹窗调用：按小写去重、TTL 缓存、in-flight 去重、并发与速率受控地预取各地址 Approve 数量。
 * 弹窗关闭/卸载时通过 `signal` 立刻取消仍在队列中未发出的任务。
 */
export function prefetchApprovalCounts(
  addresses: readonly string[],
  options?: {
    signal?: AbortSignal;
    ttlMs?: number;
    onAddressError?: (lowerAddress: string) => void;
  },
): Promise<void> {
  const signal = options?.signal;
  if (signal?.aborted || !addresses.length) {
    return Promise.resolve();
  }

  const ttlMs = options?.ttlMs ?? APPROVAL_COUNT_TTL_MS;
  const now = Date.now();

  const uniqueMap = new Map<string, string>();
  for (const raw of addresses) {
    const lower = normalizeAddress(raw);
    if (lower && !uniqueMap.has(lower)) {
      uniqueMap.set(lower, raw.trim());
    }
  }

  const tasks: Promise<number | undefined>[] = [];

  for (const [lowerAddress, rawAddress] of uniqueMap.entries()) {
    if (isFreshEntry(getLatestCachedEntry(lowerAddress), now, ttlMs)) {
      continue;
    }

    const existing = inFlightRequests.get(lowerAddress);
    if (existing) {
      tasks.push(
        existing.then(count => {
          if (count === undefined && !signal?.aborted) {
            options?.onAddressError?.(lowerAddress);
          }
          return count;
        }),
      );
      continue;
    }

    tasks.push(
      new Promise<number | undefined>(resolve => {
        const queuedTask: QueuedTask = {
          lowerAddress,
          rawAddress,
          ttlMs,
          signal,
          onError: options?.onAddressError,
          resolve,
        };

        if (signal) {
          const handleAbort = () => {
            removeTaskFromQueue(queuedTask);
            resolve(undefined);
          };
          signal.addEventListener('abort', handleAbort, { once: true });
          queuedTask.cleanupAbort = () => {
            signal.removeEventListener('abort', handleAbort);
          };
        }

        pendingQueue.push(queuedTask);
      }),
    );
  }

  if (tasks.length) {
    drainQueue();
  }

  return Promise.all(tasks).then(() => undefined);
}

/** 撤销授权成功后主动失效对应地址（或全部地址）的 Approve 数量缓存，并阻断在途旧请求回写 */
export function invalidateApprovalCount(address?: string | null) {
  if (!address) {
    globalInvalidationVersion += 1;
    invalidationVersions.clear();
    inFlightRequests.clear();
    clearFlushTimer();
    pendingEntryUpdates = {};
    approvalCountStore.setState({ entries: {} });
    return;
  }
  const lower = normalizeAddress(address);
  if (!lower) {
    return;
  }
  invalidationVersions.set(lower, (invalidationVersions.get(lower) ?? 0) + 1);
  inFlightRequests.delete(lower);
  delete pendingEntryUpdates[lower];

  const prevEntries = approvalCountStore.getState().entries;
  if (!(lower in prevEntries)) {
    return;
  }
  const nextEntries = { ...prevEntries };
  delete nextEntries[lower];
  approvalCountStore.setState({ entries: nextEntries });
}

/** 测试专用重置：清空缓存、队列与限流时间窗 */
export function resetApprovalCountCache() {
  clearDrainTimer();
  clearFlushTimer();
  pendingEntryUpdates = {};
  while (pendingQueue.length > 0) {
    const task = pendingQueue.shift();
    task?.cleanupAbort?.();
    task?.resolve(undefined);
  }
  inFlightRequests.clear();
  invalidationVersions.clear();
  globalInvalidationVersion = 0;
  activeCount = 0;
  recentStartTimestamps = [];
  approvalCountStore.setState({ entries: {} });
}

/**
 * 供 `ApprovalsAddressListSheet` 使用的按需计数 Hook：
 * - 挂载时按需拉取，卸载时立刻中止队列中未发请求；
 * - 未命中缓存且拉取中返回 `undefined`（展示骨架屏）；
 * - 单次拉取失败仅在当前弹窗会话回退显示 `0`，不污染长 TTL 缓存。
 */
export function useApprovalsSelectorCounts(addresses: readonly string[]) {
  const entries = useActivityStore(
    approvalCountStore,
    state => state.entries,
    Object.is,
    { storeLabel: 'approvals-selector-counts' },
  );
  const [sessionFailedMap, setSessionFailedMap] = useState<
    Record<string, true>
  >({});

  const addressKey = useMemo(() => {
    const uniq = Array.from(
      new Set(addresses.map(normalizeAddress).filter(Boolean)),
    ).sort();
    return uniq.join(',');
  }, [addresses]);

  useEffect(() => {
    const normalizedAddresses = addressKey ? addressKey.split(',') : [];
    setSessionFailedMap(prev => (Object.keys(prev).length ? {} : prev));
    if (!normalizedAddresses.length) {
      return;
    }

    const controller = new AbortController();
    prefetchApprovalCounts(normalizedAddresses, {
      signal: controller.signal,
      onAddressError: lower => {
        if (controller.signal.aborted) {
          return;
        }
        setSessionFailedMap(prev =>
          prev[lower] ? prev : { ...prev, [lower]: true },
        );
      },
    }).catch(() => undefined);

    return () => {
      controller.abort();
    };
  }, [addressKey]);

  return useMemo(() => {
    const map: Record<string, number | undefined> = {};
    const normalizedAddresses = addressKey ? addressKey.split(',') : [];
    for (const lower of normalizedAddresses) {
      const cached = entries[lower];
      if (cached && Number.isFinite(cached.count)) {
        map[lower] = cached.count;
      } else if (sessionFailedMap[lower]) {
        map[lower] = 0;
      } else {
        map[lower] = undefined;
      }
    }
    return map;
  }, [addressKey, entries, sessionFailedMap]);
}

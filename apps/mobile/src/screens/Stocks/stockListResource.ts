import i18next from 'i18next';
import { stockApi } from '@/core/apis/stocks';
import { openApiStore } from '@/core/storage/openapiStore';
import { directoryFromList, stockDirectoryStorage } from './stockDirectory';
import {
  frozenStockListUntil,
  stockListSnapshotStorage,
} from './stockPersistence';
import type { Market, StockDirectory, StockListData } from './types';

export const STOCK_LIST_MAX_AGE = 120000;
type Snapshot = {
  data?: StockListData;
  directory?: StockDirectory;
  received: number;
  error: boolean;
  retryAt: number;
  /** Wall-clock deadline of a list restored from a non-regular session. */
  restoredUntil?: number;
};

// One bounded, public-data resource per current API host. No timers or I/O on
// import; the visible Stocks scene owns refreshes, Home only requests once.
export function createStockListResource(
  read: () => Promise<StockListData>,
  now = () => performance.now(),
  storage?: ReturnType<typeof stockDirectoryStorage>,
  frozenStorage?: ReturnType<typeof stockListSnapshotStorage>,
) {
  let snapshot: Snapshot = {
    directory: storage?.read(),
    received: 0,
    error: false,
    retryAt: 0,
  };
  let pending: Promise<void> | null = null;
  let invalidated = false;
  let revision = 0;
  let backoff = 5000;
  let serverRetryAt = 0;
  // The full list is read lazily by the visible screen, never by Home warmup.
  let restoreChecked = !frozenStorage;
  let frozenUntil = 0;
  const restore = () => {
    if (restoreChecked) return;
    restoreChecked = true;
    const saved = snapshot.data ? undefined : frozenStorage?.read();
    if (!saved) return;
    frozenUntil = saved.until;
    snapshot = {
      ...snapshot,
      data: saved.list,
      received: -Infinity,
      restoredUntil: saved.until,
    };
  };
  const listeners = new Set<() => void>();
  const publish = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach(listener => listener());
  };
  return {
    getSnapshot: () => {
      restore();
      return snapshot;
    },
    // One write per frozen session window; the snapshot does not change in it.
    retain(market?: Market) {
      const data = snapshot.restoredUntil ? undefined : snapshot.data;
      const until = data && frozenStockListUntil(data, market);
      if (!until || until === frozenUntil) return;
      frozenUntil = until;
      frozenStorage?.write({ until, list: data });
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    invalidate: () => {
      invalidated = true;
      revision += 1;
    },
    load(force = false): Promise<void> {
      if (pending) {
        return pending;
      }
      if (
        now() < (force ? serverRetryAt : snapshot.retryAt) ||
        (!force &&
          !invalidated &&
          snapshot.data &&
          now() - snapshot.received < STOCK_LIST_MAX_AGE)
      ) {
        return Promise.resolve();
      }
      const requestRevision = revision;
      const flight = Promise.resolve()
        .then(read)
        .then(
          data => {
            if (
              data.server_time <
              (snapshot.data?.server_time ??
                snapshot.directory?.server_time ??
                0)
            ) {
              return;
            }
            invalidated = requestRevision !== revision;
            backoff = 5000;
            serverRetryAt = 0;
            const directory = directoryFromList(data, snapshot.directory);
            storage?.write(directory);
            publish({
              data,
              directory,
              received: now(),
              error: false,
              retryAt: 0,
            });
          },
          (error: unknown) => {
            const header = (
              error as { response?: { headers?: Record<string, string> } }
            )?.response?.headers?.['retry-after'];
            const retryAfter =
              header && !Number.isFinite(Number(header))
                ? Date.parse(header) - Date.now()
                : Number(header) * 1000;
            serverRetryAt = retryAfter > 0 ? now() + retryAfter : 0;
            publish({
              ...snapshot,
              error: true,
              retryAt: now() + Math.max(backoff, retryAfter || 0),
            });
            backoff = Math.min(120000, backoff * 2);
          },
        )
        .finally(() => {
          if (pending === flight) {
            pending = null;
          }
        });
      pending = flight;
      return flight;
    },
  };
}

export type StockListResource = ReturnType<typeof createStockListResource>;
let current:
  | { host: string; lang: string; resource: StockListResource }
  | undefined;
export function getStockListResource() {
  const host = openApiStore.host;
  const lang = i18next.language || 'en-US';
  if (!current || current.host !== host || current.lang !== lang) {
    current = {
      host,
      lang,
      resource: createStockListResource(
        () => stockApi.list(lang),
        undefined,
        stockDirectoryStorage(host, lang),
        stockListSnapshotStorage(host, lang),
      ),
    };
  }
  return current.resource;
}
export const prefetchStockList = () => getStockListResource().load();

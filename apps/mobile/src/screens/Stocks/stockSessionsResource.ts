import { stockApi } from '@/core/apis/stocks';
import { openApiStore } from '@/core/storage/openapiStore';
import { stockSessionsStorage } from './stockPersistence';
import type { Sessions } from './types';

export const STOCK_SESSIONS_MAX_AGE = 60000;
type Snapshot = {
  data?: Sessions;
  received: number;
  checkedAt: number;
  context?: string;
  error: boolean;
  retryAt: number;
};

// Retain one public calendar per API host, independently of sheet mounts.
// The context requests revalidation; it never discards the last calendar.
export function createStockSessionsResource(
  read: () => Promise<Sessions>,
  now = () => performance.now(),
  storage?: ReturnType<typeof stockSessionsStorage>,
) {
  // A restored calendar is shown at once and revalidated on first use; its
  // receive time maps the stored server clock onto the local monotonic clock.
  const saved = storage?.read();
  let snapshot: Snapshot = {
    data: saved,
    received: saved ? now() - (Date.now() - saved.server_time * 1000) : 0,
    checkedAt: saved ? -Infinity : 0,
    error: false,
    retryAt: 0,
  };
  let pending: Promise<void> | null = null;
  let backoff = 5000;
  const listeners = new Set<() => void>();
  const publish = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach(listener => listener());
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load(context: string, force = false): Promise<void> {
      if (pending) {
        return pending;
      }
      if (
        now() < snapshot.retryAt ||
        (!force &&
          !snapshot.error &&
          snapshot.data &&
          snapshot.context === context &&
          now() - snapshot.checkedAt < STOCK_SESSIONS_MAX_AGE)
      ) {
        return Promise.resolve();
      }
      const flight = Promise.resolve()
        .then(read)
        .then(
          data => {
            const newer =
              !snapshot.data || data.server_time > snapshot.data.server_time;
            backoff = 5000;
            if (newer) storage?.write(data);
            publish({
              data: newer ? data : snapshot.data,
              received: newer ? now() : snapshot.received,
              checkedAt: now(),
              context,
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

export type StockSessionsResource = ReturnType<
  typeof createStockSessionsResource
>;
let current: { host: string; resource: StockSessionsResource } | undefined;
export function getStockSessionsResource() {
  const host = openApiStore.host;
  if (!current || current.host !== host) {
    current = {
      host,
      resource: createStockSessionsResource(
        stockApi.sessions,
        undefined,
        stockSessionsStorage(host),
      ),
    };
  }
  return current.resource;
}

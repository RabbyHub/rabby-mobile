import { stockApi } from '@/core/apis/stocks';
import { openApiStore } from '@/core/storage/openapiStore';
import type { Kline, Range } from './types';

export const STOCK_RANGES: readonly Range[] = ['1d', '1w', '1m', '6m', '1y'];
const MAX_ENTRIES = 15;
type Snapshot = {
  data?: Kline;
  received: number;
  error: boolean;
  retryAt: number;
};
const EMPTY: Snapshot = { received: 0, error: false, retryAt: 0 };
type Entry = { snapshot: Snapshot; pending?: Promise<void>; backoff: number };
export const stockKlineKey = (symbol: string, range: Range, session: string) =>
  `${symbol}:${range}:${session}`;

// Public chart data only. No work on import, and no polling without a visible
// owner. Late responses populate their own key even after the reader switches.
export function createStockKlineResource(
  read: (symbol: string, range: Range) => Promise<Kline>,
  now = () => performance.now(),
) {
  const entries = new Map<string, Entry>();
  const listeners = new Map<string, Set<() => void>>();
  const prune = () => {
    for (const [key, entry] of entries) {
      if (entries.size <= MAX_ENTRIES) break;
      if (!entry.pending && !listeners.get(key)?.size) entries.delete(key);
    }
  };
  const resource = {
    getSnapshot: (key: string) => entries.get(key)?.snapshot ?? EMPTY,
    subscribe(key: string, listener: () => void) {
      const set = listeners.get(key) ?? new Set<() => void>();
      listeners.set(key, set);
      set.add(listener);
      return () => {
        set.delete(listener);
        if (!set.size) listeners.delete(key);
        prune();
      };
    },
    load(
      symbol: string,
      range: Range,
      session: string,
      force = false,
    ): Promise<void> {
      const key = stockKlineKey(symbol, range, session);
      const entry = entries.get(key) ?? { snapshot: EMPTY, backoff: 5000 };
      entries.delete(key);
      entries.set(key, entry);
      if (entry.pending) return entry.pending;
      const maxAge = range === '1d' ? 120000 : 300000;
      if (
        now() < entry.snapshot.retryAt ||
        (!force &&
          entry.snapshot.data &&
          now() - entry.snapshot.received < maxAge)
      ) {
        return Promise.resolve();
      }
      const publish = (snapshot: Snapshot) => {
        entry.snapshot = snapshot;
        listeners.get(key)?.forEach(listener => listener());
      };
      const flight = Promise.resolve()
        .then(() => read(symbol, range))
        .then(data => {
          if (data.symbol !== symbol || data.range !== range)
            throw new Error('Unexpected stock chart');
          const latest =
            entry.snapshot.data &&
            data.server_time < entry.snapshot.data.server_time
              ? entry.snapshot.data
              : data;
          entry.backoff = 5000;
          publish({ data: latest, received: now(), error: false, retryAt: 0 });
        })
        .catch((error: unknown) => {
          const header = (
            error as { response?: { headers?: Record<string, string> } }
          )?.response?.headers?.['retry-after'];
          const retryAfter =
            header && !Number.isFinite(Number(header))
              ? Date.parse(header) - Date.now()
              : Number(header) * 1000;
          publish({
            ...entry.snapshot,
            error: true,
            retryAt: now() + Math.max(entry.backoff, retryAfter || 0),
          });
          entry.backoff = Math.min(120000, entry.backoff * 2);
        })
        .finally(() => {
          entry.pending = undefined;
          prune();
        });
      entry.pending = flight;
      prune();
      return flight;
    },
  };
  return resource;
}
export type StockKlineResource = ReturnType<typeof createStockKlineResource>;
let current: { host: string; resource: StockKlineResource } | undefined;
export function getStockKlineResource() {
  const host = openApiStore.host;
  if (!current || current.host !== host) {
    current = { host, resource: createStockKlineResource(stockApi.kline) };
  }
  return current.resource;
}

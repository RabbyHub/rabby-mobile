import type { Stamped } from './types';

type Snapshot<T> = {
  data?: T;
  received: number;
  error: boolean;
  retryAt: number;
};
const EMPTY: Snapshot<never> = { received: 0, error: false, retryAt: 0 };
type Entry<T> = {
  snapshot: Snapshot<T>;
  pending?: Promise<void>;
  backoff: number;
};

// Public snapshots are shared across mounts. An in-flight or visible entry
// survives eviction; late responses publish only to the requested key.
export function createStockSnapshotCache<T extends Stamped>(
  limit: number,
  now = () => performance.now(),
) {
  const entries = new Map<string, Entry<T>>();
  const listeners = new Map<string, Set<() => void>>();
  const prune = () => {
    for (const [key, entry] of entries) {
      if (entries.size <= limit) {
        break;
      }
      if (!entry.pending && !listeners.get(key)?.size) {
        entries.delete(key);
      }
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
        if (!set.size) {
          listeners.delete(key);
        }
        prune();
      };
    },
    load(
      key: string,
      maxAge: number,
      read: () => Promise<T>,
      force = false,
    ): Promise<void> {
      const entry = entries.get(key) ?? { snapshot: EMPTY, backoff: 5000 };
      entries.delete(key);
      entries.set(key, entry);
      if (entry.pending) {
        return entry.pending;
      }
      if (
        now() < entry.snapshot.retryAt ||
        (!force &&
          !entry.snapshot.error &&
          entry.snapshot.data &&
          now() - entry.snapshot.received < maxAge)
      ) {
        return Promise.resolve();
      }
      const publish = (snapshot: Snapshot<T>) => {
        entry.snapshot = snapshot;
        listeners.get(key)?.forEach(listener => listener());
      };
      const flight = Promise.resolve()
        .then(read)
        .then(data => {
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

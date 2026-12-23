import { openapi } from '@/core/request';

const getOpenApiHost = () =>
  typeof openapi.getHost === 'function'
    ? openapi.getHost() || 'default'
    : 'default';

/**
 * Per-OpenAPI-host TTL cache with in-flight request deduplication.
 */
export function createHostTtlCache<T>({
  ttlMs,
  fetcher,
  shouldCache = () => true,
}: {
  ttlMs: number;
  fetcher: () => Promise<T>;
  shouldCache?: (value: T) => boolean;
}) {
  let cachedEntry: {
    host: string;
    value: T;
    updatedAt: number;
  } | null = null;
  let inFlight: {
    host: string;
    promise: Promise<T>;
  } | null = null;

  const getFresh = (host = getOpenApiHost()): T | null => {
    if (
      cachedEntry &&
      cachedEntry.host === host &&
      shouldCache(cachedEntry.value) &&
      Date.now() - cachedEntry.updatedAt < ttlMs
    ) {
      return cachedEntry.value;
    }
    return null;
  };

  const fetchForHost = (host: string): Promise<T> => {
    if (!inFlight || inFlight.host !== host) {
      const promise = fetcher()
        .then(value => {
          if (shouldCache(value) && getOpenApiHost() === host) {
            cachedEntry = {
              host,
              value,
              updatedAt: Date.now(),
            };
          }
          return value;
        })
        .finally(() => {
          if (inFlight?.promise === promise) {
            inFlight = null;
          }
        });
      inFlight = { host, promise };
    }
    return inFlight.promise;
  };

  const mount = (
    apply: (value: T) => void,
    shouldApply: (value: T) => boolean = () => true,
  ) => {
    const host = getOpenApiHost();
    const cached = getFresh(host);
    if (cached !== null) {
      apply(cached);
      return;
    }
    let cancelled = false;
    fetchForHost(host)
      .then(value => {
        if (!cancelled && shouldApply(value) && getOpenApiHost() === host) {
          apply(value);
        }
      })
      .catch(() => {
        // Keep existing state on transient error so next mount can retry.
      });
    return () => {
      cancelled = true;
    };
  };

  const reset = () => {
    cachedEntry = null;
    inFlight = null;
  };

  return {
    mount,
    reset,
  };
}

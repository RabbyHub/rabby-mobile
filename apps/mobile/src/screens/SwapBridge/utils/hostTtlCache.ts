import { openapi } from '@/core/request';

export const getOpenApiHost = () =>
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

  const fetch = (host = getOpenApiHost()): Promise<T> => {
    const cached = getFresh(host);
    if (cached !== null) {
      return Promise.resolve(cached);
    }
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

  const reset = () => {
    cachedEntry = null;
    inFlight = null;
  };

  return {
    getHost: getOpenApiHost,
    getFresh,
    fetch,
    reset,
  };
}

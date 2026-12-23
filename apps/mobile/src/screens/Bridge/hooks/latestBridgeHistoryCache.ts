import { openapi } from '@/core/request';

export type LatestBridgeHistoryResponse = Awaited<
  ReturnType<typeof openapi.getBridgeHistoryList>
>;

const LATEST_BRIDGE_HISTORY_CACHE_TTL_MS = 60_000;

const getOpenApiHost = () =>
  typeof openapi.getHost === 'function'
    ? openapi.getHost() || 'default'
    : 'default';

type CachedLatestBridgeHistoryEntry = {
  data: LatestBridgeHistoryResponse;
  updatedAt: number;
};

const cachedResponses = new Map<string, CachedLatestBridgeHistoryEntry>();
const inFlightRequests = new Map<
  string,
  Promise<LatestBridgeHistoryResponse>
>();
const invalidationVersions = new Map<string, number>();
let globalInvalidationVersion = 0;

const getInvalidationVersion = (normalizedAddress: string) =>
  invalidationVersions.get(normalizedAddress) ?? 0;

/**
 * Fetches only the latest bridge tx for initial `toChain` / `toToken` discovery
 * with per-host + lowercase-address 60s TTL caching and in-flight dedup.
 */
export const fetchLatestBridgeHistoryCached = (
  userAddress: string,
): Promise<LatestBridgeHistoryResponse> => {
  const normalizedAddress = userAddress.toLowerCase();
  const host = getOpenApiHost();
  const cacheKey = `${host}::${normalizedAddress}`;

  const cached = cachedResponses.get(cacheKey);
  if (cached) {
    if (Date.now() - cached.updatedAt < LATEST_BRIDGE_HISTORY_CACHE_TTL_MS) {
      return Promise.resolve(cached.data);
    }
    cachedResponses.delete(cacheKey);
  }

  const existingRequest = inFlightRequests.get(cacheKey);
  if (existingRequest) {
    return existingRequest;
  }

  const capturedGlobalVersion = globalInvalidationVersion;
  const capturedVersion = getInvalidationVersion(normalizedAddress);
  const request = openapi
    .getBridgeHistoryList({
      user_addr: userAddress,
      start: 0,
      limit: 1,
      is_all: true,
    })
    .then(response => {
      if (
        getOpenApiHost() === host &&
        globalInvalidationVersion === capturedGlobalVersion &&
        getInvalidationVersion(normalizedAddress) === capturedVersion
      ) {
        cachedResponses.set(cacheKey, {
          data: response,
          updatedAt: Date.now(),
        });
      }
      return response;
    })
    .finally(() => {
      if (inFlightRequests.get(cacheKey) === request) {
        inFlightRequests.delete(cacheKey);
      }
    });

  inFlightRequests.set(cacheKey, request);
  return request;
};

/**
 * Invalidates cached latest-bridge-history entries after submitting a bridge tx
 * so subsequent Bridge visits reflect the new transaction immediately.
 */
export const invalidateLatestBridgeHistoryCache = (userAddress?: string) => {
  if (!userAddress) {
    globalInvalidationVersion += 1;
    cachedResponses.clear();
    inFlightRequests.clear();
    for (const [key, version] of invalidationVersions.entries()) {
      invalidationVersions.set(key, version + 1);
    }
    return;
  }

  const normalizedAddress = userAddress.toLowerCase();
  const suffix = `::${normalizedAddress}`;
  invalidationVersions.set(
    normalizedAddress,
    getInvalidationVersion(normalizedAddress) + 1,
  );
  for (const key of Array.from(cachedResponses.keys())) {
    if (key.endsWith(suffix)) {
      cachedResponses.delete(key);
    }
  }
  for (const key of Array.from(inFlightRequests.keys())) {
    if (key.endsWith(suffix)) {
      inFlightRequests.delete(key);
    }
  }
};

export const resetLatestBridgeHistoryCacheForTest = () => {
  globalInvalidationVersion = 0;
  cachedResponses.clear();
  inFlightRequests.clear();
  invalidationVersions.clear();
};

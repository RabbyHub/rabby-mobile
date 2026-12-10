import { ensureChainListValid } from '@/utils/chain';
import { CHAINS_ENUM } from '@/types/chain';
import { ALL_SUPPORTED_BRIDGE_CHAINS } from '@rabby-wallet/rabby-bridge';
import { BridgeAggregator } from '@rabby-wallet/rabby-api/dist/types';
import { atom, useAtomValue } from 'jotai';
import { openapi } from '@/core/request';

const bridgeSupportedChainsAtom = atom(
  ensureChainListValid(ALL_SUPPORTED_BRIDGE_CHAINS as CHAINS_ENUM[]),
);

const aggregatorsListAtom = atom<BridgeAggregator[]>([]);

const BRIDGE_AGGREGATORS_CACHE_TTL_MS = 5 * 60 * 1000;

const getBridgeAggregatorsHost = () =>
  typeof openapi.getHost === 'function' ? openapi.getHost() || '' : '';

let cachedAggregatorsEntry: {
  host: string;
  list: BridgeAggregator[];
  updatedAt: number;
} | null = null;
let aggregatorsListRequest: {
  host: string;
  promise: Promise<BridgeAggregator[]>;
} | null = null;

const getFreshCachedAggregators = (host: string) => {
  if (
    cachedAggregatorsEntry &&
    cachedAggregatorsEntry.host === host &&
    cachedAggregatorsEntry.list.length > 0 &&
    Date.now() - cachedAggregatorsEntry.updatedAt <
      BRIDGE_AGGREGATORS_CACHE_TTL_MS
  ) {
    return cachedAggregatorsEntry.list;
  }
  return null;
};

const fetchBridgeAggregatorsList = (host: string) => {
  const cached = getFreshCachedAggregators(host);
  if (cached) {
    return Promise.resolve(cached);
  }
  if (!aggregatorsListRequest || aggregatorsListRequest.host !== host) {
    const request = openapi
      .getBridgeAggregatorList()
      .then(list => {
        if (
          Array.isArray(list) &&
          list.length > 0 &&
          getBridgeAggregatorsHost() === host
        ) {
          cachedAggregatorsEntry = {
            host,
            list,
            updatedAt: Date.now(),
          };
        }
        return list;
      })
      .finally(() => {
        if (aggregatorsListRequest?.promise === request) {
          aggregatorsListRequest = null;
        }
      });
    aggregatorsListRequest = { host, promise: request };
  }
  return aggregatorsListRequest.promise;
};

aggregatorsListAtom.onMount = setAtom => {
  const host = getBridgeAggregatorsHost();
  const cached = getFreshCachedAggregators(host);
  if (cached) {
    setAtom(cached);
    return;
  }
  let cancelled = false;
  fetchBridgeAggregatorsList(host)
    .then(list => {
      if (
        !cancelled &&
        Array.isArray(list) &&
        getBridgeAggregatorsHost() === host
      ) {
        setAtom(list);
      }
    })
    .catch(() => {
      // Keep existing empty list on transient failure so next mount can retry.
    });
  return () => {
    cancelled = true;
  };
};

export const resetBridgeAggregatorsCacheForTest = () => {
  cachedAggregatorsEntry = null;
  aggregatorsListRequest = null;
};

export const useBridgeSupportedChains = () =>
  useAtomValue(bridgeSupportedChainsAtom);

export const useAggregatorsList = () => useAtomValue(aggregatorsListAtom);

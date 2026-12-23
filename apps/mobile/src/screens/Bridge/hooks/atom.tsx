import { ensureChainListValid } from '@/utils/chain';
import { CHAINS_ENUM } from '@/types/chain';
import { ALL_SUPPORTED_BRIDGE_CHAINS } from '@rabby-wallet/rabby-bridge';
import { BridgeAggregator } from '@rabby-wallet/rabby-api/dist/types';
import { atom, useAtomValue } from 'jotai';
import { openapi } from '@/core/request';
import { createHostTtlCache } from '@/screens/SwapBridge/utils/hostTtlCache';

const bridgeSupportedChainsAtom = atom(
  ensureChainListValid(ALL_SUPPORTED_BRIDGE_CHAINS as CHAINS_ENUM[]),
);

const aggregatorsListAtom = atom<BridgeAggregator[]>([]);

const BRIDGE_AGGREGATORS_CACHE_TTL_MS = 5 * 60 * 1000;

const bridgeAggregatorsCache = createHostTtlCache<BridgeAggregator[]>({
  ttlMs: BRIDGE_AGGREGATORS_CACHE_TTL_MS,
  fetcher: () => openapi.getBridgeAggregatorList(),
  shouldCache: list => Array.isArray(list) && list.length > 0,
});

aggregatorsListAtom.onMount = setAtom => {
  const host = bridgeAggregatorsCache.getHost();
  const cached = bridgeAggregatorsCache.getFresh(host);
  if (cached) {
    setAtom(cached);
    return;
  }
  let cancelled = false;
  bridgeAggregatorsCache
    .fetch(host)
    .then(list => {
      if (
        !cancelled &&
        Array.isArray(list) &&
        bridgeAggregatorsCache.getHost() === host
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
  bridgeAggregatorsCache.reset();
};

export const useBridgeSupportedChains = () =>
  useAtomValue(bridgeSupportedChainsAtom);

export const useAggregatorsList = () => useAtomValue(aggregatorsListAtom);

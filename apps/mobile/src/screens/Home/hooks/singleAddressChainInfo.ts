import { useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { isEqual } from 'lodash';
import { zCreate } from '@/core/utils/reexports';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import assetsMapStore from '@/store/nfts';
import useProtocolListStore from '@/store/protocols';
import tokenStore from '@/store/tokens';
import { isDebugChainStatsForced } from '../debugChainStats';
import {
  computeNftChainAssets,
  computePortfolioChainAssets,
  computeTokenChainAssets,
  makeSingleAddressChainInfo,
  recomputeSingleAddressChainInfo,
  type SingleAddressChainInfo,
} from '../singleAddressChainDistribution';

const EMPTY_TOP_3_CHAINS: string[] = [];

const addrChainStaticsStore = zCreate<Record<string, SingleAddressChainInfo>>(
  () => ({}),
);

const addrChainProjectionState = zCreate<{
  completed: Record<string, true>;
}>(() => ({ completed: {} }));

function markAddrChainProjectionCompleted(normalizedAddress: string) {
  if (addrChainProjectionState.getState().completed[normalizedAddress]) {
    return;
  }
  addrChainProjectionState.setState(prev => ({
    completed: {
      ...prev.completed,
      [normalizedAddress]: true,
    },
  }));
}

function syncAddress(address: string) {
  if (isDebugChainStatsForced()) {
    return;
  }
  const normalizedAddress = address.toLowerCase();
  const tokens = tokenStore.getState().tokenListMap[normalizedAddress] || [];
  const portfolios =
    useProtocolListStore.getState().protocolMap[normalizedAddress] || [];
  const nfts = assetsMapStore.getState().nftsMap[normalizedAddress] || [];

  const nextToken = computeTokenChainAssets(tokens);
  const nextPortfolio = computePortfolioChainAssets(portfolios);
  const nextNft = computeNftChainAssets(nfts);

  addrChainStaticsStore.setState(prev => {
    const previousInfo = prev[normalizedAddress];
    if (
      previousInfo &&
      isEqual(previousInfo.token, nextToken) &&
      isEqual(previousInfo.portfolio, nextPortfolio) &&
      isEqual(previousInfo.nft, nextNft)
    ) {
      return prev;
    }

    const nextDomains = {
      token: nextToken,
      portfolio: nextPortfolio,
      nft: nextNft,
    };
    const computedResult = recomputeSingleAddressChainInfo(nextDomains);

    return {
      ...prev,
      [normalizedAddress]: {
        ...nextDomains,
        computedResult:
          previousInfo && isEqual(previousInfo.computedResult, computedResult)
            ? previousInfo.computedResult
            : computedResult,
      },
    };
  });

  markAddrChainProjectionCompleted(normalizedAddress);
}

export const apisAddrChainStatics = {
  syncAddress,
};

export function useSingleAddressChainInfoSync(address?: string) {
  const normalizedAddress = address?.toLowerCase();

  useEffect(() => {
    if (!normalizedAddress) {
      return;
    }

    syncAddress(normalizedAddress);

    let prevTokens = tokenStore.getState().tokenListMap[normalizedAddress];
    let prevPortfolios =
      useProtocolListStore.getState().protocolMap[normalizedAddress];
    let prevNfts = assetsMapStore.getState().nftsMap[normalizedAddress];

    const unsubTokens = tokenStore.subscribe(state => {
      const nextTokens = state.tokenListMap[normalizedAddress];
      if (nextTokens !== prevTokens) {
        prevTokens = nextTokens;
        syncAddress(normalizedAddress);
      }
    });

    const unsubProtocols = useProtocolListStore.subscribe(state => {
      const nextPortfolios = state.protocolMap[normalizedAddress];
      if (nextPortfolios !== prevPortfolios) {
        prevPortfolios = nextPortfolios;
        syncAddress(normalizedAddress);
      }
    });

    const unsubNfts = assetsMapStore.subscribe(state => {
      const nextNfts = state.nftsMap[normalizedAddress];
      if (nextNfts !== prevNfts) {
        prevNfts = nextNfts;
        syncAddress(normalizedAddress);
      }
    });

    return () => {
      unsubTokens();
      unsubProtocols();
      unsubNfts();
    };
  }, [normalizedAddress]);
}

export function useAddrChainProjectionReady(address?: string) {
  const addr = address?.toLowerCase();
  return useActivityStore(
    addrChainProjectionState,
    state => (addr ? state.completed[addr] === true : false),
    Object.is,
    { storeLabel: 'single-address-chain-stats-ready' },
  );
}

export function useAddrChainLength(address?: string) {
  const addr = address?.toLowerCase();
  const chainLength =
    useActivityStore(
      addrChainStaticsStore,
      useShallow(s => (!addr ? 0 : s[addr]?.computedResult.chainLength || 0)),
      Object.is,
      { storeLabel: 'single-address-chain-stats' },
    ) || 0;
  return { chainLength };
}

export function useAddrTop3Chains(address?: string) {
  const addr = address?.toLowerCase();
  const defaultValue = useMemo(() => EMPTY_TOP_3_CHAINS, []);
  const top3Chains =
    useActivityStore(
      addrChainStaticsStore,
      s => (!addr ? defaultValue : s[addr]?.computedResult.top3Chains),
      Object.is,
      { storeLabel: 'single-address-chain-stats' },
    ) || defaultValue;
  return { top3Chains };
}

export function getAddrChainInfo(address: string) {
  const addr = address.toLowerCase();
  return addrChainStaticsStore.getState()[addr] || makeSingleAddressChainInfo();
}

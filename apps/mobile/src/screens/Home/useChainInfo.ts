import { useEffect } from 'react';
import { zCreate } from '@/core/utils/reexports';
import { resolveValFromUpdater, UpdaterOrPartials } from '@/core/utils/store';
import { assetsMapStore } from './hooks/store';
import tokenStore, {
  getTokenEntityIdAddress,
  getTokenSnapshotsForAddresses,
  tokenEntityResourceStore,
} from '@/store/tokens';
import { debounce, isEqual } from 'lodash';
import { ChainListItem } from '@/components2024/SelectChainWithDistribute';
import useProtocolListStore from '@/store/protocols';
import {
  balanceAccountsStore,
  getSelectedBalanceAddressesSnapshot,
} from '@/store/balance';
import {
  getHomeActiveStateKey,
  homeActiveAddressStore,
} from '@/store/homeActiveAddress';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  type ChainAssetsUnit,
  computeNftMapChainAssets,
  computePortfolioChainAssets,
  computeTokenChainAssets,
  makeSingleAddressChainInfo,
  recomputeSingleAddressChainInfo,
  type SingleAddressChainInfo,
} from './singleAddressChainDistribution';
import {
  isDebugChainStatsForced,
  registerDebugChainStatsApplier,
  useDebugChainStatsForced,
} from './debugChainStats';

type FinalInfo = SingleAddressChainInfo;
const chainStaticsStore = zCreate<FinalInfo>(() => ({
  token: {},
  portfolio: {},
  nft: {},

  computedResult: {
    chainAssets: [],
    chainLength: 0,
    top3Chains: [],
  },
}));

function setFinalInfo(valOrFunc: UpdaterOrPartials<FinalInfo>) {
  chainStaticsStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
      strict: false,
    });

    return newVal;
  });
}

function isChainAssetsUnitEqual(prev: ChainAssetsUnit, next: ChainAssetsUnit) {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);
  if (prevKeys.length !== nextKeys.length) {
    return false;
  }
  return prevKeys.every(chain => {
    const nextVal = next[chain];
    return !!nextVal && prev[chain]!.isEqualTo(nextVal);
  });
}

function syncComputedChainInfo(caredAddresses: string[]): FinalInfo {
  const caredAddressSet = new Set(
    caredAddresses.map(address => address.toLowerCase()),
  );
  const protocolList = useProtocolListStore.getState().protocolMap;
  const nftListMap = assetsMapStore.getState().nftsMap;
  const tokens = getTokenSnapshotsForAddresses(caredAddresses);
  const portfolios = Object.entries(protocolList)
    .filter(([address]) => caredAddressSet.has(address.toLowerCase()))
    .flatMap(([, list]) => list || []);
  const nextDomains = {
    token: computeTokenChainAssets(tokens),
    portfolio: computePortfolioChainAssets(portfolios),
    nft: computeNftMapChainAssets(nftListMap, caredAddresses),
  };

  let settledInfo = chainStaticsStore.getState();
  chainStaticsStore.setState(prev => {
    if (
      isChainAssetsUnitEqual(prev.token, nextDomains.token) &&
      isChainAssetsUnitEqual(prev.portfolio, nextDomains.portfolio) &&
      isChainAssetsUnitEqual(prev.nft, nextDomains.nft)
    ) {
      settledInfo = prev;
      return prev;
    }

    const nextComputedResult = recomputeSingleAddressChainInfo(nextDomains);
    const prevTop3 = prev.computedResult.top3Chains;
    const nextTop3 = nextComputedResult.top3Chains;
    if (
      prevTop3.length === nextTop3.length &&
      prevTop3.every((chain, index) => chain === nextTop3[index])
    ) {
      nextComputedResult.top3Chains = prevTop3;
    }
    const nextInfo: FinalInfo = {
      ...nextDomains,
      computedResult: isEqual(prev.computedResult, nextComputedResult)
        ? prev.computedResult
        : nextComputedResult,
    };
    settledInfo = nextInfo;
    return nextInfo;
  });

  return settledInfo;
}

const debounceComputeChainList = debounce(() => {
  // Dev probe (QA 1157): keep the pinned empty-projection state until released.
  if (isDebugChainStatsForced()) {
    return;
  }
  const nextInfo = syncComputedChainInfo(getSelectedBalanceAddressesSnapshot());
  // 重算落定后若当前选中链已无资产，自动清空链筛选避免停留在假空列表
  const currentSelectedChain = otherStore.getState().selectedChainItem;
  if (
    currentSelectedChain &&
    !nextInfo.computedResult.chainAssets.some(
      item => item.chain === currentSelectedChain.chain,
    )
  ) {
    setSelectChainItem(undefined);
  }
  if (!chainProjectionState.getState().hasComputed) {
    chainProjectionState.setState({ hasComputed: true });
  }
}, 100);

/**
 * `hasComputed === false` until the aggregate chain projection has produced its
 * first result. Consumers must treat that window as loading, not as "no chains"
 * (an empty store and a settled-empty projection look the same otherwise).
 */
const chainProjectionState = zCreate<{ hasComputed: boolean }>(() => ({
  hasComputed: false,
}));

/**
 * Dev-only helper behind `target=chainLoading`: toggles a real "projection
 * pending, no chains yet" state. Releasing recomputes immediately so the page
 * recovers without a restart.
 */
function applyDebugChainStatsForced(forced: boolean) {
  if (forced) {
    // Drop the aggregate projection so consumers really see "no chains yet".
    setFinalInfo(makeSingleAddressChainInfo());
  } else {
    debounceComputeChainList();
  }
}

registerDebugChainStatsApplier(applyDebugChainStatsForced);

/** `true` while the chain projection has not produced a result yet. */
export function useChainStatsLoading() {
  const forced = useDebugChainStatsForced();
  return __DEV__ && forced;
}

export function getComputedChainInfo() {
  const baseInfo = chainStaticsStore.getState();
  return baseInfo.computedResult;
}

export function useTop3Chains() {
  return useActivityStore(
    chainStaticsStore,
    state => state.computedResult.top3Chains,
    Object.is,
    { storeLabel: 'home-chain-stats' },
  );
}

/** Chain count of the current projection; 0 once it settles with no assets. */
export function useChainLength() {
  return useActivityStore(
    chainStaticsStore,
    state => state.computedResult.chainLength,
    Object.is,
    { storeLabel: 'home-chain-stats' },
  );
}

export function getChainProjectionReady() {
  return chainProjectionState.getState().hasComputed;
}

/** `false` until the aggregate projection has produced its first result. */
export function useChainProjectionReady() {
  useEffect(() => {
    if (
      balanceAccountsStore.getState().hasResolvedSelection &&
      !chainProjectionState.getState().hasComputed
    ) {
      debounceComputeChainList();
    }
  }, []);

  return useActivityStore(
    chainProjectionState,
    state => state.hasComputed,
    Object.is,
    { storeLabel: 'home-chain-stats-ready' },
  );
}

export const otherStore = zCreate(() => {
  return {
    selectedChainItem: undefined as ChainListItem | undefined,
  };
});

export function getSelectChainItem() {
  return otherStore.getState().selectedChainItem;
}

export function useSelectedChainItem() {
  return useActivityStore(
    otherStore,
    state => state.selectedChainItem,
    Object.is,
    { storeLabel: 'home-selected-chain' },
  );
}

export function setSelectChainItem(
  valOrFunc: UpdaterOrPartials<ChainListItem | undefined>,
) {
  otherStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev.selectedChainItem, valOrFunc);

    return {
      ...prev,
      selectedChainItem: newVal,
    };
  });
}

/* computation section :start */
const hasTokenListSnapshotForAddress = (
  tokenListMap: Record<string, unknown>,
  normalizedAddress: string,
) => Object.prototype.hasOwnProperty.call(tokenListMap, normalizedAddress);

let previousTokenListMap = tokenStore.getState().tokenListMap;
let previousTokenSourceSnapshotReadiness =
  tokenStore.getState().sourceSnapshotReadyByAddress;
let previousProtocolMap = useProtocolListStore.getState().protocolMap;
let previousNftsMap = assetsMapStore.getState().nftsMap;

tokenStore.subscribe(state => {
  const nextTokenListMap = state.tokenListMap;
  const nextReadiness = state.sourceSnapshotReadyByAddress;
  const tokenListChanged = nextTokenListMap !== previousTokenListMap;
  const readinessChanged =
    nextReadiness !== previousTokenSourceSnapshotReadiness;
  if (!tokenListChanged && !readinessChanged) {
    return;
  }
  previousTokenListMap = nextTokenListMap;
  previousTokenSourceSnapshotReadiness = nextReadiness;
  if (tokenListChanged) {
    debounceComputeChainList();
    return;
  }
  // 冷启动命中 local-projection 捷径时 tokenListMap 仍为空，仅 sourceSnapshotReadyByAddress 会就绪，
  // 补一次重算，避免已恢复的投影实体未触发链统计导致链选择器被隐藏。
  const caredAddresses = getSelectedBalanceAddressesSnapshot();
  const hasReadyAddressWithoutTokenList = caredAddresses.some(address => {
    const normalized = address.toLowerCase();
    return (
      nextReadiness[normalized] === true &&
      !hasTokenListSnapshotForAddress(nextTokenListMap, normalized)
    );
  });
  if (hasReadyAddressWithoutTokenList) {
    debounceComputeChainList();
  }
});

tokenEntityResourceStore.subscribeTokenChanges(changedTokenIds => {
  const caredAddresses = getSelectedBalanceAddressesSnapshot();
  if (!caredAddresses.length) {
    return;
  }
  const caredAddressSet = new Set(
    caredAddresses.map(address => address.toLowerCase()),
  );
  const tokenListMap = tokenStore.getState().tokenListMap;
  const affectsUnloadedCaredAddress = changedTokenIds.some(tokenId => {
    const address = getTokenEntityIdAddress(tokenId);
    return (
      caredAddressSet.has(address) &&
      !hasTokenListSnapshotForAddress(tokenListMap, address)
    );
  });
  if (affectsUnloadedCaredAddress) {
    debounceComputeChainList();
  }
});

useProtocolListStore.subscribe(state => {
  const nextProtocolMap = state.protocolMap;
  if (nextProtocolMap === previousProtocolMap) {
    return;
  }
  previousProtocolMap = nextProtocolMap;
  debounceComputeChainList();
});

assetsMapStore.subscribe(state => {
  const nextNftsMap = state.nftsMap;
  if (nextNftsMap === previousNftsMap) {
    return;
  }
  previousNftsMap = nextNftsMap;
  debounceComputeChainList();
});

const getSelectionAddressesKey = (addresses: readonly string[]) =>
  Array.from(
    new Set(addresses.map(address => address.toLowerCase()).filter(Boolean)),
  )
    .sort()
    .join('|');

let previousSelectionAddressesKey = getSelectionAddressesKey(
  getSelectedBalanceAddressesSnapshot(),
);

// 首页生效地址集合变化（含 1 钱包删/替、多钱包删至 1 钱包等未改 homeActiveAddressStore 的场景）同步清空残留链筛选并重算；
// 冷启动命中 MMKV 缓存地址集时，首轮 hasResolvedSelection 就绪仍补跑一次以收敛 hasComputed。
balanceAccountsStore.subscribe(state => {
  const nextSelectionAddressesKey = getSelectionAddressesKey(
    getSelectedBalanceAddressesSnapshot(),
  );
  const selectionChanged =
    nextSelectionAddressesKey !== previousSelectionAddressesKey;
  if (selectionChanged) {
    previousSelectionAddressesKey = nextSelectionAddressesKey;
    if (otherStore.getState().selectedChainItem !== undefined) {
      setSelectChainItem(undefined);
    }
  }
  if (
    selectionChanged ||
    (state.hasResolvedSelection && !chainProjectionState.getState().hasComputed)
  ) {
    debounceComputeChainList();
  }
});

let previousHomeActiveScopeKey = getHomeActiveStateKey(
  homeActiveAddressStore.getState(),
);

// 首页切换「全部钱包 / 单地址」时清空残留链筛选，避免旧钱包所选链导致新钱包假空列表
homeActiveAddressStore.subscribe(state => {
  const nextScopeKey = getHomeActiveStateKey(state);
  if (nextScopeKey === previousHomeActiveScopeKey) {
    return;
  }
  previousHomeActiveScopeKey = nextScopeKey;
  if (otherStore.getState().selectedChainItem !== undefined) {
    setSelectChainItem(undefined);
  }
});

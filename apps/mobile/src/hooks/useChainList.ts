import { getChainList } from '@/constant/chains';
import type { Chain } from '@/constant/chains';
import { zCreate } from '@/core/utils/reexports';
import { resolveValFromUpdater, UpdaterOrPartials } from '@/core/utils/store';
import { EVENT_UPDATE_CHAIN_LIST, eventBus } from '@/utils/events';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import type { findChain } from '@/utils/chain';

type ChainListState = {
  mainnetList: ReturnType<typeof getChainList>;
  testnetList: ReturnType<typeof getChainList>;
};

type ChainItem =
  | ChainListState['mainnetList'][number]
  | ChainListState['testnetList'][number];

type ChainLookupIndex = {
  allChains: ChainItem[];
  byEnum: Map<string, ChainItem>;
  byId: Map<number, ChainItem>;
  byServerId: Map<string, ChainItem>;
  byHex: Map<string, ChainItem>;
  byNetworkId: Map<string, ChainItem>;
};

// 按 (mainnetList, testnetList) 引用两级 WeakMap 缓存，避免不同活跃作用域快照交替击穿
const lookupIndexCache = new WeakMap<
  ChainListState['mainnetList'],
  WeakMap<ChainListState['testnetList'], ChainLookupIndex>
>();

function buildChainLookupIndex(
  mainnetList: ChainListState['mainnetList'],
  testnetList: ChainListState['testnetList'],
): ChainLookupIndex {
  const allChains: ChainItem[] = [...mainnetList, ...testnetList];
  const byEnum = new Map<string, ChainItem>();
  const byId = new Map<number, ChainItem>();
  const byServerId = new Map<string, ChainItem>();
  const byHex = new Map<string, ChainItem>();
  const byNetworkId = new Map<string, ChainItem>();

  for (let i = 0; i < allChains.length; i += 1) {
    const item = allChains[i]!;
    if (item.enum && !byEnum.has(item.enum)) {
      byEnum.set(item.enum, item);
    }
    const numericId = +item.id;
    if (numericId && !byId.has(numericId)) {
      byId.set(numericId, item);
    }
    if (item.serverId && !byServerId.has(item.serverId)) {
      byServerId.set(item.serverId, item);
    }
    if (item.hex && !byHex.has(item.hex)) {
      byHex.set(item.hex, item);
    }
    if (item.network && !byNetworkId.has(item.network)) {
      byNetworkId.set(item.network, item);
    }
  }

  return {
    allChains,
    byEnum,
    byId,
    byServerId,
    byHex,
    byNetworkId,
  };
}

function getChainLookupIndex(state: ChainListState): ChainLookupIndex {
  let byTestnet = lookupIndexCache.get(state.mainnetList);
  if (!byTestnet) {
    byTestnet = new WeakMap();
    lookupIndexCache.set(state.mainnetList, byTestnet);
  }

  const cached = byTestnet.get(state.testnetList);
  if (cached) {
    return cached;
  }

  const nextIndex = buildChainLookupIndex(state.mainnetList, state.testnetList);
  byTestnet.set(state.testnetList, nextIndex);
  return nextIndex;
}

export function findChainInListState(
  state: ChainListState,
  params: Parameters<typeof findChain>[0],
): Chain | null | undefined {
  const { enum: chainEnum, id, serverId, hex, networkId } = params;
  const index = getChainLookupIndex(state);

  if (chainEnum && chainEnum.startsWith('CUSTOM_')) {
    const customId = +chainEnum.replace('CUSTOM_', '');
    return customId ? index.byId.get(customId) : undefined;
  }

  const hasEnum = Boolean(chainEnum);
  const hasId = Boolean(id);
  const hasServerId = Boolean(serverId);
  const hasHex = Boolean(hex);
  const hasNetworkId = Boolean(networkId);
  const queryCount =
    Number(hasEnum) +
    Number(hasId) +
    Number(hasServerId) +
    Number(hasHex) +
    Number(hasNetworkId);

  if (queryCount === 0) {
    return undefined;
  }

  // O(1) Map lookup for single-field queries (covers AssetAvatar & almost all callers).
  if (queryCount === 1) {
    if (hasServerId) {
      return index.byServerId.get(serverId!);
    }
    if (hasEnum) {
      return index.byEnum.get(chainEnum!);
    }
    if (hasId) {
      return index.byId.get(+id!);
    }
    if (hasHex) {
      return index.byHex.get(hex!);
    }
    return index.byNetworkId.get(networkId!);
  }

  // 多字段组合查询保留原数组遍历顺序，并复用非空守卫避免 undefined 误命中
  return index.allChains.find(
    item =>
      (hasEnum && item.enum === chainEnum) ||
      (hasId && +item.id === +id!) ||
      (hasServerId && item.serverId === serverId) ||
      (hasHex && item.hex === hex) ||
      (hasNetworkId && item.network === networkId),
  );
}

const chainListStore = zCreate<ChainListState>(() => {
  return {
    mainnetList: getChainList('mainnet'),
    testnetList: getChainList('testnet'),
  };
});

export function setChainList(valOrFunc: UpdaterOrPartials<ChainListState>) {
  return chainListStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
      strict: false,
    });

    return newVal;
  });
}

eventBus.on(EVENT_UPDATE_CHAIN_LIST, v => {
  setChainList(prev => {
    return {
      ...prev,
      ...v,
    };
  });
});

export const useChainList = () => {
  const chainList = useActivityStore(
    chainListStore,
    state => state,
    Object.is,
    { storeLabel: 'chain-list' },
  );

  return {
    ...chainList,
  };
};

export const useMainnetChainList = () =>
  useActivityStore(chainListStore, state => state.mainnetList, Object.is, {
    storeLabel: 'mainnet-chain-list',
  });

export const useFindChainInStore = ({
  id,
  serverId,
  enum: chainEnum,
  hex,
  networkId,
}: Parameters<typeof findChain>[0]) =>
  useActivityStore(
    chainListStore,
    state =>
      findChainInListState(state, {
        id,
        serverId,
        enum: chainEnum,
        hex,
        networkId,
      }),
    Object.is,
    { storeLabel: 'find-chain' },
  );

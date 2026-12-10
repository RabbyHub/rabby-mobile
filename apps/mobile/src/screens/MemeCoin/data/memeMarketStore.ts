import { chaintable } from '@/core/chaintable';
import { zCreate } from '@/core/utils/reexports';
import { appendByTokenKey, toMemeMarketItem } from './market';
import type { MemeMarketItem } from './types';

export const MEME_MARKET_PAGE_SIZE = 100;

type MemeMarketState = {
  /** chain server id the list is filtered by; null = every chain */
  chainId: string | null;
  /** chain server ids offered by the filter; empty hides it */
  chains: string[];
  items: MemeMarketItem[];
  page: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: boolean;
};

export const useMemeMarketStore = zCreate<MemeMarketState>(() => ({
  chainId: null,
  chains: [],
  items: [],
  page: 0,
  hasMore: false,
  loading: true,
  loadingMore: false,
  error: false,
}));

let chainGeneration = 0;
let inflight: { generation: number; promise: Promise<void> } | null = null;

const isCurrentChain = (chainId: string | null) =>
  useMemeMarketStore.getState().chainId === chainId;

const isCurrentGeneration = (generation: number) =>
  generation === chainGeneration;

export const refreshMemeMarket = () => {
  const generation = chainGeneration;
  const { chainId } = useMemeMarketStore.getState();
  if (inflight?.generation === generation) {
    return inflight.promise;
  }
  useMemeMarketStore.setState({ loading: true, error: false });
  const promise = chaintable
    .getMemeTokenList({ page: 1, pageSize: MEME_MARKET_PAGE_SIZE, chainId })
    .then(res => {
      // the chain was switched meanwhile: this page belongs to an earlier generation
      if (!isCurrentGeneration(generation)) {
        return;
      }
      useMemeMarketStore.setState({
        items: res.tokens.map(toMemeMarketItem),
        page: res.page,
        hasMore: res.has_more,
        loading: false,
        error: false,
      });
    })
    .catch(() => {
      if (isCurrentGeneration(generation)) {
        useMemeMarketStore.setState({ loading: false, error: true });
      }
    })
    .finally(() => {
      if (inflight?.promise === promise) {
        inflight = null;
      }
    });
  inflight = { generation, promise };
  return promise;
};

export const loadMoreMemeMarket = async () => {
  const generation = chainGeneration;
  const { chainId, loading, loadingMore, hasMore, error, page } =
    useMemeMarketStore.getState();
  if (loading || loadingMore || !hasMore || error) {
    return;
  }
  useMemeMarketStore.setState({ loadingMore: true });
  try {
    const res = await chaintable.getMemeTokenList({
      page: page + 1,
      pageSize: MEME_MARKET_PAGE_SIZE,
      chainId,
    });
    if (!isCurrentGeneration(generation)) {
      return;
    }
    useMemeMarketStore.setState(state => ({
      items: appendByTokenKey(state.items, res.tokens.map(toMemeMarketItem)),
      page: res.page,
      hasMore: res.has_more,
      loadingMore: false,
    }));
  } catch {
    if (isCurrentGeneration(generation)) {
      useMemeMarketStore.setState({ loadingMore: false });
    }
  }
};

/** null clears the filter */
export const setMemeMarketChain = (chainId: string | null) => {
  if (isCurrentChain(chainId)) {
    return;
  }
  chainGeneration += 1;
  inflight = null;
  useMemeMarketStore.setState({
    chainId,
    items: [],
    page: 0,
    hasMore: false,
    loadingMore: false,
  });
  refreshMemeMarket();
};

/** Clears an active chain filter when leaving MemeCoin so re-entry starts unfiltered. */
export const resetMemeMarketChain = () => {
  if (isCurrentChain(null)) {
    return;
  }
  chainGeneration += 1;
  inflight = null;
  useMemeMarketStore.setState({
    chainId: null,
    items: [],
    page: 0,
    hasMore: false,
    loading: true,
    loadingMore: false,
    error: false,
  });
};

/** kept for the session; a failure leaves the filter hidden until the next call */
export const loadMemeMarketChains = async () => {
  if (useMemeMarketStore.getState().chains.length) {
    return;
  }
  try {
    const chains = await chaintable.getMemeChainList();
    useMemeMarketStore.setState({ chains: chains.map(chain => chain.id) });
  } catch {}
};

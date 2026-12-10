import { chaintable } from '@/core/chaintable';
import type {
  MemeTokenListResult,
  RawMemeToken,
} from '@/core/chaintable/types';
import { toMemeMarketItem } from './market';
import {
  loadMemeMarketChains,
  loadMoreMemeMarket,
  MEME_MARKET_PAGE_SIZE,
  refreshMemeMarket,
  resetMemeMarketChain,
  setMemeMarketChain,
  useMemeMarketStore,
} from './memeMarketStore';

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

jest.mock('@/core/chaintable', () => ({
  chaintable: { getMemeTokenList: jest.fn(), getMemeChainList: jest.fn() },
}));

const fetchList = chaintable.getMemeTokenList as jest.Mock;
const fetchChains = chaintable.getMemeChainList as jest.Mock;

const raw = (id: string, chain = 'hood'): RawMemeToken => ({
  chain_id: chain,
  id,
  symbol: id.toUpperCase(),
  name: id,
  decimals: 18,
  logo_url: null,
  price: 1,
  price_24h_change: null,
  fdv_usd: 1,
});

const result = (
  page: number,
  ids: string[],
  hasMore: boolean,
): MemeTokenListResult => ({
  page,
  page_size: MEME_MARKET_PAGE_SIZE,
  has_more: hasMore,
  tokens: ids.map(id => raw(id)),
});

const ids = () => useMemeMarketStore.getState().items.map(m => m.id);

const chain = (id: string) => ({ id, name: id, logo_url: '' });

const initialState = useMemeMarketStore.getState();

beforeEach(() => {
  fetchList.mockReset();
  fetchChains.mockReset();
  useMemeMarketStore.setState(initialState, true);
});

describe('refreshMemeMarket', () => {
  it('loads page 1 and replaces the items', async () => {
    useMemeMarketStore.setState({
      items: [toMemeMarketItem(raw('old'))],
      page: 3,
      hasMore: false,
      loading: false,
    });
    fetchList.mockResolvedValueOnce(result(1, ['a', 'b'], true));

    await refreshMemeMarket();

    expect(fetchList).toHaveBeenCalledWith({
      page: 1,
      pageSize: MEME_MARKET_PAGE_SIZE,
      chainId: null,
    });
    expect(ids()).toEqual(['a', 'b']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      page: 1,
      hasMore: true,
      loading: false,
      error: false,
    });
  });

  it('shares one in-flight request', async () => {
    fetchList.mockResolvedValueOnce(result(1, ['a'], false));

    await Promise.all([refreshMemeMarket(), refreshMemeMarket()]);

    expect(fetchList).toHaveBeenCalledTimes(1);
  });

  it('flags an error when page 1 fails', async () => {
    fetchList.mockRejectedValueOnce(new Error('network'));

    await refreshMemeMarket();

    expect(useMemeMarketStore.getState()).toMatchObject({
      loading: false,
      error: true,
    });
  });
});

describe('loadMoreMemeMarket', () => {
  it('appends the next page without duplicates and advances the page', async () => {
    fetchList
      .mockResolvedValueOnce(result(1, ['a', 'b'], true))
      .mockResolvedValueOnce(result(2, ['B', 'c'], false));
    await refreshMemeMarket();

    await loadMoreMemeMarket();

    expect(fetchList).toHaveBeenLastCalledWith({
      page: 2,
      pageSize: MEME_MARKET_PAGE_SIZE,
      chainId: null,
    });
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      page: 2,
      hasMore: false,
      loadingMore: false,
    });
  });

  it('does nothing when there are no more pages', async () => {
    fetchList.mockResolvedValueOnce(result(1, ['a'], false));
    await refreshMemeMarket();

    await loadMoreMemeMarket();

    expect(fetchList).toHaveBeenCalledTimes(1);
  });

  it('stays on the same page and clears loadingMore on failure', async () => {
    fetchList
      .mockResolvedValueOnce(result(1, ['a'], true))
      .mockRejectedValueOnce(new Error('network'));
    await refreshMemeMarket();

    const pending = loadMoreMemeMarket();
    expect(useMemeMarketStore.getState().loadingMore).toBe(true);
    await pending;

    expect(ids()).toEqual(['a']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      page: 1,
      hasMore: true,
      loadingMore: false,
      error: false,
    });
  });

  it('asks for the next page of the selected chain', async () => {
    useMemeMarketStore.setState({
      chainId: 'bsc',
      page: 1,
      hasMore: true,
      loading: false,
    });
    fetchList.mockResolvedValueOnce(result(2, ['c'], false));

    await loadMoreMemeMarket();

    expect(fetchList).toHaveBeenLastCalledWith({
      page: 2,
      pageSize: MEME_MARKET_PAGE_SIZE,
      chainId: 'bsc',
    });
  });
});

describe('setMemeMarketChain', () => {
  it('clears the list and loads page 1 of the chain', async () => {
    useMemeMarketStore.setState({
      items: [toMemeMarketItem(raw('old'))],
      page: 2,
      loading: false,
    });
    fetchList.mockResolvedValueOnce(result(1, ['bnb'], true));

    setMemeMarketChain('bsc');

    expect(ids()).toEqual([]);
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: 'bsc',
      loading: true,
    });
    await refreshMemeMarket();
    expect(fetchList).toHaveBeenCalledWith({
      page: 1,
      pageSize: MEME_MARKET_PAGE_SIZE,
      chainId: 'bsc',
    });
    expect(ids()).toEqual(['bnb']);
  });

  it('does not refetch when the chain is unchanged', () => {
    setMemeMarketChain(null);

    expect(fetchList).not.toHaveBeenCalled();
  });

  it('drops a page that arrives after the chain was switched', async () => {
    let resolveAll: (value: MemeTokenListResult) => void = () => {};
    fetchList
      .mockReturnValueOnce(
        new Promise<MemeTokenListResult>(resolve => {
          resolveAll = resolve;
        }),
      )
      .mockResolvedValueOnce(result(1, ['bnb'], false));

    const all = refreshMemeMarket();
    setMemeMarketChain('bsc');
    await refreshMemeMarket();
    resolveAll(result(1, ['every'], true));
    await all;

    expect(fetchList).toHaveBeenCalledTimes(2);
    expect(ids()).toEqual(['bnb']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: 'bsc',
      hasMore: false,
      loading: false,
    });
  });

  it('drops stale pagination after switching A -> B -> A', async () => {
    let resolveOldPage3: (value: MemeTokenListResult) => void = () => {};
    useMemeMarketStore.setState({
      chainId: 'eth',
      items: [toMemeMarketItem(raw('a1', 'eth'))],
      page: 2,
      hasMore: true,
      loading: false,
    });
    fetchList
      .mockReturnValueOnce(
        new Promise<MemeTokenListResult>(resolve => {
          resolveOldPage3 = resolve;
        }),
      )
      .mockResolvedValueOnce(result(1, ['b1'], false))
      .mockResolvedValueOnce(result(1, ['a1-fresh'], true));

    const oldLoadMore = loadMoreMemeMarket();
    setMemeMarketChain('bsc');
    setMemeMarketChain('eth');
    await refreshMemeMarket();

    expect(ids()).toEqual(['a1-fresh']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: 'eth',
      page: 1,
      hasMore: true,
      loading: false,
    });

    resolveOldPage3(result(3, ['a3-stale'], false));
    await oldLoadMore;

    expect(ids()).toEqual(['a1-fresh']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: 'eth',
      page: 1,
      hasMore: true,
      loadingMore: false,
    });
  });

  it('drops stale refresh and preserves newer same-chain inflight after A -> B -> A', async () => {
    let resolveOldA: (value: MemeTokenListResult) => void = () => {};
    let resolveNewA: (value: MemeTokenListResult) => void = () => {};
    useMemeMarketStore.setState({ chainId: 'eth' });
    fetchList
      .mockReturnValueOnce(
        new Promise<MemeTokenListResult>(resolve => {
          resolveOldA = resolve;
        }),
      )
      .mockResolvedValueOnce(result(1, ['b1'], false))
      .mockReturnValueOnce(
        new Promise<MemeTokenListResult>(resolve => {
          resolveNewA = resolve;
        }),
      );

    const oldA = refreshMemeMarket();
    setMemeMarketChain('bsc');
    setMemeMarketChain('eth');

    resolveOldA(result(1, ['a-stale'], false));
    await oldA;

    expect(ids()).toEqual([]);
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: 'eth',
      loading: true,
    });

    // new A refresh is still inflight, so another refresh reuses it
    const sharedNewA = refreshMemeMarket();
    expect(fetchList).toHaveBeenCalledTimes(3);

    resolveNewA(result(1, ['a-fresh'], true));
    await sharedNewA;

    expect(ids()).toEqual(['a-fresh']);
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: 'eth',
      page: 1,
      hasMore: true,
      loading: false,
    });
  });
});

describe('resetMemeMarketChain', () => {
  it('clears the active chain filter and stale list without fetching', () => {
    useMemeMarketStore.setState({
      chainId: 'bsc',
      chains: ['hood', 'bsc'],
      items: [toMemeMarketItem(raw('bnb', 'bsc'))],
      page: 2,
      hasMore: true,
      loading: false,
      loadingMore: true,
      error: true,
    });

    resetMemeMarketChain();

    expect(fetchList).not.toHaveBeenCalled();
    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: null,
      chains: ['hood', 'bsc'],
      items: [],
      page: 0,
      hasMore: false,
      loading: true,
      loadingMore: false,
      error: false,
    });
  });

  it('keeps cached items when no chain filter is active', () => {
    const cached = [toMemeMarketItem(raw('a'))];
    useMemeMarketStore.setState({
      chainId: null,
      items: cached,
      page: 1,
      hasMore: true,
      loading: false,
    });

    resetMemeMarketChain();

    expect(useMemeMarketStore.getState()).toMatchObject({
      chainId: null,
      items: cached,
      page: 1,
      hasMore: true,
      loading: false,
    });
  });
});

describe('loadMemeMarketChains', () => {
  it('loads the chain list once', async () => {
    fetchChains.mockResolvedValueOnce([chain('hood'), chain('bsc')]);

    await loadMemeMarketChains();
    await loadMemeMarketChains();

    expect(fetchChains).toHaveBeenCalledTimes(1);
    expect(useMemeMarketStore.getState().chains).toEqual(['hood', 'bsc']);
  });

  it('stays empty on failure and tries again next time', async () => {
    fetchChains
      .mockRejectedValueOnce(new Error('Function not found.'))
      .mockResolvedValueOnce([chain('bsc')]);

    await loadMemeMarketChains();
    expect(useMemeMarketStore.getState().chains).toEqual([]);

    await loadMemeMarketChains();
    expect(useMemeMarketStore.getState().chains).toEqual(['bsc']);
  });
});

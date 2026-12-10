import { act, renderHook } from '@testing-library/react-native';
import { chaintable } from '@/core/chaintable';
import type {
  MemeTokenListResult,
  RawMemeToken,
} from '@/core/chaintable/types';
import { useMemeSearch } from './useMemeSearch';

jest.mock('@/core/chaintable', () => ({
  chaintable: { getMemeTokenList: jest.fn() },
}));

const fetchList = chaintable.getMemeTokenList as jest.Mock;

const raw = (id: string, chain: string): RawMemeToken => ({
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
  chain: string,
  ids: string[],
  hasMore = false,
): MemeTokenListResult => ({
  page: 1,
  page_size: 20,
  has_more: hasMore,
  tokens: ids.map(id => raw(id, chain)),
});

beforeEach(() => {
  jest.useFakeTimers();
  fetchList.mockReset();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useMemeSearch', () => {
  it('hides previous-chain items and shows loading when switching chains during an active search', async () => {
    let resolveBsc: (value: MemeTokenListResult) => void = () => {};
    fetchList
      .mockResolvedValueOnce(result('eth', ['pepe-eth']))
      .mockReturnValueOnce(
        new Promise<MemeTokenListResult>(resolve => {
          resolveBsc = resolve;
        }),
      );

    const { result: hook, rerender } = renderHook(
      ({ keyword, chainId }: { keyword: string; chainId: string | null }) =>
        useMemeSearch(keyword, true, chainId),
      { initialProps: { keyword: 'pepe', chainId: 'eth' as string | null } },
    );

    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(hook.current.items.map(i => i.id)).toEqual(['pepe-eth']);
    expect(hook.current.loading).toBe(false);

    rerender({ keyword: 'pepe', chainId: 'bsc' });

    // immediately hides eth results and enters loading while bsc is debouncing/pending
    expect(hook.current.items).toEqual([]);
    expect(hook.current.loading).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(fetchList).toHaveBeenLastCalledWith({
      symbol: 'pepe',
      page: 1,
      chainId: 'bsc',
    });
    expect(hook.current.items).toEqual([]);
    expect(hook.current.loading).toBe(true);

    await act(async () => {
      resolveBsc(result('bsc', ['pepe-bsc']));
      await Promise.resolve();
    });

    expect(hook.current.items.map(i => i.id)).toEqual(['pepe-bsc']);
    expect(hook.current.loading).toBe(false);
  });

  it('keeps same-chain results visible while the next keyword is debouncing', async () => {
    fetchList
      .mockResolvedValueOnce(result('eth', ['pepe-eth']))
      .mockResolvedValueOnce(result('eth', ['pepe2-eth']));

    const { result: hook, rerender } = renderHook(
      ({ keyword, chainId }: { keyword: string; chainId: string | null }) =>
        useMemeSearch(keyword, true, chainId),
      { initialProps: { keyword: 'pepe', chainId: 'eth' as string | null } },
    );

    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(hook.current.items.map(i => i.id)).toEqual(['pepe-eth']);

    rerender({ keyword: 'pepe2', chainId: 'eth' });

    expect(hook.current.items.map(i => i.id)).toEqual(['pepe-eth']);
    expect(hook.current.loading).toBe(false);

    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(hook.current.items.map(i => i.id)).toEqual(['pepe2-eth']);
  });
});

import React from 'react';
import { FlatList, Platform } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import type { TokenDetailWithPriceCurve } from '@rabby-wallet/rabby-api/dist/types';

import { WatchlistContent } from './WatchlistContent';

const mockHandleFetchTokens = jest.fn();
const mockUseWatchlistTokens = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: jest.fn(),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: jest.fn(),
}));

jest.mock('./hooks/useWatchlistTokens', () => ({
  useWatchlistTokens: (...args: unknown[]) => mockUseWatchlistTokens(...args),
}));

jest.mock('./hooks/useWatchlistPriceRefresh', () => ({
  useWatchlistPriceRefresh: () => jest.fn(),
}));

jest.mock('./cache', () => ({
  setWatchlistTopCache: jest.fn(),
}));

jest.mock('jotai', () => ({
  useAtom: () => ['default', jest.fn()],
  useSetAtom: () => jest.fn(),
}));

jest.mock('./atom', () => ({
  watchlistRealtimePriceAtom: {},
}));

jest.mock('./sort', () => ({
  watchlistTokenSortAtom: {},
  watchlistChangeSortAtom: {},
  sortWatchlistTokens: (tokens: TokenDetailWithPriceCurve[]) => tokens,
}));

jest.mock('./components/EmptyHolder', () => ({
  EmptyWatchlist: () => null,
}));

jest.mock('./components/TokenHeader', () => () => null);

jest.mock('./components/TokenItem', () => ({
  TokenItemSkeleton: () => null,
  TokenListItem: () => null,
}));

const sampleToken = {
  id: 'eth',
  chain: 'eth',
  symbol: 'ETH',
  name: 'Ethereum',
  price: 2000,
  price_24h_change: 0.05,
} as TokenDetailWithPriceCurve;

describe('WatchlistContent subview clipping', () => {
  const getFlatList = () => screen.UNSAFE_getByType(FlatList);

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWatchlistTokens.mockReturnValue({
      data: [],
      handleFetchTokens: mockHandleFetchTokens,
      loading: false,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps removeClippedSubviews false on Android from empty state to first token', () => {
    jest.replaceProperty(Platform, 'OS', 'android');

    const { rerender } = render(<WatchlistContent />);
    expect(getFlatList().props.stickyHeaderIndices).toBeUndefined();
    expect(getFlatList().props.removeClippedSubviews).toBe(false);

    mockUseWatchlistTokens.mockReturnValue({
      data: [sampleToken],
      handleFetchTokens: mockHandleFetchTokens,
      loading: false,
    });
    rerender(<WatchlistContent />);

    expect(getFlatList().props.stickyHeaderIndices).toEqual([0]);
    expect(getFlatList().props.removeClippedSubviews).toBe(false);
  });

  it('leaves removeClippedSubviews untouched on iOS', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');

    render(<WatchlistContent />);
    expect(getFlatList().props.removeClippedSubviews).toBeUndefined();
  });
});

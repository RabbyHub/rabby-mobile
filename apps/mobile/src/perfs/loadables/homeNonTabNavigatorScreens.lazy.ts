import React from 'react';
import { RootNames } from '@/constant/layout';
import { registerAppScreen } from '@/perfs/apis';
import { StockLoadingScreen } from '@/screens/Stocks/StockLoading';

export const SearchScreen = registerAppScreen<
  typeof import('@/screens/Search').default
>({
  loader: () => import('@/screens/Search'),
  name: RootNames.Search,
});

export const WatchlistScreen = registerAppScreen<
  typeof import('@/screens/Watchlist').default
>({
  loader: () => import('@/screens/Watchlist'),
  name: RootNames.Watchlist,
});

export const StocksScreen = registerAppScreen<
  typeof import('@/screens/Stocks').default
>({
  loader: () => import('@/screens/Stocks'),
  name: RootNames.Stocks,
  placeholder: React.createElement(StockLoadingScreen),
});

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

export const MemeScreen = registerAppScreen<
  typeof import('@/screens/Meme').default
>({
  loader: () => import('@/screens/Meme'),
  name: RootNames.Meme,
});

export const MarketScreen = registerAppScreen<
  typeof import('@/screens/Market').default
>({
  loader: () => import('@/screens/Market'),
  name: RootNames.Market,
});

export const StocksScreen = registerAppScreen<
  typeof import('@/screens/Stocks').default
>({
  loader: () => import('@/screens/Stocks'),
  name: RootNames.Stocks,
  placeholder: React.createElement(StockLoadingScreen),
});

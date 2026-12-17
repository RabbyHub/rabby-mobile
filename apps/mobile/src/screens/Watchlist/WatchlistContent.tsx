import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { FlatList, Platform, View } from 'react-native';

import { RootNames } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { navigateDeprecated } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';
import { tokenItemToITokenItem } from '@/utils/token';
import { useFocusEffect } from '@react-navigation/native';
import type { TokenDetailWithPriceCurve } from '@rabby-wallet/rabby-api/dist/types';

import { EmptyWatchlist } from './components/EmptyHolder';
import { useWatchlistPriceRefresh } from './hooks/useWatchlistPriceRefresh';
import { useWatchlistTokens } from './hooks/useWatchlistTokens';
import WatchListHeader from './components/TokenHeader';
import { TokenItemSkeleton, TokenListItem } from './components/TokenItem';
import {
  sortWatchlistTokens,
  watchlistChangeSortAtom,
  watchlistTokenSortAtom,
} from './sort';
import { watchlistRealtimePriceAtom } from './atom';
import { setWatchlistTopCache } from './cache';

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 0,
};
const STICKY_HEADER_INDICES = [0];

function WatchlistSkeleton() {
  return (
    <>
      {Array.from({ length: 8 }, (_, index) => (
        <TokenItemSkeleton key={index} />
      ))}
    </>
  );
}

export function WatchlistContent() {
  const { styles } = useTheme2024({ getStyle });
  const setRealtimePrice = useSetAtom(watchlistRealtimePriceAtom);
  const clearCurrentListRealtimePrice = useCallback(() => {
    setRealtimePrice({});
  }, [setRealtimePrice]);
  const {
    data: watchlistTokens,
    handleFetchTokens,
    loading: watchlistLoading,
  } = useWatchlistTokens(clearCurrentListRealtimePrice);

  const [tokenSort, setTokenSort] = useAtom(watchlistTokenSortAtom);
  const [changeSort, setChangeSort] = useAtom(watchlistChangeSortAtom);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const onViewableItemsChanged = useWatchlistPriceRefresh(
    watchlistTokens.length > 0,
  );

  useFocusEffect(
    useCallback(() => {
      handleFetchTokens();
    }, [handleFetchTokens]),
  );

  const list = useMemo(
    () => sortWatchlistTokens(watchlistTokens, tokenSort, changeSort),
    [watchlistTokens, tokenSort, changeSort],
  );

  useEffect(() => {
    setWatchlistTopCache(list);
  }, [list]);

  const handleOpenTokenDetail = useCallback(
    (token: TokenDetailWithPriceCurve) => {
      navigateDeprecated(RootNames.TokenMarketInfo, {
        token: tokenItemToITokenItem(token, ''),
        unHold: false,
        needUseCacheToken: true,
      });
    },
    [],
  );

  const handleTokenSort = useCallback(() => {
    clearCurrentListRealtimePrice();
    setTokenSort(prev => {
      if (prev === 'default') {
        return 'desc';
      }
      if (prev === 'desc') {
        return 'asc';
      }
      return 'default';
    });
    setChangeSort('default');
    handleFetchTokens(true);
  }, [
    clearCurrentListRealtimePrice,
    handleFetchTokens,
    setChangeSort,
    setTokenSort,
  ]);

  const handleChangeSort = useCallback(() => {
    clearCurrentListRealtimePrice();
    setChangeSort(prev => {
      if (prev === 'default') {
        return 'desc';
      }
      if (prev === 'desc') {
        return 'asc';
      }
      return 'default';
    });
    setTokenSort('default');
    handleFetchTokens(true);
  }, [
    clearCurrentListRealtimePrice,
    handleFetchTokens,
    setChangeSort,
    setTokenSort,
  ]);

  const renderItem = useCallback(
    ({ item, index }: { item: TokenDetailWithPriceCurve; index: number }) => (
      <TokenListItem
        item={item}
        onPress={handleOpenTokenDetail}
        style={index === 0 ? styles.firstItemPadding : undefined}
      />
    ),
    [handleOpenTokenDetail, styles.firstItemPadding],
  );

  const keyExtractor = useCallback(
    (item: TokenDetailWithPriceCurve) => item.id + '/' + item.chain,
    [],
  );

  const handleManualRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    try {
      await handleFetchTokens(true);
    } finally {
      setIsManualRefreshing(false);
    }
  }, [handleFetchTokens]);

  return (
    <FlatList
      data={list}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.listContent,
        !list.length && !watchlistLoading && styles.emptyContent,
      ]}
      ListHeaderComponent={
        list.length ? (
          <View style={styles.stickyHeader}>
            <WatchListHeader
              fdvSort={tokenSort}
              onFdvSort={handleTokenSort}
              changeSort={changeSort}
              onChangeSort={handleChangeSort}
            />
          </View>
        ) : null
      }
      stickyHeaderIndices={list.length ? STICKY_HEADER_INDICES : undefined}
      // Android ScrollView forces removeClippedSubviews off once stickyHeaderIndices
      // becomes non-empty. Flipping clipping from true to false on a mounted list
      // while Fabric inserts the first rows leaves those unlaid views detached.
      removeClippedSubviews={Platform.OS === 'android' ? false : undefined}
      ListEmptyComponent={watchlistLoading ? WatchlistSkeleton : EmptyWatchlist}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={VIEWABILITY_CONFIG}
      refreshing={isManualRefreshing}
      onRefresh={handleManualRefresh}
    />
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 160,
  },
  emptyContent: {
    justifyContent: 'center',
    paddingBottom: 0,
  },
  stickyHeader: {
    paddingBottom: 4,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  firstItemPadding: {
    paddingTop: 8,
  },
}));

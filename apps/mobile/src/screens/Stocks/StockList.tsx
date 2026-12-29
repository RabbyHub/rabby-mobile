import React, {
  useCallback,
  useEffect,
  memo,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { View, type FlatList, type ViewToken } from 'react-native';
import Animated from 'react-native-reanimated';
import PagerView from 'react-native-pager-view';
import { useNativePagerController } from '@/components2024/NativePager/useNativePagerController';
import { useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
import { StockTabs } from './StockTabs';
import { StockSortBar } from './StockSortBar';
import { StockRow } from './StockRow';
import { useStockScrollIndicator } from './StockScrollIndicator';
import { CAP_MAX_AGE } from './useStockFreshness';
import { presentedStockQuote, stockTabs } from './stockListData';
import {
  selectStockSort,
  sortStockItems,
  useStockSort,
  type StockSort,
} from './stockSort';
import { readStockQuote, type QuoteStore } from './useStockMarketData';
import type {
  StockListItem,
  StockListData,
  StockDirectory,
  Session,
} from './types';

type StockPageProps = {
  rows: StockListItem[];
  sort: StockSort;
  session?: Session;
  listSession?: Session;
  listFresh: boolean;
  initialQuotesPending: boolean;
  restored: boolean;
  online: boolean;
  caps: ReadonlyMap<string, number>;
  active: boolean;
  interactive: boolean;
  book: QuoteStore;
  asOf: number;
  onOpen: (item: StockListItem) => void;
};
const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

const StockPage = memo(function StockPage({
  rows,
  sort,
  session,
  listSession,
  listFresh,
  initialQuotesPending,
  restored,
  online,
  caps,
  active,
  interactive,
  book,
  asOf,
  onOpen,
}: StockPageProps) {
  const { colors2024: c, isLight } = useTheme2024();
  const { indicator, ...scrollProps } = useStockScrollIndicator(interactive);
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set());
  const list = useRef<FlatList>(null);
  const appliedSort = useRef(sort);
  useEffect(() => {
    if (appliedSort.current === sort) return;
    appliedSort.current = sort;
    // A newly chosen order starts from its first row on every page.
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [sort]);
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<StockListItem>[] }) => {
      setVisible(new Set(viewableItems.map(row => row.item.symbol)));
    },
    [],
  );
  return (
    <View
      style={{
        flex: 1,
        borderRadius: 14,
        overflow: 'hidden',
        backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
      }}>
      <Animated.FlatList
        ref={list}
        {...scrollProps}
        scrollEnabled={interactive}
        data={rows}
        keyExtractor={item => item.symbol}
        initialNumToRender={10}
        windowSize={3}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: 76,
          offset: 76 * index,
          index,
        })}
        onViewableItemsChanged={onViewableItemsChanged}
        renderItem={({ item }) => (
          <StockRow
            item={item}
            book={book}
            asOf={asOf}
            session={session}
            listSession={listSession}
            online={online}
            listFresh={listFresh}
            initialQuotesPending={initialQuotesPending}
            restored={restored}
            cachedCap={caps.get(item.symbol)}
            active={active && visible.has(item.symbol)}
            visible={visible.has(item.symbol)}
            onOpen={onOpen}
          />
        )}
      />
      {indicator}
    </View>
  );
});
export function StockList({
  data,
  directory,
  listFresh = true,
  initialQuotesPending = false,
  restored = false,
  sessionStart = 0,
  online = true,
  session,
  book,
  active,
  sheetOpen,
  onOpen,
}: {
  data: StockListData | StockDirectory;
  directory?: StockDirectory;
  listFresh?: boolean;
  initialQuotesPending?: boolean;
  restored?: boolean;
  sessionStart?: number;
  online?: boolean;
  session?: Session;
  book: QuoteStore;
  active: boolean;
  sheetOpen: boolean;
  onOpen: (item: StockListItem) => void;
}) {
  const { t } = useTranslation();
  const interactive = active && !sheetOpen;
  const [selectedKey, setSelectedKey] = useState('all');
  const [checkedAt, checkCaps] = useState(Date.now);
  const { caps, nextExpiry } = useMemo(() => {
    const values = new Map<string, number>();
    let earliest = Infinity;
    const now = Math.max(checkedAt, Date.now());
    for (const item of directory?.items ?? []) {
      const expires = item.capTime * 1000 + CAP_MAX_AGE;
      if (item.market_cap != null && expires > now) {
        values.set(item.symbol, item.market_cap);
        earliest = Math.min(earliest, expires);
      }
    }
    return { caps: values, nextExpiry: earliest };
  }, [directory, checkedAt]);
  useEffect(() => {
    if (!active || !Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(
      () => checkCaps(Date.now()),
      Math.max(1, nextExpiry - Date.now() + 1),
    );
    return () => clearTimeout(timer);
  }, [nextExpiry, active]);
  const sort = useStockSort();
  const asOf = Math.max(data.server_time, sessionStart);
  // The order is a snapshot of what the rows present. It is retaken when the
  // list, the sort or the first quote packet arrives, never on a quote tick,
  // so rows hold their place between list refreshes.
  const quotesReady = useSyncExternalStore(
    book.subscribe,
    () => book.getState().time > 0,
  );
  const presented = useRef({ online, listFresh, caps, asOf });
  presented.current = { online, listFresh, caps, asOf };
  const items = useMemo(() => {
    const quotes = quotesReady ? book.getState() : undefined;
    const view = presented.current;
    return sortStockItems<StockListItem>(data.items, sort, item => {
      const quote = presentedStockQuote(
        item,
        quotes && readStockQuote(quotes, item.symbol, view.asOf),
        view.online,
        view.listFresh,
      );
      return {
        marketCap: quote?.market_cap ?? view.caps.get(item.symbol),
        change: quote?.change_pct,
      };
    });
  }, [data, sort, book, quotesReady]);
  const pages = useMemo(
    () => stockTabs(data, t('page.stocks.all'), items),
    [data, t, items],
  );
  const keys = useMemo(() => pages.map(page => page.key), [pages]);
  const selected = Math.max(0, keys.indexOf(selectedKey));
  const {
    initialIndex,
    pagerRef,
    visualPosition,
    selectTab,
    handlePageScroll,
    handlePageSelected,
    handlePageScrollStateChanged,
  } = useNativePagerController({
    tabs: keys,
    activeTab: keys[selected],
    active: interactive,
    onChange: setSelectedKey,
    animateDistantTabs: true,
  });
  const select = useCallback(
    (index: number) => {
      const key = keys[index];
      if (!interactive || !key) return;
      selectTab(key);
    },
    [interactive, keys, selectTab],
  );
  return (
    <View style={{ flex: 1 }} pointerEvents={interactive ? 'auto' : 'none'}>
      <StockTabs
        tabs={pages}
        selected={selected}
        position={visualPosition}
        onSelect={select}
      />
      <StockSortBar sort={sort} onSort={selectStockSort} />
      <AnimatedPagerView
        style={{ flex: 1 }}
        ref={pagerRef}
        initialPage={initialIndex}
        scrollEnabled={interactive}
        offscreenPageLimit={1}
        onPageScroll={handlePageScroll}
        onPageScrollStateChanged={handlePageScrollStateChanged}
        onPageSelected={handlePageSelected}
        testID="stock-pager">
        {pages.map((tab, i) => (
          <View
            key={tab.key}
            collapsable={false}
            style={{ flex: 1, paddingHorizontal: 12 }}>
            {/* Native swipes can outrun JS settlement. Retain each virtual list
                and its scroll window; only the active page subscribes to quotes. */}
            <StockPage
              rows={tab.rows}
              sort={sort}
              listSession={'session' in data ? data.session : undefined}
              listFresh={listFresh}
              initialQuotesPending={initialQuotesPending}
              restored={restored}
              online={online}
              caps={caps}
              asOf={asOf}
              book={book}
              active={active && i === selected}
              interactive={interactive && i === selected}
              session={session}
              onOpen={onOpen}
            />
          </View>
        ))}
      </AnimatedPagerView>
    </View>
  );
}

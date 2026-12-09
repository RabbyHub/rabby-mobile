import React, { useCallback, useEffect, memo, useMemo, useState } from 'react';
import { View, type ViewToken } from 'react-native';
import Animated from 'react-native-reanimated';
import PagerView from 'react-native-pager-view';
import { useNativePagerController } from '@/components2024/NativePager/useNativePagerController';
import { useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
import { StockTabs } from './StockTabs';
import { StockRow } from './StockRow';
import { useStockScrollIndicator } from './StockScrollIndicator';
import { CAP_MAX_AGE } from './useStockFreshness';
import { stockTabs } from './stockListData';
import type { QuoteStore } from './useStockMarketData';
import type {
  StockListItem,
  StockListData,
  StockDirectory,
  Session,
} from './types';

type StockPageProps = {
  rows: StockListItem[];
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
    if (!active) return { caps: values, nextExpiry: earliest };
    for (const item of directory?.items ?? []) {
      const expires = item.capTime * 1000 + CAP_MAX_AGE;
      if (item.market_cap != null && expires > now) {
        values.set(item.symbol, item.market_cap);
        earliest = Math.min(earliest, expires);
      }
    }
    return { caps: values, nextExpiry: earliest };
  }, [directory, checkedAt, active]);
  useEffect(() => {
    if (!active || !Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(
      () => checkCaps(Date.now()),
      Math.max(1, nextExpiry - Date.now() + 1),
    );
    return () => clearTimeout(timer);
  }, [nextExpiry, active]);
  const pages = useMemo(() => stockTabs(data, t('page.stocks.all')), [data, t]);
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
      <AnimatedPagerView
        style={{ flex: 1, marginTop: 8 }}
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
              listSession={'session' in data ? data.session : undefined}
              listFresh={listFresh}
              initialQuotesPending={initialQuotesPending}
              restored={restored}
              online={online}
              caps={caps}
              asOf={Math.max(data.server_time, sessionStart)}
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

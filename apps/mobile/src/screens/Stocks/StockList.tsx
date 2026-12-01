import React, { useCallback, memo, useMemo, useState } from 'react';
import { View, type ViewToken } from 'react-native';
import Animated from 'react-native-reanimated';
import PagerView from 'react-native-pager-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNativePagerController } from '@/components2024/NativePager/useNativePagerController';
import { useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
import { StockTabs } from './StockTabs';
import { StockRow } from './StockRow';
import { useStockScrollIndicator } from './StockScrollIndicator';
import { stockTabs } from './stockListData';
import { StockText } from './visual';
import type { QuoteStore } from './useStockMarketData';
import type { Stock, StockListData, Session } from './types';

type StockPageProps = {
  rows: Stock[];
  session: Session;
  listSession: Session;
  active: boolean;
  book: QuoteStore;
  asOf: number;
  onOpen: (item: Stock) => void;
};
const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

const StockPage = memo(function StockPage({
  rows,
  session,
  listSession,
  active,
  book,
  asOf,
  onOpen,
}: StockPageProps) {
  const { t } = useTranslation();
  const { colors2024: c, isLight } = useTheme2024();
  const { bottom } = useSafeAreaInsets();
  const { indicator, ...scrollProps } = useStockScrollIndicator(active, bottom);
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set());
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<Stock>[] }) => {
      setVisible(new Set(viewableItems.map(row => row.item.symbol)));
    },
    [],
  );
  return (
    <View style={{ flex: 1 }}>
      <Animated.FlatList
        {...scrollProps}
        data={rows}
        keyExtractor={item => item.symbol}
        initialNumToRender={10}
        windowSize={3}
        style={{
          borderTopLeftRadius: 14,
          borderTopRightRadius: 14,
          overflow: 'hidden',
          backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
        }}
        contentContainerStyle={{ paddingBottom: bottom }}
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
            active={active && visible.has(item.symbol)}
            visible={visible.has(item.symbol)}
            onOpen={onOpen}
          />
        )}
        ListEmptyComponent={
          <StockText style={{ textAlign: 'center' }}>
            {t('page.stocks.noData')}
          </StockText>
        }
      />
      {indicator}
    </View>
  );
});
export function StockList({
  data,
  session,
  book,
  active,
  onOpen,
}: {
  data: StockListData;
  session: Session;
  book: QuoteStore;
  active: boolean;
  onOpen: (item: Stock) => void;
}) {
  const { t } = useTranslation();
  const [selectedKey, setSelectedKey] = useState('all');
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
    active,
    onChange: setSelectedKey,
    animateDistantTabs: true,
  });
  const select = useCallback(
    (index: number) => {
      const key = keys[index];
      if (!active || !key) return;
      selectTab(key);
    },
    [active, keys, selectTab],
  );
  return (
    <View style={{ flex: 1 }} pointerEvents={active ? 'auto' : 'none'}>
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
        scrollEnabled={active}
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
              listSession={data.session}
              asOf={data.server_time}
              book={book}
              active={active && i === selected}
              session={session}
              onOpen={onOpen}
            />
          </View>
        ))}
      </AnimatedPagerView>
    </View>
  );
}

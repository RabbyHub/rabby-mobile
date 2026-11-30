import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  memo,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FlatList, View, type ViewToken } from 'react-native';
import Animated from 'react-native-reanimated';
import PagerView from 'react-native-pager-view';
import { useNativePagerController } from '@/components2024/NativePager/useNativePagerController';
import { useTranslation } from 'react-i18next';
import { StockTabs } from './StockTabs';
import { StockRow } from './StockRow';
import { stockTabs } from './stockListData';
import { StockText } from './visual';
import type { QuoteStore } from './useStockMarketData';
import type { Stock, StockListData, Session } from './types';

type StockPageProps = {
  rows: Stock[];
  session: Session;
  active: boolean;
  book: QuoteStore;
  asOf: number;
  onOpen: (item: Stock) => void;
  scrollOffset: React.MutableRefObject<number>;
};
const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

const StockPage = memo(function StockPage({
  rows,
  session,
  active,
  book,
  asOf,
  onOpen,
  scrollOffset,
}: StockPageProps) {
  const { t } = useTranslation();
  const initialOffset = useRef({ x: 0, y: scrollOffset.current });
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set());
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<Stock>[] }) => {
      setVisible(new Set(viewableItems.map(row => row.item.symbol)));
    },
    [],
  );
  return (
    <FlatList
      data={rows}
      contentOffset={initialOffset.current}
      onScrollEndDrag={e => {
        scrollOffset.current = e.nativeEvent.contentOffset.y;
      }}
      onMomentumScrollEnd={e => {
        scrollOffset.current = e.nativeEvent.contentOffset.y;
      }}
      keyExtractor={item => item.symbol}
      initialNumToRender={10}
      windowSize={3}
      style={{ borderRadius: 14, overflow: 'hidden' }}
      getItemLayout={(_, index) => ({ length: 76, offset: 76 * index, index })}
      onViewableItemsChanged={onViewableItemsChanged}
      renderItem={({ item }) => (
        <StockRow
          item={item}
          book={book}
          asOf={asOf}
          session={session}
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
  const offsets = useRef(new Map<string, { current: number }>()).current;
  const [selectedKey, setSelectedKey] = useState('all');
  const pages = useMemo(() => stockTabs(data, t('page.stocks.all')), [data, t]);
  const keys = useMemo(() => pages.map(page => page.key), [pages]);
  const selected = Math.max(0, keys.indexOf(selectedKey));
  // Prepare the traversed range before issuing a native animated command.
  // Keep queued ranges alive until the final destination has settled.
  const [prepared, setPrepared] = useState<readonly string[]>([]);
  const [command, setCommand] = useState<string | null>(null);
  const onSettled = useCallback(() => {
    setPrepared([]);
  }, []);
  useEffect(() => {
    if (!active) {
      setPrepared([]);
      setCommand(null);
    }
  }, [active]);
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
    onSettled,
    animateDistantTabs: true,
  });
  const select = useCallback(
    (index: number) => {
      const key = keys[index];
      if (!active || !key) return;
      setPrepared(previous => {
        const range = keys.slice(
          Math.min(selected, index),
          Math.max(selected, index) + 1,
        );
        return [...new Set([...previous, ...range])];
      });
      setCommand(key);
    },
    [active, keys, selected],
  );
  // The destination has committed before the native command can expose it.
  useLayoutEffect(() => {
    if (command === null) return;
    selectTab(command);
    setCommand(null);
  }, [command, selectTab]);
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
            {(Math.abs(selected - i) <= 1 || prepared.includes(tab.key)) && (
              <StockPage
                scrollOffset={
                  offsets.get(tab.key) ??
                  (() => {
                    const offset = { current: 0 };
                    offsets.set(tab.key, offset);
                    return offset;
                  })()
                }
                rows={tab.rows}
                asOf={data.server_time}
                book={book}
                active={active && i === selected}
                session={session}
                onOpen={onOpen}
              />
            )}
          </View>
        ))}
      </AnimatedPagerView>
    </View>
  );
}

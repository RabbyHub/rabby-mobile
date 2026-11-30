import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FlatList, View, type ViewToken } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useWindowDimensions } from '@/core/dimensions';
import {
  PerpsProMarketPager,
  type PerpsProMarketPagerHandle,
} from '@/screens/PerpsPro/components/market/PerpsProMarketPager';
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
function StockPage({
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
}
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
  const pager = useRef<PerpsProMarketPagerHandle>(null);
  const offsets = useRef(new Map<string, { current: number }>()).current;
  const [selectedKey, setSelectedKey] = useState('all');
  const [preview, setPreview] = useState<number | null>(null);
  const commandFrame = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (commandFrame.current != null)
        cancelAnimationFrame(commandFrame.current);
    },
    [],
  );
  const pagePosition = useRef(0);
  const indicator = useSharedValue(0);
  const { width: windowWidth } = useWindowDimensions();
  const [stripWidth, setStripWidth] = useState(windowWidth);
  const pages = useMemo(() => stockTabs(data, t('page.stocks.all')), [data, t]);
  const selected = Math.max(
    0,
    pages.findIndex(p => p.key === selectedKey),
  );
  const highlighted = preview ?? selected;
  useEffect(() => {
    if (pagePosition.current !== selected) {
      pagePosition.current = selected;
      pager.current?.setPageWithoutAnimation(selected);
    }
  }, [selected]);
  const onSelected = useCallback(
    (i: number) => {
      pagePosition.current = i;
      setSelectedKey(pages[i]?.key ?? 'all');
      setPreview(null);
    },
    [pages],
  );
  const selectTab = useCallback((i: number) => {
    // Prepare a distant destination before the native transition starts.
    setPreview(i);
    if (commandFrame.current != null)
      cancelAnimationFrame(commandFrame.current);
    commandFrame.current = requestAnimationFrame(() => {
      commandFrame.current = null;
      pager.current?.setPage(i);
    });
  }, []);
  return (
    <View
      style={{ flex: 1 }}
      onLayout={e => setStripWidth(e.nativeEvent.layout.width)}
      pointerEvents={active ? 'auto' : 'none'}>
      <StockTabs
        tabs={pages}
        selected={selected}
        position={indicator}
        onSelect={selectTab}
      />
      <PerpsProMarketPager
        style={{ flex: 1, marginTop: 8 }}
        ref={pager}
        initialPage={0}
        pageWidth={stripWidth}
        indicatorPosition={indicator}
        onPagePreview={setPreview}
        onPageSelected={onSelected}>
        {pages.map((tab, i) => (
          <View
            key={tab.key}
            collapsable={false}
            style={{ flex: 1, paddingHorizontal: 12 }}>
            {(Math.abs(selected - i) <= 1 ||
              (i >= Math.min(selected, highlighted) &&
                i <= Math.max(selected, highlighted))) && (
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
      </PerpsProMarketPager>
    </View>
  );
}

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  View,
  type ViewToken,
} from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useWindowDimensions } from '@/core/dimensions';
import {
  PerpsProMarketPager,
  type PerpsProMarketPagerHandle,
} from '@/screens/PerpsPro/components/market/PerpsProMarketPager';
import { useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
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
};
function StockPage({
  rows,
  session,
  active,
  book,
  asOf,
  onOpen,
}: StockPageProps) {
  const { t } = useTranslation();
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
  const { t } = useTranslation(),
    { colors2024: c } = useTheme2024();
  const pager = useRef<PerpsProMarketPagerHandle>(null),
    strip = useRef<ScrollView>(null);
  const [selectedKey, setSelectedKey] = useState('all');
  const [preview, setPreview] = useState<number | null>(null);
  const pagePosition = useRef(0);
  const indicator = useSharedValue(0);
  const { width: windowWidth } = useWindowDimensions();
  const [stripWidth, setStripWidth] = useState(windowWidth);
  const chipFrames = useRef(
    new Map<string, { x: number; width: number }>(),
  ).current;
  const pages = useMemo(() => stockTabs(data, t('page.stocks.all')), [data, t]);
  const selected = Math.max(
    0,
    pages.findIndex(p => p.key === selectedKey),
  );
  const highlighted = preview ?? selected;
  const key = pages[highlighted]?.key ?? 'all';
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
  useEffect(() => {
    const frame = chipFrames.get(key);
    if (frame)
      strip.current?.scrollTo({
        x: Math.max(0, frame.x - (stripWidth - frame.width) / 2),
        animated: true,
      });
  }, [key, chipFrames, stripWidth]);
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{ height: 42 }}
        onLayout={e => setStripWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={strip}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            alignItems: 'center',
            paddingHorizontal: 16,
          }}>
          {pages.map((tab, i) => (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: selected === i }}
              key={tab.key}
              onPress={() => pager.current?.setPage(i)}
              onLayout={e => chipFrames.set(tab.key, e.nativeEvent.layout)}
              style={{
                backgroundColor:
                  i === highlighted ? c['market-tab-selected'] : undefined,
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 6,
                flexDirection: 'row',
                gap: 4,
              }}>
              <StockText
                weight="medium"
                color={
                  i === highlighted
                    ? c['neutral-contrast']
                    : c['neutral-secondary']
                }>
                {tab.name}
              </StockText>
              <StockText
                color={
                  i === highlighted ? c['neutral-contrast'] : c['neutral-info']
                }>
                {tab.count}
              </StockText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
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
            {(Math.abs(selected - i) <= 1 || i === highlighted) && (
              <StockPage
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

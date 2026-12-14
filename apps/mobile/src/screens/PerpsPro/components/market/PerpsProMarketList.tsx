import { PerpsProEmptyIllustration } from '../common/PerpsProEmptyIllustration';
import { Text } from '@/components/Typography';
import type { MarketDataStatus } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  BottomSheetFlatList,
  type BottomSheetFlatListMethods,
} from '@gorhom/bottom-sheet';
import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  View,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsProMarketSlot } from '../../model/marketSelectorProjection';
import type { PerpsProMarketTab } from '../../model/market';
import { PERPS_PRO_MARKET_ITEM_HEIGHT } from './marketLayout';
import { PerpsProMarketSlotRow } from './PerpsProMarketSlotRow';

const PERPS_PRO_MARKET_TOP_THRESHOLD = 1;
const PERPS_PRO_MARKET_RENDER_BATCH_PERIOD = 16;
export type PerpsProMarketListRenderProfile = 'active' | 'prepared';

const PERPS_PRO_MARKET_RENDER_PROFILES: Record<
  PerpsProMarketListRenderProfile,
  Readonly<{
    initialNumToRender: number;
    maxToRenderPerBatch: number;
    windowSize: number;
  }>
> = {
  active: {
    initialNumToRender: 12,
    maxToRenderPerBatch: 16,
    windowSize: 5,
  },
  prepared: {
    initialNumToRender: 10,
    maxToRenderPerBatch: 8,
    windowSize: 3,
  },
};
export type PerpsProMarketListHandle = {
  scrollToTopIfNeeded: () => boolean;
};

type PerpsProMarketListProps = {
  bottomInset: number;
  currentMarketKey: string | null;
  data: readonly PerpsProMarketSlot[];
  favoriteSet: ReadonlySet<string>;
  marketDataStatus: MarketDataStatus;
  onPrefetch?: (coin: string) => void;
  onRealtimeIntentCancel?: (marketKey: string) => void;
  onRealtimeIntentStart?: (marketKey: string) => void;
  onSelect: (marketKey: string) => void;
  onToggleFavorite: (marketKey: string) => void;
  pageTab: PerpsProMarketTab | 'search';
  renderProfile: PerpsProMarketListRenderProfile;
  searchMode: boolean;
};

const PerpsProMarketListComponent = forwardRef<
  PerpsProMarketListHandle,
  PerpsProMarketListProps
>(
  (
    {
      bottomInset,
      currentMarketKey,
      data,
      favoriteSet,
      marketDataStatus,
      onPrefetch,
      onRealtimeIntentCancel,
      onRealtimeIntentStart,
      onSelect,
      onToggleFavorite,
      pageTab,
      renderProfile,
      searchMode,
    },
    ref,
  ) => {
    const { isLight, styles } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();
    const listRef = useRef<BottomSheetFlatListMethods>(null);
    const isAtTopRef = useRef(true);
    const listBottomStyle = useMemo<ViewStyle>(
      () => ({ paddingBottom: Math.max(16, bottomInset) }),
      [bottomInset],
    );
    const extraData = useMemo(
      () => ({ currentMarketKey, favoriteSet }),
      [currentMarketKey, favoriteSet],
    );
    const renderConfig = PERPS_PRO_MARKET_RENDER_PROFILES[renderProfile];

    const handleScrollPositionChange = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        isAtTopRef.current =
          event.nativeEvent.contentOffset.y <= PERPS_PRO_MARKET_TOP_THRESHOLD;
      },
      [],
    );

    useImperativeHandle(
      ref,
      () => ({
        scrollToTopIfNeeded: () => {
          if (isAtTopRef.current || !listRef.current) {
            return false;
          }
          listRef.current.scrollToOffset({ animated: false, offset: 0 });
          isAtTopRef.current = true;
          return true;
        },
      }),
      [],
    );

    const getItemLayout = useCallback(
      (_: ArrayLike<PerpsProMarketSlot> | null | undefined, index: number) => ({
        index,
        length: PERPS_PRO_MARKET_ITEM_HEIGHT,
        offset: PERPS_PRO_MARKET_ITEM_HEIGHT * index,
      }),
      [],
    );

    const renderItem = useCallback<ListRenderItem<PerpsProMarketSlot>>(
      ({ item }) => {
        const selected = item.marketKey === currentMarketKey;
        return (
          <PerpsProMarketSlotRow
            canonicalCoin={item.canonicalCoin}
            favorite={favoriteSet.has(item.canonicalCoin.toUpperCase())}
            marketKey={item.marketKey}
            onPrefetch={onPrefetch}
            onRealtimeIntentCancel={onRealtimeIntentCancel}
            onRealtimeIntentStart={onRealtimeIntentStart}
            onSelect={onSelect}
            onToggleFavorite={onToggleFavorite}
            selected={selected}
          />
        );
      },
      [
        currentMarketKey,
        favoriteSet,
        onPrefetch,
        onRealtimeIntentCancel,
        onRealtimeIntentStart,
        onSelect,
        onToggleFavorite,
      ],
    );
    const isSearchEmpty =
      searchMode && marketDataStatus !== 'loading' && data.length === 0;

    return (
      <BottomSheetFlatList<PerpsProMarketSlot>
        contentContainerStyle={[
          styles.listContent,
          listBottomStyle,
          searchMode ? styles.searchListContent : undefined,
          data.length === 0 && !isSearchEmpty ? styles.emptyList : undefined,
        ]}
        data={data}
        extraData={extraData}
        getItemLayout={getItemLayout}
        initialNumToRender={renderConfig.initialNumToRender}
        keyboardShouldPersistTaps="handled"
        keyExtractor={item => item.slotKey}
        ListEmptyComponent={
          isSearchEmpty ? (
            <View
              style={styles.searchEmpty}
              testID="perps-pro-market-search-empty">
              <PerpsProEmptyIllustration
                isLight={isLight}
                testID={`perps-pro-market-search-empty-${
                  isLight ? 'light' : 'dark'
                }`}
              />
              <Text style={styles.searchEmptyText}>
                {t('page.perps.pro.marketSelector.empty')}
              </Text>
            </View>
          ) : (
            <Text style={styles.emptyText}>
              {marketDataStatus === 'loading'
                ? t('page.perps.pro.marketSelector.loading')
                : t('page.perps.pro.marketSelector.empty')}
            </Text>
          )
        }
        maxToRenderPerBatch={renderConfig.maxToRenderPerBatch}
        nestedScrollEnabled
        onMomentumScrollBegin={handleScrollPositionChange}
        onMomentumScrollEnd={handleScrollPositionChange}
        onScrollBeginDrag={handleScrollPositionChange}
        onScrollEndDrag={handleScrollPositionChange}
        ref={listRef}
        renderItem={renderItem}
        style={styles.list}
        testID={`perps-pro-market-flat-list-${pageTab}`}
        updateCellsBatchingPeriod={PERPS_PRO_MARKET_RENDER_BATCH_PERIOD}
        windowSize={renderConfig.windowSize}
      />
    );
  },
);

PerpsProMarketListComponent.displayName = 'PerpsProMarketList';

export const PerpsProMarketList = React.memo(PerpsProMarketListComponent);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 0,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyText: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  searchListContent: {
    paddingTop: 16,
  },
  searchEmpty: {
    alignItems: 'center',
    // Sheet y=246: handle 40 + search 46 + results 16 + list 16 + empty 128.
    paddingTop: 128,
  },
  searchEmptyText: {
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 12,
    textAlign: 'center',
  },
}));

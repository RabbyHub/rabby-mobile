import React, { useCallback } from 'react';
import { View } from 'react-native';
import { Tabs, useFocusedTab } from 'react-native-collapsible-tab-view';
import { useSimpleChartPreload } from '@/hooks/perps/candles/useSimpleChartPreload';
import { MarketData } from '@/hooks/perps/usePerpsStore';
import { PerpsCategoryId } from '../../Perps/constants/perpsCategories';
import { PerpsMarketItem } from '../../Perps/components/PerpsMarketSection/PerpsMarketItem';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

export const PerpsSearchTabContent: React.FC<{
  categoryId: PerpsCategoryId;
  items: MarketData[];
  showRank: boolean;
  onSelect: (coin: string) => void;
}> = ({ categoryId, items, showRank, onSelect }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const focusedTab = useFocusedTab();
  const onViewableItemsChanged = useSimpleChartPreload(
    focusedTab === categoryId,
  );

  const renderItem = useCallback(
    ({ item, index }: { item: MarketData; index: number }) => (
      <PerpsMarketItem
        item={item}
        rank={showRank ? index + 1 : undefined}
        onPress={() => onSelect(item.name)}
      />
    ),
    [showRank, onSelect],
  );

  return (
    <Tabs.FlatList
      onViewableItemsChanged={onViewableItemsChanged}
      data={items}
      keyExtractor={item => `${categoryId}-${item.name}`}
      renderItem={renderItem}
      // Collapsible tab view injects its own paddingTop into
      // contentContainerStyle; use a spacer header instead of overriding it.
      ListHeaderComponent={<View style={styles.listHeader} />}
      contentContainerStyle={styles.listContent}
    />
  );
};

const getStyle = createGetStylesTurbo(() => ({
  listHeader: {
    height: 8,
  },
  listContent: {
    paddingHorizontal: 8,
    paddingBottom: 24,
  },
}));

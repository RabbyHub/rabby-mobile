import React, { useCallback } from 'react';
import { View } from 'react-native';
import { Tabs, useFocusedTab } from 'react-native-collapsible-tab-view';
import { useSimpleChartPreload } from '@/hooks/perps/candles/useSimpleChartPreload';
import type { PerpsMarketListEntry } from '../../Perps/hooks/groupPerpsMarkets';
import { PerpsCategoryId } from '../../Perps/constants/perpsCategories';
import { PerpsMarketListRow } from '../../Perps/components/PerpsMarketSection/PerpsMarketListRow';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

export const PerpsSearchTabContent: React.FC<{
  categoryId: PerpsCategoryId;
  items: PerpsMarketListEntry[];
  showRank: boolean;
  onSelect: (coin: string) => void;
}> = ({ categoryId, items, showRank, onSelect }) => {
  const { styles } = useTheme2024({ getStyle });
  const focusedTab = useFocusedTab();
  const onViewableItemsChanged = useSimpleChartPreload(
    focusedTab === categoryId,
  );

  const renderItem = useCallback(
    ({ item, index }: { item: PerpsMarketListEntry; index: number }) => (
      <PerpsMarketListRow
        name={item.name}
        rank={showRank ? index + 1 : undefined}
        onSelect={onSelect}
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

const getStyle = createGetStyles2024(() => ({
  listHeader: {
    height: 8,
  },
  listContent: {
    paddingHorizontal: 8,
    paddingBottom: 24,
  },
}));

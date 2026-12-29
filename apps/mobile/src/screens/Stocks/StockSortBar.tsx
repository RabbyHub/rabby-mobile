import React, { memo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import ArrowDown from '@/assets2024/icons/perps/PerpsProSortArrowDown.svg';
import ArrowUp from '@/assets2024/icons/perps/PerpsProSortArrowUp.svg';
import { useTheme2024 } from '@/hooks/theme';
import { StockText } from './visual';
import { stockListLayout as layout } from './stockListLayout';
import type { StockSort, StockSortField } from './stockSort';

function SortButton({
  field,
  label,
  sort,
  onSort,
  style,
}: {
  field: StockSortField;
  label: string;
  sort: StockSort;
  onSort: (field: StockSortField) => void;
  style: StyleProp<ViewStyle>;
}) {
  const { colors2024: c } = useTheme2024();
  const active = sort.field === field;
  const arrowColor = (direction: StockSort['direction']) =>
    c[
      active && sort.direction === direction ? 'brand-default' : 'neutral-info'
    ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={hitSlop}
      onPress={() => onSort(field)}
      style={[styles.button, style]}
      testID={'stock-sort-' + field}>
      <StockText
        size={12}
        height={16}
        weight={active ? 'bold' : 'medium'}
        color={c[active ? 'brand-default' : 'neutral-secondary']}
        numberOfLines={1}
        style={styles.label}>
        {label}
      </StockText>
      <View style={styles.arrows}>
        <ArrowUp width={4.25} height={3.76} color={arrowColor('asc')} />
        <ArrowDown width={4.25} height={3.76} color={arrowColor('desc')} />
      </View>
    </Pressable>
  );
}

// One column header for every category, between the tabs and the pager. Its
// labels sit over the row columns they sort: price / market cap, and change.
export const StockSortBar = memo(function StockSortBar({
  sort,
  onSort,
}: {
  sort: StockSort;
  onSort: (field: StockSortField) => void;
}) {
  const { colors2024: c } = useTheme2024();
  const { t } = useTranslation();
  return (
    <View style={layout.sortBar} testID="stock-sort-bar">
      <StockText
        size={12}
        height={16}
        weight="medium"
        color={c['neutral-secondary']}
        numberOfLines={1}>
        {t('page.stocks.sortName')}
      </StockText>
      <View style={styles.group}>
        <SortButton
          field="marketCap"
          label={t('page.stocks.sortMarketCap')}
          sort={sort}
          onSort={onSort}
          style={styles.marketCap}
        />
        <SortButton
          field="change"
          label={t('page.stocks.sortChange')}
          sort={sort}
          onSort={onSort}
          style={styles.change}
        />
      </View>
    </View>
  );
});

// The bar is 32pt tall. The slop above borrows the tab strip's empty bottom
// padding; sideways it stays inside the 8pt gap between the two buttons.
const hitSlop = { top: 6, bottom: 6, left: 4, right: 4 };
const styles = StyleSheet.create({
  group: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  button: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: { flexShrink: 1 },
  // Only the market cap label gives way to a long translation.
  marketCap: { flexShrink: 1, minWidth: 0 },
  // Centred over the 60pt change pill.
  change: { flexShrink: 0, minWidth: 60 },
  arrows: { width: 4.25, height: 8.52, justifyContent: 'space-between' },
});

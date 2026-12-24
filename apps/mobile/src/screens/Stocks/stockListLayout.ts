import { StyleSheet } from 'react-native';

export const STOCK_SORT_BAR_HEIGHT = 32;

// Shared geometry only: the lazy skeleton must not import the chart or row.
export const stockListLayout = StyleSheet.create({
  // Column labels share the rows' content edges: 12 card inset + 12 padding.
  sortBar: {
    height: STOCK_SORT_BAR_HEIGHT,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  row: {
    height: 76,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // The ticker and leverage set the minimum width. The name fits that column.
  company: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 6 },
  companyNameLine: { height: 20 },
  companyName: { position: 'absolute', left: 0, right: 0 },
  market: {
    minWidth: 216,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chart: { width: 60, height: 36 },
  quote: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    gap: 8,
  },
  // Hug the wider value, then center both lines within that shared width.
  price: { flexShrink: 0, minWidth: 0, alignItems: 'center', gap: 6 },
  priceLine: {
    height: 22,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  numericText: { maxWidth: '100%', textAlign: 'center' },
  // Let the extended quote keep its native font size. The market group's
  // flexible gap gives way before the price column needs to shrink.
  change: { minWidth: 60, flexShrink: 0, gap: 4, alignItems: 'flex-start' },
  extended: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});

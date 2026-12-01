import { StyleSheet } from 'react-native';

// Shared geometry only: the lazy skeleton must not import the chart or row.
export const stockListLayout = StyleSheet.create({
  row: {
    height: 76,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  company: { flex: 1, minWidth: 80, gap: 4 },
  market: {
    width: 232,
    flexShrink: 1,
    minWidth: 0,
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
  price: { flexShrink: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  priceLine: {
    height: 22,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  numericText: { maxWidth: '100%', textAlign: 'center' },
  change: { width: 60, gap: 4, alignItems: 'center' },
  extended: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  extendedText: { flexShrink: 1 },
});

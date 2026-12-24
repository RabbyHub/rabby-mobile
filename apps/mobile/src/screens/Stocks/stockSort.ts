import { zCreate } from '@/core/utils/reexports';

export type StockSortField = 'marketCap' | 'change';
export type StockSort = {
  field: StockSortField;
  direction: 'asc' | 'desc';
};
type SortValue = number | null | undefined;
export type StockSortValues = Record<StockSortField, SortValue>;

// The server's own order: /v1/stock/list defaults to market cap, descending.
export const DEFAULT_STOCK_SORT: StockSort = {
  field: 'marketCap',
  direction: 'desc',
};

// Kept for the app session, like the Perps Pro market selector. A cold start
// returns to the default.
export const useStockSort = zCreate<StockSort>(() => DEFAULT_STOCK_SORT);

// Another field starts descending; the active field flips its direction.
export function nextStockSort(
  current: StockSort,
  field: StockSortField,
): StockSort {
  return {
    field,
    direction:
      current.field === field && current.direction === 'desc' ? 'asc' : 'desc',
  };
}

export const selectStockSort = (field: StockSortField) =>
  useStockSort.setState(current => nextStockSort(current, field));

const finite = (value: SortValue) =>
  value != null && Number.isFinite(value) ? value : null;

// Follows the list endpoint's sort_by contract: rows without a value go last
// in both directions, and equal values keep the larger market cap first.
export function sortStockItems<T>(
  items: T[],
  sort: StockSort,
  valuesOf: (item: T) => StockSortValues,
): T[] {
  if (
    sort.field === DEFAULT_STOCK_SORT.field &&
    sort.direction === DEFAULT_STOCK_SORT.direction
  )
    return items;
  const sign = sort.direction === 'asc' ? 1 : -1;
  return items
    .map((item, index) => {
      const values = valuesOf(item);
      return {
        item,
        index,
        value: finite(values[sort.field]),
        cap: finite(values.marketCap),
      };
    })
    .sort((a, b) => {
      if (a.value !== b.value) {
        if (a.value == null) return 1;
        if (b.value == null) return -1;
        return sign * (a.value - b.value);
      }
      if (a.cap !== b.cap) {
        if (a.cap == null) return 1;
        if (b.cap == null) return -1;
        return b.cap - a.cap;
      }
      return a.index - b.index;
    })
    .map(entry => entry.item);
}

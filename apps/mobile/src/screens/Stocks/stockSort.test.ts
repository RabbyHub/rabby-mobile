import {
  DEFAULT_STOCK_SORT,
  nextStockSort,
  sortStockItems,
  type StockSort,
  type StockSortValues,
} from './stockSort';

const rows: (StockSortValues & { symbol: string })[] = [
  { symbol: 'A', marketCap: 500, change: 0.01 },
  { symbol: 'B', marketCap: 400, change: null },
  { symbol: 'C', marketCap: 300, change: 0.03 },
  { symbol: 'D', marketCap: 200, change: 0.01 },
  { symbol: 'E', marketCap: null, change: -0.02 },
];
const order = (field: StockSort['field'], direction: StockSort['direction']) =>
  sortStockItems(rows, { field, direction }, row => row)
    .map(row => row.symbol)
    .join('');

it('keeps the server order for the default sort', () => {
  expect(sortStockItems(rows, DEFAULT_STOCK_SORT, row => row)).toBe(rows);
});

it('puts missing values last and breaks ties by market cap like the list endpoint', () => {
  expect(order('change', 'desc')).toBe('CADEB');
  expect(order('change', 'asc')).toBe('EADCB');
  expect(order('marketCap', 'asc')).toBe('DCBAE');
});

it('starts another field descending and flips the active one', () => {
  const change = nextStockSort(DEFAULT_STOCK_SORT, 'change');
  expect(change).toEqual({ field: 'change', direction: 'desc' });
  expect(nextStockSort(change, 'change').direction).toBe('asc');
  expect(nextStockSort(DEFAULT_STOCK_SORT, 'marketCap').direction).toBe('asc');
});

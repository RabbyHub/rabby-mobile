import type {
  Quote,
  StockListData,
  StockDirectory,
  StockListItem,
} from './types';

// Every category keeps the order of `items`, the server's unless re-sorted.
export function stockTabs(
  data: StockListData | StockDirectory,
  allLabel: string,
  items: StockListItem[] = data.items,
) {
  return [
    { key: 'all', name: allLabel, count: items.length, rows: items },
    ...data.tags.map(tag => ({
      ...tag,
      rows: items.filter(item => item.tags.includes(tag.key)),
    })),
  ];
}

// The quote a list row presents. Offline there is none; until a packet as new
// as the list arrives, a fresh list's own values stand in for it.
export function presentedStockQuote<Q extends Quote>(
  item: StockListItem,
  current: Q | null | undefined,
  online: boolean,
  listFresh: boolean,
) {
  if (!online) return undefined;
  if (current !== undefined || !listFresh) return current;
  return 'sparkline' in item ? item : undefined;
}

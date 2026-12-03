import type { StockListData, StockDirectory } from './types';

export function stockTabs(
  data: StockListData | StockDirectory,
  allLabel: string,
) {
  return [
    { key: 'all', name: allLabel, count: data.items.length, rows: data.items },
    ...data.tags.map(tag => ({
      ...tag,
      rows: data.items.filter(item => item.tags.includes(tag.key)),
    })),
  ];
}

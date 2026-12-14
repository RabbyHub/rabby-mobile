import { stockApi } from '@/core/apis/stocks';
import { openApiStore } from '@/core/storage/openapiStore';
import { createStockSnapshotCache } from './stockSnapshotCache';
import type { Kline, Range } from './types';

export const STOCK_RANGES: readonly Range[] = ['1d', '1w', '1m', '6m', '1y'];
export const stockKlineKey = (symbol: string, range: Range, session: string) =>
  `${symbol}:${range}:${session}`;

export function createStockKlineResource(
  read: (symbol: string, range: Range) => Promise<Kline>,
  now = () => performance.now(),
) {
  const cache = createStockSnapshotCache<Kline>(15, now);
  return {
    getSnapshot: cache.getSnapshot,
    subscribe: cache.subscribe,
    load(symbol: string, range: Range, session: string, force = false) {
      return cache.load(
        stockKlineKey(symbol, range, session),
        range === '1d' ? 120000 : 300000,
        async () => {
          const data = await read(symbol, range);
          if (data.symbol !== symbol || data.range !== range) {
            throw new Error('Unexpected stock chart');
          }
          return data;
        },
        force,
      );
    },
  };
}
export type StockKlineResource = ReturnType<typeof createStockKlineResource>;
let current: { host: string; resource: StockKlineResource } | undefined;
export function getStockKlineResource() {
  const host = openApiStore.host;
  if (!current || current.host !== host) {
    current = { host, resource: createStockKlineResource(stockApi.kline) };
  }
  return current.resource;
}

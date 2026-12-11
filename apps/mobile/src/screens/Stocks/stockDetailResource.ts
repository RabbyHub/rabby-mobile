import { stockApi } from '@/core/apis/stocks';
import { openApiStore } from '@/core/storage/openapiStore';
import { createStockSnapshotCache } from './stockSnapshotCache';
import type { Detail } from './types';

export const stockDetailKey = (symbol: string, session: string, lang: string) =>
  `${symbol}:${session}:${lang}`;

function createDetailResource() {
  const cache = createStockSnapshotCache<Detail>(15);
  return {
    getSnapshot: cache.getSnapshot,
    subscribe: cache.subscribe,
    load(symbol: string, session: string, lang: string, force = false) {
      return cache.load(
        stockDetailKey(symbol, session, lang),
        300000,
        async () => {
          const data = await stockApi.detail(symbol, lang);
          if (data.symbol !== symbol) {
            throw new Error('Unexpected stock detail');
          }
          return data;
        },
        force,
      );
    },
  };
}

let current:
  | { host: string; resource: ReturnType<typeof createDetailResource> }
  | undefined;
export function getStockDetailResource() {
  const host = openApiStore.host;
  if (!current || current.host !== host) {
    current = { host, resource: createDetailResource() };
  }
  return current.resource;
}

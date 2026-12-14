import { appStorage } from '@/core/storage/mmkv';
import type { StockDirectory, StockListData } from './types';

export function directoryFromList(
  list: StockListData,
  previous?: StockDirectory,
) {
  const oldCaps = new Map(previous?.items.map(item => [item.symbol, item]));
  return {
    server_time: list.server_time,
    tags: list.tags,
    items: list.items.map(
      ({
        symbol,
        name,
        display_name,
        class_name,
        logo_url,
        siblings,
        tags,
        perps,
        market_cap,
      }) => {
        const prior = oldCaps.get(symbol);
        return {
          symbol,
          name,
          display_name,
          class_name,
          logo_url,
          siblings,
          tags,
          perps,
          market_cap: market_cap ?? prior?.market_cap ?? null,
          capTime: market_cap != null ? list.server_time : prior?.capTime ?? 0,
        };
      },
    ),
  };
}

export function stockDirectoryStorage(host: string, lang: string) {
  const key = 'stocks:directory:v1:' + JSON.stringify([host, lang]);
  return {
    read(): StockDirectory | undefined {
      try {
        const data: StockDirectory | null = appStorage.getItem(key);
        if (
          data &&
          Number.isFinite(data.server_time) &&
          Array.isArray(data.tags) &&
          data.tags.every(
            tag =>
              tag &&
              typeof tag.key === 'string' &&
              typeof tag.name === 'string',
          ) &&
          Array.isArray(data.items) &&
          data.items.every(
            item =>
              item &&
              typeof item.symbol === 'string' &&
              typeof item.name === 'string' &&
              Array.isArray(item.tags) &&
              Array.isArray(item.siblings) &&
              Number.isFinite(item.capTime),
          )
        ) {
          return data;
        }
      } catch {
        /* A missing cache must not prevent fetching a fresh list. */
      }
    },
    write(directory: StockDirectory) {
      try {
        appStorage.setItem(key, directory);
      } catch {
        /* The live list is still usable. */
      }
    },
  };
}

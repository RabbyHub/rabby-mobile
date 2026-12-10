import { appStorage } from '@/core/storage/mmkv';
import type { Market, Sessions, Session, StockListData } from './types';

// Public market data that stays valid across a cold start. Each entry carries
// a server-provided deadline and is ignored once that deadline has passed.
const SESSIONS: readonly Session[] = [
  'pre',
  'regular',
  'post',
  'overnight',
  'closed',
];
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isSession = (value: unknown): value is Session =>
  SESSIONS.includes(value as Session);

function slot<T>(key: string, usable: (value: T) => boolean) {
  return {
    read(): T | undefined {
      try {
        const value: T | null = appStorage.getItem(key);
        if (value != null && usable(value)) return value;
      } catch {
        /* A missing cache must not prevent a fresh request. */
      }
    },
    write(value: T) {
      try {
        appStorage.setItem(key, value);
      } catch {
        /* The live response is still usable. */
      }
    },
  };
}

export function stockMarketStorage(host: string) {
  return slot<Market>(
    'stocks:market:v1:' + JSON.stringify([host]),
    market =>
      isSession(market.session) &&
      finite(market.server_time) &&
      finite(market.session_start_at) &&
      finite(market.session_end_at) &&
      Array.isArray(market.notices) &&
      Date.now() < market.session_end_at * 1000,
  );
}

export function stockSessionsStorage(host: string) {
  return slot<Sessions>(
    'stocks:sessions:v1:' + JSON.stringify([host]),
    calendar =>
      finite(calendar.server_time) &&
      finite(calendar.range_start_at) &&
      finite(calendar.range_end_at) &&
      !!calendar.current &&
      isSession(calendar.current.session) &&
      Array.isArray(calendar.notices) &&
      Array.isArray(calendar.segments) &&
      Array.isArray(calendar.special_days) &&
      Date.now() < calendar.range_end_at * 1000,
  );
}

export type FrozenStockList = { until: number; list: StockListData };

export function stockListSnapshotStorage(host: string, lang: string) {
  return slot<FrozenStockList>(
    'stocks:list:v1:' + JSON.stringify([host, lang]),
    ({ until, list }) =>
      finite(until) &&
      Date.now() < until &&
      !!list &&
      finite(list.server_time) &&
      isSession(list.session) &&
      Array.isArray(list.tags) &&
      Array.isArray(list.items) &&
      list.items.every(
        item =>
          item &&
          typeof item.symbol === 'string' &&
          typeof item.name === 'string' &&
          Array.isArray(item.tags) &&
          Array.isArray(item.siblings) &&
          !!item.sparkline &&
          Array.isArray(item.sparkline.points),
      ),
  );
}

// Outside regular trading the regular close price, change, cap and the closed
// day sparkline stay fixed until the current session ends. Only extended
// trading values move, and those are never taken from this snapshot.
export function frozenStockListUntil(list: StockListData, market?: Market) {
  if (
    !market ||
    market.session === 'regular' ||
    list.session !== market.session ||
    list.server_time < market.session_start_at ||
    list.server_time >= market.session_end_at ||
    list.items.some(item => item.sparkline?.is_live)
  )
    return undefined;
  return market.session_end_at * 1000;
}

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  getStockKlineResource,
  stockKlineKey,
  STOCK_RANGES,
  type StockKlineResource,
} from './stockKlineResource';
import type { Kline, Range } from './types';

const idleSubscribe = () => () => undefined;
// New selections share these two background slots with any unfinished warmup.
// Foreground requests still start immediately and join a matching flight.
const warmWorkers = [Promise.resolve(), Promise.resolve()];
export function useStockKline(
  symbol: string,
  range: Range,
  session: string,
  active: boolean,
  resource: StockKlineResource = getStockKlineResource(),
  sibling?: { symbol: string; loadDetail: () => Promise<void> },
) {
  const key = stockKlineKey(symbol, range, session);
  const subscribe = useCallback(
    (listener: () => void) => resource.subscribe(key, listener),
    [key, resource],
  );
  const snapshot = useSyncExternalStore(
    active ? subscribe : idleSubscribe,
    useCallback(() => resource.getSnapshot(key), [key, resource]),
  );
  const previous = useRef<
    | {
        symbol: string;
        session: string;
        resource: StockKlineResource;
        data: Kline;
      }
    | undefined
  >(undefined);
  useEffect(() => {
    if (snapshot.data) {
      previous.current = { symbol, session, resource, data: snapshot.data };
    }
  }, [snapshot.data, symbol, session, resource]);
  const data =
    snapshot.data ??
    (previous.current?.symbol === symbol &&
    previous.current.session === session &&
    previous.current.resource === resource
      ? previous.current.data
      : undefined);
  const retry = useCallback(() => {
    void resource.load(symbol, range, session, true);
  }, [resource, symbol, range, session]);
  useEffect(() => {
    if (!active) {
      return;
    }
    let canceled = false;
    const warm = async () => {
      await resource.load(symbol, range, session);
      if (
        canceled ||
        resource.getSnapshot(stockKlineKey(symbol, range, session)).error
      ) {
        return;
      }
      const chart = (code: string, period: Range) => async () => {
        await resource.load(code, period, session);
        if (resource.getSnapshot(stockKlineKey(code, period, session)).error) {
          canceled = true;
        }
      };
      const remaining = STOCK_RANGES.filter(value => value !== range).map(
        value => chart(symbol, value),
      );
      if (sibling) {
        remaining.unshift(sibling.loadDetail, chart(sibling.symbol, range));
      }
      const worker = async () => {
        while (!canceled && remaining.length) {
          await remaining.shift()!();
        }
      };
      warmWorkers.forEach((flight, index) => {
        warmWorkers[index] = flight.then(worker, worker);
      });
    };
    void warm();
    return () => {
      canceled = true;
    };
  }, [active, resource, symbol, session, range, sibling]);
  useEffect(() => {
    if (!active) {
      return;
    }
    const retryDelay = snapshot.error
      ? Math.max(1, snapshot.retryAt - performance.now())
      : 0;
    const refreshDelay =
      snapshot.data?.is_live && range === '1d'
        ? Math.max(1, 120000 - (performance.now() - snapshot.received))
        : 0;
    const delay = retryDelay || refreshDelay;
    if (!delay) {
      return;
    }
    const timer = setTimeout(retry, delay);
    return () => clearTimeout(timer);
  }, [active, range, retry, snapshot]);
  return {
    data,
    error: snapshot.error,
    retry,
    pending: !snapshot.data,
    received: snapshot.received,
  };
}

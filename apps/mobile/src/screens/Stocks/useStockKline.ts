import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  getStockKlineResource,
  stockKlineKey,
  STOCK_RANGES,
  type StockKlineResource,
} from './stockKlineResource';
import type { Kline, Range } from './types';

const idleSubscribe = () => () => undefined;
export function useStockKline(
  symbol: string,
  range: Range,
  session: string,
  active: boolean,
  resource: StockKlineResource = getStockKlineResource(),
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
    if (snapshot.data)
      previous.current = { symbol, session, resource, data: snapshot.data };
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
    if (active) void resource.load(symbol, range, session);
  }, [resource, symbol, range, session, active]);
  // Start with the selected request, then warm only this symbol, two at a time.
  // Switching range joins the same resource; it does not restart the warmup.
  const initialRange = useRef(range);
  initialRange.current = range;
  useEffect(() => {
    if (!active) return;
    let canceled = false;
    const firstRange = initialRange.current;
    const warm = async () => {
      await resource.load(symbol, firstRange, session);
      if (
        resource.getSnapshot(stockKlineKey(symbol, firstRange, session)).error
      )
        return;
      const remaining = STOCK_RANGES.filter(value => value !== firstRange);
      const worker = async () => {
        while (!canceled && remaining.length) {
          const next = remaining.shift()!;
          await resource.load(symbol, next, session);
          if (resource.getSnapshot(stockKlineKey(symbol, next, session)).error)
            canceled = true;
        }
      };
      if (!canceled) await Promise.all([worker(), worker()]);
    };
    void warm();
    return () => {
      canceled = true;
    };
  }, [active, resource, symbol, session]);
  useEffect(() => {
    if (!active) return;
    const retryDelay = snapshot.error
      ? Math.max(1, snapshot.retryAt - performance.now())
      : 0;
    const refreshDelay =
      snapshot.data?.is_live && range === '1d'
        ? Math.max(1, 120000 - (performance.now() - snapshot.received))
        : 0;
    const delay = retryDelay || refreshDelay;
    if (!delay) return;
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

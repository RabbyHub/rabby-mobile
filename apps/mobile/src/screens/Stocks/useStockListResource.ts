import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  getStockListResource,
  STOCK_LIST_MAX_AGE,
  type StockListResource,
} from './stockListResource';

const idleSubscribe = () => () => undefined;
export function useStockListResource(
  active: boolean,
  resource: StockListResource = getStockListResource(),
) {
  const activeRef = useRef(active);
  activeRef.current = active;
  const enteredAt = useRef(performance.now());
  const snapshot = useSyncExternalStore(
    active ? resource.subscribe : idleSubscribe,
    resource.getSnapshot,
  );
  const retry = useCallback(() => {
    resource.invalidate();
    if (active)
      void resource.load(true).then(() => {
        if (activeRef.current) void resource.load();
      });
  }, [active, resource]);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      await resource.load();
      if (!mounted) return;
      const state = resource.getSnapshot();
      const next = state.error
        ? state.retryAt
        : state.received + STOCK_LIST_MAX_AGE;
      timer = setTimeout(refresh, Math.max(1000, next - performance.now()));
    };
    void refresh();
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [active, resource, snapshot.received, snapshot.retryAt]);
  return {
    ...snapshot,
    data:
      snapshot.received >= enteredAt.current - STOCK_LIST_MAX_AGE
        ? snapshot.data
        : undefined,
    retry,
  };
}

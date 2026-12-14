import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { InteractionManager } from 'react-native';
import { getTimeZone } from 'react-native-localize';
import {
  getStockSessionsResource,
  STOCK_SESSIONS_MAX_AGE,
  type StockSessionsResource,
} from './stockSessionsResource';

const idleSubscribe = () => () => undefined;
const refreshContext = (sessionStart?: number) =>
  [getTimeZone(), new Date().toDateString(), sessionStart].join(':');

export function useStockSessionsResource(
  active: boolean,
  sessionStart?: number,
  resource: StockSessionsResource = getStockSessionsResource(),
) {
  const context = refreshContext(sessionStart);
  const snapshot = useSyncExternalStore(
    active ? resource.subscribe : idleSubscribe,
    resource.getSnapshot,
  );
  useEffect(() => {
    if (!active) {
      return;
    }
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      await resource.load(context);
      if (disposed) {
        return;
      }
      const state = resource.getSnapshot();
      const next = state.error
        ? state.retryAt
        : state.context !== context
        ? 0
        : state.checkedAt + STOCK_SESSIONS_MAX_AGE;
      timer = setTimeout(refresh, Math.max(1000, next - performance.now()));
    };
    void refresh();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [active, context, resource]);
  const retry = useCallback(() => {
    if (active) {
      void resource.load(context, true);
    }
  }, [active, context, resource]);
  return { ...snapshot, retry };
}

// Stocks owns this one-shot warmup after its initial list/market have loaded.
// No subscription, background polling, or work on the wallet Home path.
export function useStockSessionsPrefetch(
  enabled: boolean,
  sessionStart?: number,
  resource: StockSessionsResource = getStockSessionsResource(),
) {
  const context = refreshContext(sessionStart);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let disposed = false;
    let idle: ReturnType<typeof requestIdleCallback> | undefined;
    const prefetch = () => {
      if (!disposed) {
        void resource.load(context);
      }
    };
    const task = InteractionManager.runAfterInteractions(() => {
      if (disposed) {
        return;
      }
      if (typeof requestIdleCallback === 'function') {
        idle = requestIdleCallback(prefetch);
      } else {
        prefetch();
      }
    });
    return () => {
      disposed = true;
      task.cancel();
      if (idle !== undefined) {
        cancelIdleCallback(idle);
      }
    };
  }, [enabled, context, resource]);
}

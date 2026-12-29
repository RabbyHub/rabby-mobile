import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppState } from 'react-native';
import { createStore } from 'zustand/vanilla';
import type { Quote, Quotes, Session, Stamped } from './types';

export function useActiveStockScreen(focused: boolean) {
  const [foreground, setForeground] = useState(
    AppState.currentState === 'active',
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', state =>
      setForeground(state === 'active'),
    );
    setForeground(AppState.currentState === 'active');
    return () => sub.remove();
  }, []);
  return focused && foreground;
}

// Each mounted resource owns its cache. Keys include the symbol and range so
// an older response cannot temporarily appear under a newly selected label.
export function useStockResource<T extends Stamped>(
  key: string,
  enabled: boolean,
  read: () => Promise<T>,
  interval: number | ((v: T) => number) = 0,
  restore?: () => T | undefined,
) {
  // A restored value seeds the cache without counting as a response, so it
  // never satisfies a post-reconnect check and is replaced by the first fetch.
  const [cache] = useState(() => {
    const restored = restore?.();
    return new Map<string, { data: T; received: number }>(
      restored ? [[key, { data: restored, received: -Infinity }]] : [],
    );
  });
  const pending = useRef(new Map<string, Promise<T>>()).current;
  const retryAt = useRef(new Map<string, number>()).current;
  const options = useRef({ read, interval });
  options.current = { read, interval };
  const [revision, setRevision] = useState(0);
  const [, redraw] = useState(0);
  const [failure, setFailure] = useState<string>();
  const retry = useCallback(() => setRevision(v => v + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let backoff = 5000;
    const run = async () => {
      let wait = 0;
      try {
        let request = pending.get(key);
        if (!request) {
          request = options.current.read();
          pending.set(key, request);
          const clear = () => pending.delete(key);
          request.then(clear, clear);
        }
        const data = await request;
        if (!active) return;
        retryAt.delete(key);
        const previous = cache.get(key);
        if (!previous || data.server_time >= previous.data.server_time) {
          cache.set(key, { data, received: performance.now() });
          redraw(v => v + 1);
        }
        setFailure(undefined);
        backoff = 5000;
        const delay = options.current.interval;
        wait = typeof delay === 'function' ? delay(data) : delay;
      } catch (err) {
        if (!active) return;
        setFailure(key);
        const response = (
          err as { response?: { headers?: Record<string, string> } } | null
        )?.response;
        const header = response?.headers?.['retry-after'];
        const retryAfter =
          header && !Number.isFinite(Number(header))
            ? Date.parse(header) - Date.now()
            : Number(header) * 1000;
        wait = Math.max(backoff, retryAfter || 0);
        // The running poll owns network backoff; a reconnect can retry immediately.
        // Explicit server throttling survives reconnects and manual retries.
        if (retryAfter > 0) retryAt.set(key, performance.now() + retryAfter);
        else retryAt.delete(key);
        backoff = Math.min(backoff * 2, 120000);
      }
      if (active && wait > 0) timer = setTimeout(run, wait);
    };
    const cooldown = (retryAt.get(key) ?? 0) - performance.now();
    if (cooldown > 0) timer = setTimeout(run, cooldown);
    else void run();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, enabled, revision, cache, pending, retryAt]);
  const entry = cache.get(key);
  return {
    data: entry?.data,
    received: entry?.received,
    error: failure === key,
    retry,
  };
}

type SessionQuote = Quote & { session: Session };
type QuoteBook = { time: number; rows: Record<string, SessionQuote> };
export const createQuoteBook = () =>
  createStore<QuoteBook>(() => ({ time: 0, rows: {} }));
export type QuoteStore = ReturnType<typeof createQuoteBook>;
function sameQuote(a: Quote | undefined, b: Quote) {
  return (
    a &&
    a.price === b.price &&
    a.change === b.change &&
    a.change_pct === b.change_pct &&
    a.market_cap === b.market_cap &&
    a.updated_at === b.updated_at &&
    a.ext?.price === b.ext?.price &&
    a.ext?.change === b.ext?.change &&
    a.ext?.change_pct === b.ext?.change_pct &&
    a.ext?.session === b.ext?.session &&
    a.ext?.updated_at === b.ext?.updated_at
  );
}
export function publishQuotes(book: QuoteStore, result: Quotes) {
  const prev = book.getState();
  if (result.server_time < prev.time) return;
  const rows: QuoteBook['rows'] = {};
  for (const [symbol, quote] of Object.entries(result.quotes)) {
    const previous = prev.rows[symbol];
    rows[symbol] =
      previous?.session === result.session && sameQuote(previous, quote)
        ? previous
        : { ...quote, session: result.session };
  }
  book.setState({ time: result.server_time, rows });
}
// undefined: no packet as new as the snapshot has arrived yet.
// null: a newer authoritative packet omitted this symbol.
export function readStockQuote(
  state: QuoteBook,
  symbol: string,
  snapshotTime: number,
) {
  return state.time > 0 && state.time >= snapshotTime
    ? state.rows[symbol] ?? null
    : undefined;
}
const idleSubscription = () => () => undefined;
export function useStockQuote(
  book: QuoteStore,
  symbol: string,
  snapshotTime: number,
  active = true,
) {
  const snapshot = () => readStockQuote(book.getState(), symbol, snapshotTime);
  return useSyncExternalStore(
    active ? book.subscribe : idleSubscription,
    snapshot,
  );
}

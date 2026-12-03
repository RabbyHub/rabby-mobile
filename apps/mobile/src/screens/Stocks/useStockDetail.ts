import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { getStockDetailResource, stockDetailKey } from './stockDetailResource';
import { detailPoints } from './chartData';
import { useStockKline } from './useStockKline';
import { useStockQuote, type QuoteStore } from './useStockMarketData';
import type { Company, Range, Session } from './types';

export type StockSelection = { company: Company; symbol: string; range: Range };
const idleSubscribe = () => () => undefined;
export function useStockDetail(
  { company, symbol, range }: StockSelection,
  book: QuoteStore,
  active: boolean,
  session: Session,
  sessionKey: string = session,
  lang = 'en-US',
) {
  const resource = getStockDetailResource();
  const key = stockDetailKey(symbol, sessionKey, lang);
  const subscribe = useCallback(
    (listener: () => void) => resource.subscribe(key, listener),
    [key, resource],
  );
  const snapshot = useSyncExternalStore(
    active ? subscribe : idleSubscribe,
    useCallback(() => resource.getSnapshot(key), [key, resource]),
  );
  const retry = useCallback(() => {
    void resource.load(symbol, sessionKey, lang, true);
  }, [resource, symbol, sessionKey, lang]);
  useEffect(() => {
    if (!active) return;
    if (snapshot.error) {
      const timer = setTimeout(
        retry,
        Math.max(1, snapshot.retryAt - performance.now()),
      );
      return () => clearTimeout(timer);
    }
    void resource.load(symbol, sessionKey, lang);
  }, [
    active,
    resource,
    symbol,
    sessionKey,
    lang,
    snapshot.error,
    snapshot.retryAt,
    retry,
  ]);
  const detail = { ...snapshot, retry };
  const otherSymbol =
    symbol !== company.symbol ? company.symbol : company.siblings[0]?.symbol;
  const sibling = useMemo(
    () =>
      otherSymbol
        ? {
            symbol: otherSymbol,
            loadDetail: () => resource.load(otherSymbol, sessionKey, lang),
          }
        : undefined,
    [otherSymbol, resource, sessionKey, lang],
  );
  const line = useStockKline(
    symbol,
    range,
    sessionKey,
    active,
    undefined,
    sibling,
  );
  const { data: candle, retry: refreshLine } = line;
  const live = session === 'regular' && !!candle?.is_live;
  const quote = useStockQuote(
    book,
    symbol,
    candle?.server_time ?? 0,
    active && live,
  );
  const regularQuote = live && quote?.session === 'regular' ? quote : undefined;
  const price = regularQuote?.price ?? null;
  const updatedAt = regularQuote?.updated_at ?? null;
  const lastBucket = useRef<string | null>(null);
  useEffect(() => {
    if (
      !active ||
      candle?.range !== range ||
      updatedAt == null ||
      !candle.points.length
    )
      return;
    const bucket = candle.points[candle.points.length - 1][0];
    const bucketKey = [
      symbol,
      range,
      bucket,
      Math.floor(updatedAt / candle.interval),
    ].join('/');
    if (
      updatedAt >= bucket + candle.interval &&
      lastBucket.current !== bucketKey
    ) {
      lastBucket.current = bucketKey;
      refreshLine();
    }
  }, [active, candle, refreshLine, symbol, range, updatedAt]);
  const points = useMemo(
    () =>
      candle ? detailPoints(candle, { price, updated_at: updatedAt }) : [],
    [candle, price, updatedAt],
  );
  const codes = [company, ...company.siblings];
  // All classes share a localized description. Reuse it while the selected
  // class loads its own quote, chart and contract.
  const companyDetail =
    detail.data ??
    (otherSymbol
      ? resource.getSnapshot(stockDetailKey(otherSymbol, sessionKey, lang)).data
      : undefined);
  const description = companyDetail?.description?.trim();
  const detailLogo = detail.data?.logo_url;
  const listLogo = company.logo_url;
  const companyLogoUrls = useMemo(
    () =>
      [detailLogo, listLogo].filter(
        (url): url is string => typeof url === 'string',
      ),
    [detailLogo, listLogo],
  );
  const selectedClass = codes.find(code => code.symbol === symbol);
  const name =
    detail.data?.display_name ||
    selectedClass?.display_name ||
    detail.data?.name ||
    company.name;
  // A sibling can link to the company's primary contract once its own detail
  // confirms it has none. Its stock quote and chart still use the selected symbol.
  const pair =
    symbol === company.symbol
      ? detail.data
        ? detail.data.perps
        : company.perps
      : detail.data && (detail.data.perps ?? company.perps);
  return {
    detail,
    description,
    line,
    points,
    regularQuote,
    hasQuotePacket: quote !== undefined,
    codes,
    name,
    pair,
    companyLogoUrls,
  };
}

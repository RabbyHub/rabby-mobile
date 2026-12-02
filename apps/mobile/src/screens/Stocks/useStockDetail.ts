import { useEffect, useMemo, useRef } from 'react';
import { stockApi } from '@/core/apis/stocks';
import { detailPoints } from './chartData';
import { useStockKline } from './useStockKline';
import {
  useStockQuote,
  useStockResource,
  type QuoteStore,
} from './useStockMarketData';
import type { Stock, Range, Session } from './types';

export type StockSelection = { company: Stock; symbol: string; range: Range };
export function useStockDetail(
  { company, symbol, range }: StockSelection,
  book: QuoteStore,
  active: boolean,
  session: Session,
  sessionKey: string = session,
  lang = 'en-US',
) {
  const detail = useStockResource(
    `detail:${symbol}:${session}:${lang}`,
    active,
    () => stockApi.detail(symbol, lang),
  );
  const line = useStockKline(symbol, range, sessionKey, active);
  const quote = useStockQuote(
    book,
    symbol,
    line.data?.server_time ?? 0,
    active,
  );
  const regularQuote =
    session === 'regular' && quote?.session === 'regular' ? quote : undefined;
  const { data: candle, retry: refreshLine } = line;
  const lastBucket = useRef<string | null>(null);
  useEffect(() => {
    if (
      !active ||
      candle?.range !== range ||
      !candle?.is_live ||
      !regularQuote?.updated_at ||
      !candle.points.length
    )
      return;
    const bucket = candle.points[candle.points.length - 1][0];
    const bucketKey = [
      symbol,
      range,
      bucket,
      Math.floor(regularQuote.updated_at / candle.interval),
    ].join('/');
    if (
      regularQuote.updated_at >= bucket + candle.interval &&
      lastBucket.current !== bucketKey
    ) {
      lastBucket.current = bucketKey;
      refreshLine();
    }
  }, [active, candle, refreshLine, symbol, range, regularQuote?.updated_at]);
  const points = useMemo(
    () => (candle ? detailPoints(candle, regularQuote) : []),
    [candle, regularQuote],
  );
  const codes = [company, ...company.siblings];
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
  return { detail, line, points, codes, name, pair };
}

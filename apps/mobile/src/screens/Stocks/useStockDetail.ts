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
  const { data: candle, retry: refreshLine } = line;
  const lastBucket = useRef<string | null>(null);
  useEffect(() => {
    if (
      !active ||
      session !== 'regular' ||
      candle?.range !== range ||
      !candle?.is_live ||
      !quote?.updated_at ||
      !candle.points.length
    )
      return;
    const bucket = candle.points[candle.points.length - 1][0];
    const bucketKey = [
      symbol,
      range,
      bucket,
      Math.floor(quote.updated_at / candle.interval),
    ].join('/');
    if (
      quote.updated_at >= bucket + candle.interval &&
      lastBucket.current !== bucketKey
    ) {
      lastBucket.current = bucketKey;
      refreshLine();
    }
  }, [active, candle, refreshLine, symbol, range, session, quote?.updated_at]);
  const points = useMemo(
    () =>
      line.data
        ? detailPoints(line.data, session === 'regular' ? quote : undefined)
        : [],
    [line.data, quote, session],
  );
  const codes = [
    { symbol: company.symbol, class_name: company.class_name },
    ...company.siblings,
  ];
  const name = detail.data?.name ?? company.name;
  const pair = detail.data
    ? detail.data.perps
    : symbol === company.symbol
    ? company.perps
    : undefined;
  return { detail, line, points, codes, name, pair };
}

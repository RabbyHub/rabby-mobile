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
) {
  const detail = useStockResource(
    'detail:' + symbol + ':' + session,
    active,
    () => stockApi.detail(symbol),
  );
  const line = useStockKline(symbol, range, sessionKey, active);
  const live = session === 'regular' && !!line.data?.is_live;
  const quote = useStockQuote(
    book,
    symbol,
    line.data?.server_time ?? 0,
    active && live,
  );
  // Extended-hours quotes belong to the list; these charts only show regular
  // trading. Keep their input stable even if an unrelated parent renders.
  const price = live ? quote?.price ?? null : null;
  const updatedAt = live ? quote?.updated_at ?? null : null;
  const { data: candle, retry: refreshLine } = line;
  const lastBucket = useRef<string | null>(null);
  useEffect(() => {
    if (
      !active ||
      session !== 'regular' ||
      candle?.range !== range ||
      !candle?.is_live ||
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
  }, [active, candle, refreshLine, symbol, range, session, updatedAt]);
  const points = useMemo(
    () =>
      line.data
        ? detailPoints(line.data, { price, updated_at: updatedAt })
        : [],
    [line.data, price, updatedAt],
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
    : null;
  return { detail, line, points, codes, name, pair };
}

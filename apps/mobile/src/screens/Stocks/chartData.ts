import type { Kline, Quote, Stock } from './types';
export type PricePoint = {
  time: number;
  tradeTime?: number;
  price: number;
  displayPrice: string;
  x: number;
};
const tradingDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function seriesPoints(
  raw: [number, string][],
  interval: number,
  domain?: [number, number],
  daily = false,
): PricePoint[] {
  let offset = 0;
  let lastDay = '';
  let previousTime = 0;
  const points: PricePoint[] = [];
  for (const [time, value] of raw) {
    const price = Number(value);
    if (!value || !Number.isFinite(price)) {
      continue;
    }
    if (domain) {
      offset = time - domain[0];
    } else {
      const day = daily ? '' : tradingDate.format(time * 1000);
      if (points.length) {
        offset += !daily && day === lastDay ? time - previousTime : interval;
      }
      lastDay = day;
    }
    points.push({ time, price, displayPrice: value, x: offset });
    previousTime = time;
  }
  const span = domain ? domain[1] - domain[0] : offset;
  for (const pt of points) {
    pt.x = span > 0 ? Math.max(0, Math.min(1, pt.x / span)) : 0;
  }
  return points;
}
export function sparkPoints(
  spark: Stock['sparkline'],
  livePrice?: string | null,
  updatedAt?: number | null,
) {
  if (spark.session_open_at == null || spark.session_close_at == null) {
    return [];
  }
  const open = spark.session_open_at;
  const raw = spark.points.map<[number, string]>((p, i) => [
    open + i * spark.interval,
    p,
  ]);
  if (
    livePrice &&
    spark.is_live &&
    raw.length &&
    updatedAt != null &&
    updatedAt >= raw[raw.length - 1][0] &&
    updatedAt <= spark.session_close_at
  ) {
    raw[raw.length - 1][1] = livePrice;
  }
  return seriesPoints(raw, spark.interval, [open, spark.session_close_at]);
}
export function detailPoints(line: Kline, quote?: Quote) {
  const raw = line.points.slice();
  const last = raw[raw.length - 1];
  let tradeTime: number | undefined;
  const domain: [number, number] | undefined =
    line.range === '1d' &&
    line.session_open_at !== null &&
    line.session_close_at !== null
      ? [line.session_open_at, line.session_close_at]
      : undefined;
  if (
    line.is_live &&
    last &&
    quote?.price &&
    Number.isFinite(Number(quote.price)) &&
    quote.updated_at != null &&
    quote.updated_at >= last[0] &&
    (line.range === '1d'
      ? domain && quote.updated_at >= domain[0] && quote.updated_at <= domain[1]
      : tradingDate.format(last[0] * 1000) ===
        tradingDate.format(quote.updated_at * 1000))
  ) {
    if (line.range === '1d' || line.range === '1w') {
      const trade: [number, string] = [quote.updated_at, quote.price];
      // A quote can enter the next bucket before the refreshed kline arrives.
      if (quote.updated_at >= last[0] + line.interval) {
        raw.push(trade);
      } else {
        raw[raw.length - 1] = trade;
      }
    } else if (
      line.range === '1m' &&
      quote.updated_at >= last[0] + line.interval
    ) {
      // Hourly bars are anchored to the regular open, including short sessions.
      const buckets = Math.floor((quote.updated_at - last[0]) / line.interval);
      raw.push([last[0] + buckets * line.interval, quote.price]);
      tradeTime = quote.updated_at;
    } else {
      raw[raw.length - 1] = [last[0], quote.price];
      tradeTime = quote.updated_at;
    }
  }
  const points = seriesPoints(
    raw,
    line.interval,
    domain,
    line.range === '1y' || line.range === '6m',
  );
  if (tradeTime !== undefined) {
    points[points.length - 1].tradeTime = tradeTime;
  }
  return points;
}
export function formatPercent(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) {
    return '—';
  }
  return (value > 0 ? '+' : '') + (value * 100).toFixed(2) + '%';
}
export function formatCap(value: number | null) {
  if (value == null) {
    return '—';
  }
  for (const [threshold, suffix] of [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ] as const) {
    if (value >= threshold) {
      return '$' + Number((value / threshold).toFixed(2)) + suffix;
    }
  }
  return '$' + value;
}

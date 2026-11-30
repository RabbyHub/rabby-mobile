import type { PricePoint } from './chartData';

export type StockPriceScale = {
  min: number;
  max: number;
  ticks: number[];
  fractionDigits: number;
};

// Four equal intervals. Reuse the domain while quotes stay inside it, so a
// five-second quote update cannot make the whole chart breathe vertically.
export function stockPriceScale(
  points: readonly PricePoint[],
  previous: StockPriceScale | null = null,
): StockPriceScale | null {
  let low = Infinity;
  let high = -Infinity;
  for (const { price } of points) {
    if (!Number.isFinite(price) || price < 0) continue;
    low = Math.min(low, price);
    high = Math.max(high, price);
  }
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  if (previous && low >= previous.min && high <= previous.max) return previous;

  const span = high - low;
  const padding =
    span > 0 ? span * 0.1 : Math.max(Math.abs(high) * 0.01, 0.0001) / 2;
  const lower = Math.max(0, Math.min(low - padding, previous?.min ?? low));
  const upper = Math.max(high + padding, previous?.max ?? high);
  const exponent = Math.floor(Math.log10((upper - lower) / 4));
  for (let power = exponent; power <= exponent + 2; power++) {
    for (const multiple of [1, 2, 2.5, 5]) {
      const step = multiple * 10 ** power;
      const start = Math.floor(lower / step);
      if ((start + 4) * step < upper) continue;
      const ticks = Array.from({ length: 5 }, (_, i) =>
        Number(((start + i) * step).toPrecision(14)),
      );
      return {
        min: ticks[0],
        max: ticks[4],
        ticks,
        fractionDigits: Math.max(2, -power + (multiple === 2.5 ? 1 : 0)),
      };
    }
  }
  return null;
}

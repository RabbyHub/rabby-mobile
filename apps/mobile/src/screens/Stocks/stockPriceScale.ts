import type { PricePoint } from './chartData';

export type StockPriceScale = {
  min: number;
  max: number;
  ticks: number[];
  fractionDigits: number;
};

export const DETAIL_PLOT_HEIGHT = 224;
export const DETAIL_PLOT_INSET = 10;
const drawableFraction = 1 - (2 * DETAIL_PLOT_INSET) / DETAIL_PLOT_HEIGHT;
const drawableHeight = DETAIL_PLOT_HEIGHT - 2 * DETAIL_PLOT_INSET;
const minCoverage = 0.75;

function decimalPlaces(value: number) {
  const [mantissa, exponent] = value.toExponential().split('e');
  return Math.min(
    20,
    Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent)),
  );
}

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
  if (!Number.isFinite(low)) return null;
  const span = high - low;
  if (
    previous &&
    low >= previous.ticks[0] &&
    high <= previous.ticks[previous.ticks.length - 1]
  ) {
    if (
      (span / (previous.max - previous.min)) * drawableFraction >=
        minCoverage ||
      (!span && previous.ticks.length === 1)
    )
      return previous;
  }
  if (!span) {
    const pad = Math.max(high * 0.005, low < 1 ? 0.0001 : 0.01);
    return {
      min: Math.max(0, low - pad),
      max: high + pad,
      ticks: [low],
      fractionDigits: decimalPlaces(low),
    };
  }

  const quantum =
    10 ** -Math.max(low < 1 ? 4 : 2, decimalPlaces(low), decimalPlaces(high));
  const target = Math.max(quantum, span / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const steps = [1, 2, 2.5, 5, 10].map(n => n * magnitude);
  const step = steps.reduce((best, n) =>
    Math.abs(n - target) < Math.abs(best - target) ? n : best,
  );
  // Keep the major grid regular. Only the first and last intervals may be shorter.
  // Exact extremes also work when there is just one quoted price increment.
  let min = low;
  let max = high;
  const clean = (n: number) => Number(n.toPrecision(15));
  for (const divisor of [1, 2, 4, 10]) {
    const edge = Math.max(quantum, step / divisor);
    const lower = clean(Math.floor(clean(low / edge)) * edge);
    const upper = clean(Math.ceil(clean(high / edge)) * edge);
    if (
      lower <= low &&
      upper >= high &&
      (span / (upper - lower)) * drawableFraction >= minCoverage
    ) {
      min = lower;
      max = upper;
      break;
    }
  }
  const ticks = [min];
  const first = Math.ceil(min / step);
  const minGap = (22 / drawableHeight) * (max - min);
  // Bound the loop by the visible span, including for large absolute prices.
  for (let i = 0; i <= Math.ceil((max - min) / step); i++) {
    const tick = clean((first + i) * step);
    if (tick - ticks[ticks.length - 1] >= minGap && max - tick >= minGap)
      ticks.push(tick);
  }
  ticks.push(max);
  return {
    min,
    max,
    ticks,
    fractionDigits: Math.max(...ticks.map(decimalPlaces)),
  };
}

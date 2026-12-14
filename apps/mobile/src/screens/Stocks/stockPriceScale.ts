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
const minCoverage = 0.75;
const subDollarFlatPadding = 0.0001;

// At most five intervals leave 40.8 points between labels, enough for a
// 20-point live badge beside two 16-point tick labels.
const intervalCounts = [4, 5, 3, 2];

function decimalPlaces(value: number) {
  const [mantissa, exponent] = value.toExponential().split('e');
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent));
}

function enclosingGrid(low: number, high: number): StockPriceScale {
  const span = high - low;
  const maxExtent = (span * drawableFraction) / minCoverage;
  // Search whole prices first. Only refine the unit when a coarser grid
  // cannot both enclose the series and keep it tall enough.
  for (
    let exponent = Math.max(0, Math.floor(Math.log10(span)));
    exponent >= -20;
    exponent--
  ) {
    const digits = Math.max(0, -exponent);
    const unit = 10 ** exponent;
    const factor = 10 ** digits;
    const price = (index: number) => (digits ? index / factor : index * unit);
    // Comparing the reconstructed price handles decimal quotes such as 0.29
    // that land a fraction below or above an integer after multiplication.
    const lo = Math.round(low / unit);
    const hi = Math.round(high / unit);
    if (!Number.isSafeInteger(hi)) {
      break;
    }
    const first = price(lo) > low ? lo - 1 : lo;
    const last = price(hi) < high ? hi + 1 : hi;
    const extent = last - first;
    if (extent * unit > maxExtent) {
      continue;
    }
    const grid = (start: number, step: number, count: number) => {
      const ticks = Array.from({ length: count + 1 }, (_, i) =>
        price(start + i * step),
      );
      return {
        min: ticks[0],
        max: ticks[count],
        ticks,
        fractionDigits: digits,
      };
    };
    // Prefer familiar 1/2/5 steps, then other whole multiples of this unit.
    for (const nice of [true, false]) {
      for (const count of intervalCounts) {
        const required = Math.max(1, Math.ceil(extent / count));
        const base = 10 ** Math.floor(Math.log10(required));
        const step = nice
          ? [1, 2, 5, 10].find(n => n * base >= required)! * base
          : required;
        const length = count * step;
        if (length * unit > maxExtent) {
          continue;
        }
        const aligned = Math.floor(first / step) * step;
        const start =
          aligned + length >= last
            ? aligned
            : Math.max(0, first - Math.floor((length - extent) / 2));
        if (!Number.isFinite(price(start + length))) {
          continue;
        }
        return grid(start, step, count);
      }
    }
    // Keep the precision if only the two enclosing ticks fit at this unit.
    if (exponent <= 0) {
      return grid(first, extent, 1);
    }
  }
  // At the limits of numeric precision the two original quotes are the only
  // guaranteed distinct endpoints.
  return {
    min: low,
    max: high,
    ticks: [low, high],
    fractionDigits: Math.max(decimalPlaces(low), decimalPlaces(high)),
  };
}

function liveIntradayScale(
  low: number,
  high: number,
  previous: StockPriceScale | null,
): StockPriceScale {
  if (!previous) {
    const span = high - low;
    const midpoint = low + span / 2;
    // Start with ±0.5% or leave 10% of the observed span on each side.
    const halfRange = Math.max(
      midpoint * 0.005,
      span * 0.6,
      high === 0 ? subDollarFlatPadding : Number.MIN_VALUE,
    );
    return enclosingGrid(
      Math.max(0, midpoint - halfRange),
      Math.min(Number.MAX_VALUE, midpoint + halfRange),
    );
  }
  if (low >= previous.min && high <= previous.max) {
    return previous;
  }

  const min = Math.min(previous.min, low);
  const max = Math.max(previous.max, high);
  const padding = (max - min) * 0.25;
  return enclosingGrid(
    low < previous.min ? Math.max(0, min - padding) : min,
    high > previous.max ? Math.min(Number.MAX_VALUE, max + padding) : max,
  );
}

export function stockPriceScale(
  points: readonly PricePoint[],
  previous: StockPriceScale | null = null,
  mode: 'compact' | 'liveIntraday' = 'compact',
): StockPriceScale | null {
  let low = Infinity;
  let high = -Infinity;
  for (const { price } of points) {
    if (!Number.isFinite(price) || price < 0) {
      continue;
    }
    low = Math.min(low, price);
    high = Math.max(high, price);
  }
  if (!Number.isFinite(low)) {
    return null;
  }
  if (mode === 'liveIntraday') {
    return liveIntradayScale(low, high, previous);
  }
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
    ) {
      return previous;
    }
  }
  if (!span) {
    const digits =
      low > 0 && low < 1 ? Math.max(4, -Math.floor(Math.log10(low))) : 2;
    const pad = Math.max(high * 0.005, low < 1 ? subDollarFlatPadding : 0.01);
    return {
      min: Math.max(0, low - pad),
      max: high + pad,
      ticks: [low],
      fractionDigits: Math.min(digits, decimalPlaces(low)),
    };
  }

  return enclosingGrid(low, high);
}

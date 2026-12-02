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
  const span = high - low;
  if (previous && low >= previous.min && high <= previous.max) {
    const ticks = previous.ticks;
    const coverage = (span / (previous.max - previous.min)) * drawableFraction;
    if (
      ticks[0] >= low &&
      ticks[ticks.length - 1] <= high &&
      (coverage >= 0.75 || (span === 0 && ticks.length === 1))
    )
      return previous;
  }

  const precision = low < 1 ? 4 : 2;
  const quantum = 10 ** -precision;
  const padding = span ? span * 0.05 : Math.max(high * 0.005, quantum);
  const min = Math.max(0, low - padding);
  const max = high + padding;
  if (!span) return { min, max, ticks: [low], fractionDigits: precision };

  // Choose readable ticks inside the prices. Rounding the domain itself can
  // leave most of the chart empty when a price crosses a step boundary.
  const target = Math.max(quantum, span / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const steps = [1, 2, 2.5, 5, 10].map(n =>
    Number((n * magnitude).toPrecision(2)),
  );
  const step = steps.reduce((best, next) =>
    Math.abs(next - target) < Math.abs(best - target) ? next : best,
  );
  const ticks: number[] = [];
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  for (let offset = 0; offset <= last - first; offset++) {
    const tick = Number(((first + offset) * step).toPrecision(14));
    if (tick >= low && tick <= high) ticks.push(tick);
  }
  if (!ticks.length) ticks.push(low, high);
  return {
    min,
    max,
    ticks,
    fractionDigits: Math.max(
      precision,
      (step.toString().split('.')[1] ?? '').length,
    ),
  };
}

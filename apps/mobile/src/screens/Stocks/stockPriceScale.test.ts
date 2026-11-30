import { stockPriceScale } from './stockPriceScale';

const points = (...prices: number[]) =>
  prices.map((price, i) => ({
    price,
    time: i,
    x: i,
    displayPrice: String(price),
  }));

it('covers prices with four equal readable intervals at small and large prices', () => {
  for (const prices of [
    [0.0011, 0.0013],
    [99.95, 100.01],
    [182, 197],
    [50000, 60000],
  ]) {
    const scale = stockPriceScale(points(...prices))!;
    expect(scale.min).toBeLessThan(Math.min(...prices));
    expect(scale.max).toBeGreaterThan(Math.max(...prices));
    expect(scale.ticks).toHaveLength(5);
    const labels = scale.ticks.map(price =>
      price.toFixed(scale.fractionDigits),
    );
    expect(new Set(labels).size).toBe(5);
    for (let i = 1; i < 5; i++) {
      expect(scale.ticks[i] - scale.ticks[i - 1]).toBeCloseTo(
        (scale.max - scale.min) / 4,
        8,
      );
    }
  }
});

it('handles flat prices, a single zero and absent prices without a negative domain', () => {
  for (const prices of [[100], [0], [0.001, 0.001]]) {
    const scale = stockPriceScale(points(...prices))!;
    expect(scale.min).toBeGreaterThanOrEqual(0);
    expect(scale.max).toBeGreaterThan(scale.min);
    expect(scale.min).toBeLessThanOrEqual(prices[0]);
    expect(scale.max).toBeGreaterThan(prices[0]);
  }
  expect(stockPriceScale([])).toBeNull();
  expect(stockPriceScale(points(NaN, Infinity))).toBeNull();
});

it('holds the scale within its bounds and expands without losing the previous range', () => {
  const first = stockPriceScale(points(100, 110))!;
  expect(stockPriceScale(points(100, 111), first)).toBe(first);
  const expanded = stockPriceScale(points(100, first.max + 1), first)!;
  expect(expanded.min).toBeLessThanOrEqual(first.min);
  expect(expanded.max).toBeGreaterThan(first.max + 1);
  // A newly selected stock/range has no prior domain.
  expect(stockPriceScale(points(1, 2))!.max).toBeLessThan(first.min);
});

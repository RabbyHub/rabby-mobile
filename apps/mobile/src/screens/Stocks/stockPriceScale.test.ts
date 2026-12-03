import { stockPriceScale } from './stockPriceScale';

const points = (...prices: number[]) =>
  prices.map((price, i) => ({
    price,
    time: i,
    x: i,
    displayPrice: String(price),
  }));

it('covers prices with visible enclosing ticks and at most 25% total vertical whitespace', () => {
  for (const prices of [
    [82.8, 86.2],
    [346.08, 359.16],
    [0.0011, 0.0013],
    [99.95, 100.01],
    [182, 197],
    [50000, 60000],
  ]) {
    const scale = stockPriceScale(points(...prices))!;
    expect(scale.min).toBeLessThanOrEqual(Math.min(...prices));
    expect(scale.max).toBeGreaterThanOrEqual(Math.max(...prices));
    const low = Math.min(...prices),
      high = Math.max(...prices);
    expect(
      ((high - low) / (scale.max - scale.min)) * (204 / 224),
    ).toBeGreaterThanOrEqual(0.75);
    expect(scale.ticks[0]).toBeLessThanOrEqual(low);
    expect(scale.ticks[scale.ticks.length - 1]).toBeGreaterThanOrEqual(high);
    const labels = scale.ticks.map(price =>
      price.toFixed(scale.fractionDigits),
    );
    expect(new Set(labels).size).toBe(scale.ticks.length);
    expect(labels.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < labels.length; i++) {
      expect(
        ((scale.ticks[i] - scale.ticks[i - 1]) * 204) / (scale.max - scale.min),
      ).toBeGreaterThanOrEqual(21.99);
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

it('keeps a suitable scale across quotes and replaces it for a new high or a tighter range', () => {
  const first = stockPriceScale(points(100, 110))!;
  expect(stockPriceScale(points(100.1, 109.9), first)).toBe(first);
  const expanded = stockPriceScale(points(100, first.max + 1), first)!;
  expect(stockPriceScale(points(101, 102), first)!.max).toBeLessThan(103);
  expect(expanded.max).toBeGreaterThanOrEqual(first.max + 1);
  // A newly selected stock/range has no prior domain.
  expect(stockPriceScale(points(1, 2))!.max).toBeLessThan(first.min);
});

it('keeps integer grid lines between the MSTR edge labels', () => {
  expect(stockPriceScale(points(82.8, 86.2))?.ticks).toEqual([
    82.5, 83, 84, 85, 86, 86.5,
  ]);
});

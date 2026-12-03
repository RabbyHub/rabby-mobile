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
    [356.1, 360.9],
    [356.9, 360.8],
    [100.001, 100.002],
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
      expect(scale.ticks[i] - scale.ticks[i - 1]).toBeCloseTo(
        scale.ticks[1] - scale.ticks[0],
        10,
      );
      expect(
        ((scale.ticks[i] - scale.ticks[i - 1]) * 204) / (scale.max - scale.min),
      ).toBeGreaterThanOrEqual(40.79);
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

it('holds live intraday ticks through tail replacements and expands only on a breakout', () => {
  const open = stockPriceScale(points(100), null, 'liveIntraday')!;
  expect([open.min, open.max]).toEqual([99.5, 100.5]);
  for (const price of [100.04, 99.98, open.min, open.max]) {
    expect(stockPriceScale(points(price), open, 'liveIntraday')).toBe(open);
  }
  const up = stockPriceScale(points(100, 100.51), open, 'liveIntraday')!;
  expect([up.min, up.max]).toEqual([99.5, 101]);
  expect(stockPriceScale(points(100, 100.03), up, 'liveIntraday')).toBe(up);

  // A backfilled low and a new live high arrive in the same frame.
  const jump = stockPriceScale(points(100, 80, 100, 120), up, 'liveIntraday')!;
  expect(jump.ticks[0]).toBeLessThanOrEqual(70);
  expect(jump.ticks[jump.ticks.length - 1]).toBeGreaterThanOrEqual(130);
});

it('pads the observed intraday range on entry and scales flat stocks at their own price level', () => {
  const midSession = stockPriceScale(
    points(100, 110, 105),
    null,
    'liveIntraday',
  )!;
  expect(midSession.min).toBeLessThanOrEqual(99);
  expect(midSession.max).toBeGreaterThanOrEqual(111);
  for (const price of [0, 0.001]) {
    const scale = stockPriceScale(points(price), null, 'liveIntraday')!;
    expect(scale.min).toBeGreaterThanOrEqual(0);
    expect(scale.ticks[0]).toBeLessThanOrEqual(price);
    expect(scale.max).toBeGreaterThan(price);
    expect(scale.max).toBeLessThanOrEqual(price ? price * 1.01 : 0.0001);
  }
});

it('prefers whole prices and adds only the decimals needed to fit the range', () => {
  expect(stockPriceScale(points(356.1, 360.9))?.ticks).toEqual([
    356, 357, 358, 359, 360, 361,
  ]);
  expect(stockPriceScale(points(82.8, 86.2))?.ticks).toEqual([
    82.5, 83.5, 84.5, 85.5, 86.5,
  ]);
  expect(stockPriceScale(points(100.001, 100.002))?.ticks).toEqual([
    100.001, 100.002,
  ]);
});

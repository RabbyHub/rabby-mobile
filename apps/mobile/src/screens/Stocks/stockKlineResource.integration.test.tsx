import { act, renderHook } from '@testing-library/react-native';
import {
  createStockKlineResource,
  stockKlineKey,
  STOCK_RANGES,
} from './stockKlineResource';
import { useStockKline } from './useStockKline';
import type { Kline, Range } from './types';

const candle = (symbol: string, range: Range, time = 100): Kline => ({
  symbol,
  range,
  server_time: time,
  interval: 120,
  trade_date: '2026-11-27',
  session_open_at: 100,
  session_close_at: 200,
  prev_close: '10',
  is_live: false,
  points: [[100, '11']],
});
afterEach(() => jest.useRealTimers());

it('warms all five periods and immediately reuses them on switching and reopening', async () => {
  const read = jest.fn(async (symbol: string, range: Range) =>
    candle(symbol, range),
  );
  const resource = createStockKlineResource(read);
  const page = renderHook(
    ({ range }: { range: Range }) =>
      useStockKline('NVDA', range, 'regular:100', true, resource),
    { initialProps: { range: '1d' as Range } },
  );
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(5);
  for (const range of STOCK_RANGES) {
    page.rerender({ range });
    expect(page.result.current.data?.range).toBe(range);
    expect(page.result.current.pending).toBe(false);
  }
  page.unmount();
  const reopened = renderHook(() =>
    useStockKline('NVDA', '1w', 'regular:100', true, resource),
  );
  expect(reopened.result.current.data?.range).toBe('1w');
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(5);
  reopened.unmount();
});

it('retains the displayed period during a cold switch and caches late results under their own identity', async () => {
  const resolvers = new Map<string, (data: Kline) => void>();
  const read = jest.fn(
    (symbol: string, range: Range) =>
      new Promise<Kline>(resolve => {
        resolvers.set(symbol + range, resolve);
      }),
  );
  const resource = createStockKlineResource(read);
  const page = renderHook(
    ({ symbol, range }: { symbol: string; range: Range }) =>
      useStockKline(symbol, range, 'regular:100', true, resource),
    { initialProps: { symbol: 'NVDA', range: '1d' as Range } },
  );
  await act(async () => {});
  await act(async () => resolvers.get('NVDA1d')!(candle('NVDA', '1d')));
  page.rerender({ symbol: 'NVDA', range: '1w' });
  expect(page.result.current.data?.range).toBe('1d');
  expect(page.result.current.pending).toBe(true);
  page.rerender({ symbol: 'GOOG', range: '1w' });
  expect(page.result.current.data).toBeUndefined();
  await act(async () => resolvers.get('NVDA1w')!(candle('NVDA', '1w')));
  expect(page.result.current.data).toBeUndefined();
  expect(
    resource.getSnapshot(stockKlineKey('NVDA', '1w', 'regular:100')).data
      ?.symbol,
  ).toBe('NVDA');
  await act(async () => resolvers.get('GOOG1w')!(candle('GOOG', '1w')));
  expect(page.result.current.data?.symbol).toBe('GOOG');
  page.unmount();
  const count = read.mock.calls.length;
  await act(async () => {
    for (const [key, resolve] of resolvers) {
      const symbol = key.startsWith('NVDA') ? 'NVDA' : 'GOOG';
      resolve(candle(symbol, key.slice(symbol.length) as Range));
    }
  });
  expect(read).toHaveBeenCalledTimes(count);
});

it('deduplicates requests, respects rate limiting, and separates session epochs', async () => {
  let now = 0;
  const read = jest
    .fn()
    .mockResolvedValueOnce(candle('NVDA', '1d'))
    .mockRejectedValueOnce({ response: { headers: { 'retry-after': '20' } } })
    .mockResolvedValue(candle('NVDA', '1d', 200));
  const resource = createStockKlineResource(read, () => now);
  const first = resource.load('NVDA', '1d', 'regular:100');
  expect(resource.load('NVDA', '1d', 'regular:100')).toBe(first);
  await first;
  await resource.load('NVDA', '1d', 'regular:100');
  expect(read).toHaveBeenCalledTimes(1);
  now = 120001;
  await resource.load('NVDA', '1d', 'regular:100');
  await resource.load('NVDA', '1d', 'regular:100', true);
  expect(read).toHaveBeenCalledTimes(2);
  expect(
    resource.getSnapshot(stockKlineKey('NVDA', '1d', 'regular:100')).data
      ?.server_time,
  ).toBe(100);
  now += 20000;
  await resource.load('NVDA', '1d', 'regular:100');
  await resource.load('NVDA', '1d', 'regular:200');
  expect(read).toHaveBeenCalledTimes(4);
});

it('bounds retained charts and does no request or polling while inactive', async () => {
  jest.useFakeTimers();
  const read = jest.fn(async (symbol: string, range: Range) =>
    candle(symbol, range),
  );
  const resource = createStockKlineResource(read);
  for (let i = 0; i < 16; i++) {
    await resource.load(String(i), '1d', 'closed');
  }
  expect(
    resource.getSnapshot(stockKlineKey('0', '1d', 'closed')).data,
  ).toBeUndefined();
  const page = renderHook(() =>
    useStockKline('NVDA', '1d', 'closed', false, resource),
  );
  await act(async () => jest.advanceTimersByTime(300000));
  expect(read).toHaveBeenCalledTimes(16);
  page.unmount();
});

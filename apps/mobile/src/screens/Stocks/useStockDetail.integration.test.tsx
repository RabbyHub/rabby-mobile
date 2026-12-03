import { act, renderHook } from '@testing-library/react-native';
import { openapi } from '@/core/request';
import { useStockDetail } from './useStockDetail';
import { createQuoteBook, publishQuotes } from './useStockMarketData';
import type { Kline, Quote, Session, Stock } from './types';

const open = Date.parse('2026-11-30T14:30:00Z') / 1000;
const company: Stock = {
  symbol: 'NVDA',
  name: 'NVIDIA',
  class_name: null,
  siblings: [],
  tags: [],
  perps: null,
  price: '150.00',
  change: '1.00',
  change_pct: 0.006711,
  market_cap: 1000000,
  ext: null,
  updated_at: open,
  sparkline: {
    trade_date: '2026-11-30',
    session_open_at: open,
    session_close_at: open + 23400,
    interval: 120,
    is_live: false,
    prev_close: '149.00',
    points: ['150.00'],
  },
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it.each<Session>(['pre', 'post', 'overnight', 'closed', 'regular'])(
  'does not publish historical chart updates for %s quotes, including parent renders',
  async session => {
    jest
      .mocked(openapi.request.get)
      .mockImplementation(async (path, config) => ({
        data: path.endsWith('/detail')
          ? { ...company, session, server_time: open }
          : {
              ...company.sparkline,
              // A session transition can precede the replacement chart. Also
              // cover a regular session whose chart is not live yet.
              is_live: session !== 'regular',
              symbol: company.symbol,
              range: config?.params.range,
              points: [[open, '150.00']],
              server_time: open,
            },
      }));
    const book = createQuoteBook();
    const render = jest.fn(() =>
      useStockDetail(
        { company, symbol: company.symbol, range: '1d' },
        book,
        true,
        session,
        'historical:' + session,
      ),
    );
    const page = renderHook(render);
    await act(async () => {});
    const points = page.result.current.points;
    const renderCount = render.mock.calls.length;
    expect(points[0].displayPrice).toBe('150.00');
    for (const sessionOfTrade of ['post', 'overnight'] as const) {
      act(() =>
        publishQuotes(book, {
          session,
          server_time: open + 10,
          quotes: {
            NVDA: {
              ...company,
              ext: {
                session: sessionOfTrade,
                price: '152.00',
                change: '2.00',
                change_pct: 0.013333,
                updated_at: open + 10,
              },
            },
          },
        }),
      );
      expect(render).toHaveBeenCalledTimes(renderCount);
      expect(page.result.current.points).toBe(points);
    }
    page.rerender({});
    expect(page.result.current.points).toBe(points);
    page.unmount();
  },
);

it('catches up on entering regular trading and resuming, and derives points only from primary price fields', async () => {
  let session: Session = 'overnight';
  jest.mocked(openapi.request.get).mockImplementation(async (path, config) => ({
    data: path.endsWith('/detail')
      ? { ...company, session, server_time: open }
      : ({
          ...company.sparkline,
          symbol: company.symbol,
          range: config?.params.range,
          is_live: session === 'regular',
          points: [[open, '150.00']],
          server_time: open,
        } satisfies Kline),
  }));
  const book = createQuoteBook();
  let latest: Quote = company;
  let time = open;
  const publish = (update: Partial<Quote>) => {
    latest = { ...latest, ...update };
    publishQuotes(book, {
      session,
      server_time: ++time,
      quotes: { NVDA: latest },
    });
  };
  const render = jest.fn(({ active }: { active: boolean }) =>
    useStockDetail(
      { company, symbol: company.symbol, range: '1d' },
      book,
      active,
      session,
      'transition:' + session,
    ),
  );
  const page = renderHook(render, { initialProps: { active: true } });
  await act(async () => {});
  act(() => publish({ price: '151.00', updated_at: open + 1 }));
  expect(page.result.current.points[0].displayPrice).toBe('150.00');

  session = 'regular';
  await act(async () => page.rerender({ active: true }));
  expect(page.result.current.points[0].displayPrice).toBe('150.00');
  act(() => publish({ price: '152.00', updated_at: open + 2 }));
  expect(page.result.current.points[0].displayPrice).toBe('152.00');
  const points = page.result.current.points;
  act(() => publish({ market_cap: 2000000, change_pct: 0.02 }));
  expect(page.result.current.points).toBe(points);

  page.rerender({ active: false });
  const renderCount = render.mock.calls.length;
  act(() => publish({ price: '153.00', updated_at: open + 3 }));
  expect(render).toHaveBeenCalledTimes(renderCount);
  expect(page.result.current.points).toBe(points);
  await act(async () => page.rerender({ active: true }));
  expect(page.result.current.points[0].displayPrice).toBe('153.00');
  page.unmount();
});

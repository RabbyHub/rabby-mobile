import {
  reusableAfterResume,
  useFreshStockResponse,
  useResumeGrace,
  useRetainedWhileInactive,
} from './useStockFreshness';
import { stockDirectoryStorage } from './stockDirectory';
import { createStockListResource } from './stockListResource';
import { stockListSnapshotStorage } from './stockPersistence';
import { useStockListResource } from './useStockListResource';
import type { StockListData } from './types';
import { act, renderHook } from '@testing-library/react-native';
import { openapi } from '@/core/request';
import { useStockDetail } from './useStockDetail';
import {
  createQuoteBook,
  publishQuotes,
  useStockQuote,
  useStockResource,
} from './useStockMarketData';
import type { Quote, Stock, Range, Session } from './types';

afterEach(() => {
  jest.useRealTimers();
});

it('keeps the selected share class chart and prefers its own contract over the primary one', async () => {
  let siblingPair: Stock['perps'] = null;
  const company: Stock = {
    symbol: 'GOOGL',
    name: 'Alphabet',
    display_name: 'Alphabet Class A',
    logo_url: 'https://example.test/alphabet.png',
    class_name: 'Class A',
    siblings: [
      {
        symbol: 'GOOG',
        class_name: 'Class C',
        display_name: 'Alphabet Class C',
      },
    ],
    tags: [],
    perps: { pair_id: 'xyz:GOOGL', pair_name: 'GOOGL', max_leverage: 20 },
    price: '274.83',
    change: null,
    change_pct: null,
    market_cap: null,
    ext: null,
    updated_at: 10,
    sparkline: {
      trade_date: null,
      session_open_at: null,
      session_close_at: null,
      is_live: false,
      interval: 120,
      prev_close: null,
      points: [],
    },
  };
  const book = createQuoteBook();
  let resolveSibling!: () => void;
  const siblingReady = new Promise<void>(resolve => {
    resolveSibling = resolve;
  });
  const http = jest
    .mocked(openapi.request.get)
    .mockImplementation(async (path, config) => {
      const { symbol, range, lang } = config?.params;
      if (path.endsWith('/detail') && symbol === 'GOOG') {
        await siblingReady;
      }
      return {
        data: path.endsWith('/detail')
          ? {
              ...company,
              symbol,
              logo_url: `https://example.test/${symbol}.png`,
              display_name:
                symbol === 'GOOG'
                  ? 'Alphabet Inc. Class C'
                  : company.display_name,
              description: lang === 'zh-CN' ? '公司简介' : 'Company profile',
              perps: symbol === 'GOOG' ? siblingPair : company.perps,
              server_time: 10,
            }
          : {
              ...company.sparkline,
              range,
              symbol,
              server_time: 10,
              points: [[10, symbol === 'GOOG' ? '272.28' : '274.83']],
            },
      };
    });
  const { result, rerender, unmount } = renderHook(
    ({ symbol, range, lang }: { symbol: string; range: Range; lang: string }) =>
      useStockDetail(
        { company, symbol, range },
        book,
        true,
        'closed',
        'closed',
        lang,
      ),
    {
      initialProps: { symbol: 'GOOGL', range: '1d' as Range, lang: 'en-US' },
    },
  );
  await act(async () => {});
  expect(result.current.pair?.pair_id).toBe('xyz:GOOGL');
  expect(result.current.companyLogoUrls).toEqual([
    'https://example.test/GOOGL.png',
    company.logo_url,
  ]);
  expect(result.current.name).toBe('Alphabet Class A');
  expect(result.current.description).toBe('Company profile');
  await act(async () =>
    rerender({ symbol: 'GOOGL', range: '1d', lang: 'zh-CN' }),
  );
  expect(result.current.description).toBe('公司简介');
  await act(async () =>
    rerender({ symbol: 'GOOG', range: '1w', lang: 'zh-CN' }),
  );
  expect(result.current.pair).toBeUndefined();
  expect(result.current.name).toBe('Alphabet Class C');
  expect(result.current.detail.data).toBeUndefined();
  expect(result.current.companyLogoUrls).toEqual([company.logo_url]);
  expect(result.current.description).toBe('公司简介');
  await act(async () => resolveSibling());
  expect(http).toHaveBeenCalledWith('/v1/stock/kline', {
    params: { symbol: 'GOOG', range: '1w' },
    timeout: 10000,
  });
  expect(result.current.codes.map(code => code.symbol)).toEqual([
    'GOOGL',
    'GOOG',
  ]);
  expect(result.current.name).toBe('Alphabet Inc. Class C');
  expect(result.current.pair).toEqual(company.perps);
  expect(result.current.companyLogoUrls).toEqual([
    'https://example.test/GOOG.png',
    company.logo_url,
  ]);
  expect(result.current.points[0].displayPrice).toBe('272.28');
  siblingPair = {
    pair_id: 'xyz:GOOG',
    pair_name: 'GOOG/USDC',
    max_leverage: 10,
  };
  await act(async () =>
    rerender({ symbol: 'GOOG', range: '1w', lang: 'de-DE' }),
  );
  expect(result.current.pair).toEqual(siblingPair);
  unmount();
  const readsBeforeReopen = http.mock.calls.filter(([path]) =>
    path.endsWith('/detail'),
  ).length;
  const reopened = renderHook(() =>
    useStockDetail(
      { company, symbol: 'GOOG', range: '1w' },
      book,
      true,
      'closed',
      'closed',
      'de-DE',
    ),
  );
  expect(reopened.result.current.pair).toEqual(siblingPair);
  await act(async () => {});
  expect(
    http.mock.calls.filter(([path]) => path.endsWith('/detail')),
  ).toHaveLength(readsBeforeReopen);
  reopened.unmount();
});

it('discards late responses after a symbol/range switch and suspends polling while inactive', async () => {
  jest.useFakeTimers();
  let resolveOld!: (r: { server_time: number; symbol: string }) => void;
  const read = jest.fn((symbol: string) =>
    symbol === 'GOOGL'
      ? new Promise<{ server_time: number; symbol: string }>(resolve => {
          resolveOld = resolve;
        })
      : Promise.resolve({ server_time: 10, symbol }),
  );
  const { result, rerender, unmount } = renderHook(
    ({ symbol, active }) =>
      useStockResource(symbol + ':1d', active, () => read(symbol), 5000),
    { initialProps: { symbol: 'GOOGL', active: true } },
  );
  await act(async () => rerender({ symbol: 'GOOG', active: true }));
  expect(result.current.data?.symbol).toBe('GOOG');
  await act(async () => resolveOld({ server_time: 99, symbol: 'GOOGL' }));
  expect(result.current.data?.symbol).toBe('GOOG');
  rerender({ symbol: 'GOOG', active: false });
  await act(async () => {
    jest.advanceTimersByTime(10000);
  });
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => rerender({ symbol: 'GOOG', active: true }));
  expect(read).toHaveBeenCalledTimes(3);
  unmount();
});

it('keeps a cached response across rate limiting and respects Retry-After on manual retry', async () => {
  jest.useFakeTimers();
  const read = jest
    .fn()
    .mockResolvedValueOnce({ server_time: 1 })
    .mockRejectedValueOnce({ response: { headers: { 'retry-after': '20' } } })
    .mockResolvedValue({ server_time: 2 });
  const { result, unmount } = renderHook(() =>
    useStockResource('quotes', true, read, 5000),
  );
  await act(async () => {});
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(result.current.error).toBe(true);
  expect(result.current.data?.server_time).toBe(1);
  act(() => result.current.retry());
  await act(async () => {
    jest.advanceTimersByTime(19999);
  });
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(result.current.data?.server_time).toBe(2);
  unmount();
});

it('subscribes by symbol and preserves row identity across unrelated quote changes and late packets', () => {
  const book = createQuoteBook();
  const quote: Quote = {
    price: '10.00',
    change: '0',
    change_pct: 0,
    market_cap: 50,
    updated_at: 10,
    ext: null,
  };
  const feed = (time: number, price: string, session: Session = 'regular') =>
    publishQuotes(book, {
      server_time: time,
      session,
      quotes: { GOOG: { ...quote }, GOOGL: { ...quote, price } },
    });
  feed(10, '15');
  const selected = jest.fn(() => useStockQuote(book, 'GOOG', 10));
  const { result, unmount } = renderHook(selected);
  const initial = result.current;
  const renders = selected.mock.calls.length;
  act(() => feed(15, '16'));
  act(() => feed(11, '17'));
  expect(selected).toHaveBeenCalledTimes(renders);
  expect(result.current).toBe(initial);
  expect(book.getState().rows.GOOGL.price).toBe('16');
  act(() => feed(16, '16', 'post'));
  expect(result.current).toEqual({ ...quote, session: 'post' });
  expect(selected).toHaveBeenCalledTimes(renders + 1);
  const post = result.current;
  act(() => feed(17, '16', 'post'));
  act(() => feed(15, '16', 'regular'));
  expect(result.current).toBe(post);
  expect(selected).toHaveBeenCalledTimes(renders + 1);
  unmount();
});

it('keeps retained inactive rows quiet and catches up when their page becomes active', () => {
  const book = createQuoteBook();
  const renders = jest.fn();
  const { result, rerender, unmount } = renderHook(
    ({ active }) => {
      renders();
      return useStockQuote(book, 'NVDA', 0, active);
    },
    { initialProps: { active: false } },
  );
  const before = renders.mock.calls.length;
  act(() => {
    for (const price of ['100.00', '101.00']) {
      publishQuotes(book, {
        server_time: 10,
        session: 'regular',
        quotes: {
          NVDA: {
            price,
            change: null,
            change_pct: null,
            market_cap: null,
            updated_at: 10,
            ext: null,
          },
        },
      });
    }
  });
  expect(renders).toHaveBeenCalledTimes(before);
  rerender({ active: true });
  expect(result.current?.price).toBe('101.00');
  expect(renders).toHaveBeenCalledTimes(before + 1);
  unmount();
});

it('joins a prefetched list, reuses it on reentry, and refreshes only while active', async () => {
  jest.useFakeTimers();
  let finish!: (data: StockListData) => void;
  const read = jest.fn(
    () =>
      new Promise<StockListData>(resolve => {
        finish = resolve;
      }),
  );
  const resource = createStockListResource(read);
  const prefetch = resource.load();
  const page = renderHook(
    ({ active }) => useStockListResource(active, resource),
    { initialProps: { active: true } },
  );
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish({ server_time: 100, session: 'closed', items: [], tags: [] });
    await prefetch;
  });
  expect(page.result.current.data?.server_time).toBe(100);
  page.unmount();
  const revisit = renderHook(
    ({ active }) => useStockListResource(active, resource),
    { initialProps: { active: true } },
  );
  expect(revisit.result.current.data?.server_time).toBe(100);
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(1);
  revisit.rerender({ active: false });
  await act(async () => {
    jest.advanceTimersByTime(125000);
  });
  expect(read).toHaveBeenCalledTimes(1);
  revisit.rerender({ active: true });
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () =>
    finish({ server_time: 200, session: 'pre', items: [], tags: [] }),
  );
  expect(revisit.result.current.data?.server_time).toBe(200);
  revisit.unmount();
});

it('respects Retry-After across prefetch and visible retries and rejects older snapshots', async () => {
  jest.useFakeTimers();
  const read = jest
    .fn()
    .mockRejectedValueOnce({ response: { headers: { 'retry-after': '30' } } })
    .mockResolvedValueOnce({
      server_time: 200,
      session: 'closed',
      items: [],
      tags: [],
    })
    .mockResolvedValueOnce({
      server_time: 100,
      session: 'closed',
      items: [],
      tags: [],
    });
  const resource = createStockListResource(read);
  await resource.load();
  await resource.load(true);
  expect(read).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(30000);
  await resource.load(true);
  await resource.load(true);
  expect(resource.getSnapshot().data?.server_time).toBe(200);
});

it('restores only directory fields and dates a carried market cap at its last valid observation', async () => {
  const storage = stockDirectoryStorage('https://test.example', 'en');
  const row = {
    name: 'Strategy',
    symbol: 'MSTR',
    siblings: [],
    tags: [],
    class_name: null,
    perps: null,
    price: '84.00',
    market_cap: 123,
    change: null,
    change_pct: null,
    ext: null,
    updated_at: null,
    sparkline: {
      points: [],
      interval: 120,
      trade_date: null,
      session_open_at: null,
      session_close_at: null,
      prev_close: null,
      is_live: false,
    },
  };
  const list: StockListData = {
    session: 'pre',
    tags: [],
    items: [row],
    server_time: 100,
  };
  const read = jest
    .fn()
    .mockResolvedValueOnce(list)
    .mockResolvedValueOnce({
      ...list,
      server_time: 200,
      items: [{ ...row, market_cap: null }],
    });
  const resource = createStockListResource(read, undefined, storage);
  await resource.load();
  await resource.load(true);
  const cold = createStockListResource(read, undefined, storage).getSnapshot();
  expect(cold.data).toBeUndefined();
  expect(cold.directory?.items[0]).toMatchObject({
    symbol: 'MSTR',
    market_cap: 123,
    capTime: 100,
  });
  expect(cold.directory?.items[0]).not.toHaveProperty('price');
  expect(cold.directory?.items[0]).not.toHaveProperty('sparkline');
  expect(
    stockDirectoryStorage('https://other.example', 'en').read(),
  ).toBeUndefined();
});

it('expires an unrefreshed quote at 15 seconds and requires a post-reconnect response', () => {
  jest.useFakeTimers();
  jest.setSystemTime(1000000);
  const { result, rerender } = renderHook(
    ({ received, since }) => useFreshStockResponse(1000, received, true, since),
    { initialProps: { received: 0, since: -Infinity } },
  );
  expect(result.current).toBe(true);
  rerender({ received: 0, since: 1 });
  expect(result.current).toBe(false);
  rerender({ received: 2, since: 1 });
  expect(result.current).toBe(true);
  act(() => jest.advanceTimersByTime(15001));
  expect(result.current).toBe(false);
});

it('bridges a resumed screen with same-session data only until the grace ends', () => {
  jest.useFakeTimers();
  jest.setSystemTime(1000000);
  const { result, rerender } = renderHook(
    ({ active }) => useResumeGrace(active),
    { initialProps: { active: true } },
  );
  expect(result.current).toBe(false);
  rerender({ active: false });
  expect(result.current).toBe(false);
  rerender({ active: true });
  expect(result.current).toBe(true);
  act(() => jest.advanceTimersByTime(12001));
  expect(result.current).toBe(false);

  const market = {
    session: 'regular' as const,
    session_start_at: 900,
    session_end_at: 2000,
    next_regular_open_at: null,
    closed_reason: null,
  };
  const now = Date.now() / 1000;
  expect(
    reusableAfterResume({ session: 'regular', server_time: now - 60 }, market),
  ).toBe(true);
  expect(
    reusableAfterResume({ session: 'regular', server_time: now - 301 }, market),
  ).toBe(false);
  expect(
    reusableAfterResume({ session: 'pre', server_time: now - 60 }, market),
  ).toBe(false);
  expect(
    reusableAfterResume(
      { session: 'closed', server_time: 950 },
      { ...market, session: 'closed' },
    ),
  ).toBe(true);
});

it('restores a non-regular list until its session ends and never persists a live one', async () => {
  const frozen = stockListSnapshotStorage('https://frozen.example', 'en');
  const now = Math.floor(Date.now() / 1000);
  const item = {
    name: 'Strategy',
    symbol: 'MSTR',
    siblings: [],
    tags: [],
    class_name: null,
    perps: null,
    price: '84.00',
    market_cap: 123,
    change: null,
    change_pct: null,
    ext: null,
    updated_at: null,
    sparkline: {
      points: [],
      interval: 120,
      trade_date: null,
      session_open_at: null,
      session_close_at: null,
      prev_close: null,
      is_live: false,
    },
  };
  const list: StockListData = {
    session: 'post',
    tags: [],
    items: [item],
    server_time: now,
  };
  const market = {
    session: 'post' as const,
    session_start_at: now - 60,
    session_end_at: now + 600,
    next_regular_open_at: null,
    closed_reason: null,
    notices: [],
    server_time: now,
  };
  const resource = createStockListResource(
    jest.fn().mockResolvedValue(list),
    undefined,
    undefined,
    frozen,
  );
  await resource.load();
  resource.retain({ ...market, session: 'regular' });
  expect(frozen.read()).toBeUndefined();
  resource.retain(market);
  const cold = createStockListResource(
    jest.fn(),
    undefined,
    undefined,
    frozen,
  ).getSnapshot();
  expect(cold.data?.items[0].price).toBe('84.00');
  expect(cold.restoredUntil).toBe((now + 600) * 1000);
  jest.useFakeTimers();
  jest.setSystemTime((now + 600) * 1000);
  expect(frozen.read()).toBeUndefined();
});

it('keeps the last active frame while the screen is blurred', () => {
  const { result, rerender } = renderHook(
    ({ value, active }) => useRetainedWhileInactive(value, active),
    { initialProps: { value: 'live', active: true } },
  );
  expect(result.current).toBe('live');
  rerender({ value: 'offline', active: false });
  expect(result.current).toBe('live');
  rerender({ value: 'fresh', active: true });
  expect(result.current).toBe('fresh');
});

import {
  buildLocalWeek,
  coversLocalWeek,
  localWeekRange,
  countdown,
  visibleNotices,
} from './marketCalendar';
import { stockTabs } from './stockListData';
import {
  detailPoints,
  formatPercent,
  seriesPoints,
  sparkPoints,
} from './chartData';
import type { MarketState, Notice, Sessions, Kline, Quote } from './types';

const date = (iso: string) => Date.parse(iso) / 1000;
const friday = date('2026-11-27T14:30:00Z');
const regular: MarketState = {
  session: 'regular',
  session_start_at: friday,
  session_end_at: friday + 12600,
  next_regular_open_at: null,
  closed_reason: null,
};
const chart: Kline = {
  symbol: 'NVDA',
  range: '1d',
  interval: 120,
  trade_date: '2026-11-27',
  session_open_at: friday,
  session_close_at: friday + 12600,
  prev_close: '0.96',
  is_live: true,
  server_time: friday + 700,
  points: [
    [friday, '0.97'],
    [friday + 600, '1.00'],
  ],
};
const quote: Quote = {
  price: '1.10',
  updated_at: friday + 650,
  change: null,
  change_pct: null,
  market_cap: null,
  ext: null,
};

it('preserves missing intraday buckets and the early close axis, and uses only live prices from the same trading day', () => {
  const points = detailPoints(chart, quote);
  expect(points.map(p => p.displayPrice)).toEqual(['0.97', '1.10']);
  expect(points[1].time).toBe(quote.updated_at);
  expect(points[1].x).toBeCloseTo(650 / 12600);
  expect(chart.points[1][1]).toBe('1.00');
  expect(detailPoints({ ...chart, is_live: false }, quote)[1].price).toBe(1);
  expect(
    detailPoints(chart, { ...quote, updated_at: friday + 12601 })[1].price,
  ).toBe(1);
  const spark = { ...chart, points: ['0.97', '1.00'] };
  const last = sparkPoints(spark, '1.10', friday + 150)[1];
  expect(last.x).toBeCloseTo(120 / 12600);
  expect(last.displayPrice).toBe('1.10');
  expect(sparkPoints(spark, '2.00', friday + 86400)[1].displayPrice).toBe(
    '1.00',
  );
  expect(formatPercent(null)).toBe('—');
  expect(formatPercent(0)).toBe('0.00%');
  expect(formatPercent(0.0015)).toBe('+0.15%');
});

it.each([
  ['1d', 120],
  ['1w', 900],
] as const)(
  'merges a %s trade across a bucket rollover without duplicating it',
  (range, interval) => {
    const bucket = friday + interval;
    const line: Kline = {
      ...chart,
      range,
      interval,
      points: [[friday, '1.00']],
    };
    const trade = { ...quote, updated_at: bucket + 15 };
    const refreshed: Kline = {
      ...line,
      points: [
        [friday, '1.02'],
        [bucket, '1.05'],
      ],
    };
    const samples = (kline: Kline) =>
      detailPoints(kline, trade).map(point => [point.time, point.displayPrice]);
    expect(samples(line)).toEqual([
      [friday, '1.00'],
      [trade.updated_at, '1.10'],
    ]);
    expect(samples(refreshed)).toEqual([
      [friday, '1.02'],
      [trade.updated_at, '1.10'],
    ]);
    expect(samples({ ...refreshed, is_live: false })).toEqual(refreshed.points);
  },
);

it.each([
  ['1m', 3600],
  ['6m', 86400],
  ['1y', 86400],
] as const)(
  'keeps the %s bucket on the axis and inspects the actual trade time',
  (range, interval) => {
    const line = {
      ...chart,
      range,
      interval,
      points: [[friday, '1.00']] as Kline['points'],
    };
    const trade = { ...quote, updated_at: friday + 3615 };
    const points = detailPoints(line, trade);
    const time = range === '1m' ? friday + 3600 : friday;
    expect(points).toHaveLength(range === '1m' ? 2 : 1);
    expect(points[points.length - 1]).toMatchObject({
      time,
      tradeTime: trade.updated_at,
      displayPrice: trade.price,
    });
    expect(
      detailPoints({ ...line, is_live: false }, trade)[0].tradeTime,
    ).toBeUndefined();
    const archived = { ...line, points: [[time, '1.00']] as Kline['points'] };
    expect(detailPoints(archived, trade)).toHaveLength(1);
  },
);

it('filters tags in the order of the server list without applying a client price or name sort', () => {
  const items = ['Z', 'B', 'A'].map(symbol => ({
    ...quote,
    symbol,
    name: symbol,
    tags:
      symbol === 'B'
        ? []
        : symbol === 'Z'
        ? ['crypto', 'technology']
        : ['technology'],
    siblings: [],
    class_name: null,
    perps: null,
    sparkline: { ...chart, points: [] },
  }));
  const [all, tech, crypto] = stockTabs(
    {
      server_time: 123,
      session: 'closed',
      items,
      tags: [
        { key: 'technology', name: 'Tech', count: 2 },
        { key: 'crypto', name: 'Crypto', count: 1 },
      ],
    },
    'All',
  );
  expect(all.rows).toBe(items);
  expect(tech.rows.map(row => row.symbol)).toEqual(['Z', 'A']);
  expect(tech.count).toBe(2);
  expect(crypto.key).toBe('crypto');
  expect(crypto.rows.map(row => row.symbol)).toEqual(['Z']);
});

it('compresses the weekend while keeping intraday gaps and original timestamps', () => {
  const monday = date('2026-11-30T14:30:00Z');
  const points = seriesPoints(
    [
      [friday, '1'],
      [friday + 1800, '1'],
      [monday, '2'],
    ],
    900,
  );
  expect(points.map(p => p.x)).toEqual([0, 2 / 3, 1]);
  expect(points[2].time).toBe(monday);
});

it('joins all seven returned trading days around Thanksgiving including the short Friday', () => {
  const dates = ['11-20', '11-23', '11-24', '11-25', '11-27', '11-30', '12-01'];
  const raw = dates.flatMap(day => {
    const open = date('2026-' + day + 'T14:30:00Z');
    return Array.from(
      { length: day === '11-27' ? 14 : 26 },
      (_, i): [number, string] => [open + i * 900, '10.00'],
    );
  });
  const points = detailPoints({
    ...chart,
    range: '1w',
    interval: 900,
    points: raw,
  });
  expect(points.map(p => p.time)).toEqual(raw.map(([time]) => time));
  expect(points).toHaveLength(170);
  points.forEach((p, i) => expect(p.x).toBeCloseTo(i / 169));
});

it('splits an overnight segment at local midnight and leaves uncovered portions unknown', () => {
  // The week includes the US autumn DST transition when run in an American zone.
  const local = (day: number, hour = 0) =>
    new Date(2026, 9, day, hour).getTime() / 1000;
  const calendar: Sessions = {
    current: regular,
    server_time: local(30),
    range_start_at: local(26, 20),
    range_end_at: local(28, 12),
    special_days: [],
    notices: [],
    segments: [
      { session: 'overnight', start_at: local(26, 21), end_at: local(27, 3) },
    ],
  };
  const week = buildLocalWeek(calendar.server_time, calendar);
  expect(week.map(d => d.end)).toEqual(
    [27, 28, 29, 30, 31, 32, 33].map(d => local(d)),
  );
  expect(week[0].segments.map(p => p.session)).toEqual([
    'unknown',
    'closed',
    'overnight',
  ]);
  expect(week[1].segments.map(p => p.session)).toEqual(['overnight', 'closed']);
  expect(week[2].segments.map(p => p.session)).toEqual(['closed', 'unknown']);
  for (const day of week) {
    expect(day.segments.reduce((sum, p) => sum + p.end - p.start, 0)).toBe(
      day.end - day.start,
    );
  }
});

it('only shows early closes and circuit breakers on the exchange event date', () => {
  const base: Notice = {
    type: 'early_close',
    name: null,
    event_date: '2026-11-27',
    event_at: friday,
    reopen_at: null,
    dst_shift: null,
  };
  const notices: Notice[] = [
    { ...base, type: 'circuit_breaker' },
    base,
    { ...base, type: 'other' },
  ];
  expect(visibleNotices(notices, base.event_date, regular)).toEqual(notices);
  expect(visibleNotices(notices, '2026-11-28', regular)).toEqual(
    notices.slice(2),
  );
  expect(countdown(regular, regular.session_end_at - 3601)).toEqual({
    hours: 1,
    minutes: 1,
  });
});

it('keeps holiday previews and removes only the holiday already shown in the closed header', () => {
  const holiday: Notice = {
    type: 'holiday',
    name: 'Thanksgiving',
    event_date: '2026-11-26',
    event_at: null,
    reopen_at: friday,
    dst_shift: null,
  };
  const other = { ...holiday, name: 'Christmas' };
  const closed: MarketState = {
    ...regular,
    session: 'closed',
    closed_reason: { type: 'holiday', name: holiday.name },
    next_regular_open_at: friday,
  };
  expect(visibleNotices([holiday, other], holiday.event_date, regular)).toEqual(
    [holiday, other],
  );
  expect(visibleNotices([holiday, other], holiday.event_date, closed)).toEqual([
    other,
  ]);
});

it('rejects a week whose authoritative range ends on Tuesday and accepts only ordered complete coverage', () => {
  const local = (day: number, hour = 0) =>
    new Date(2026, 10, day, hour).getTime() / 1000;
  const now = local(30, 10);
  const calendar: Sessions = {
    server_time: now,
    current: regular,
    notices: [],
    special_days: [],
    range_start_at: local(22, 13),
    range_end_at: local(31, 13),
    segments: [],
  };
  const days = buildLocalWeek(now, calendar);
  expect(days[0].segments.every(s => s.session !== 'unknown')).toBe(true);
  expect(
    days[1].segments.find(s => s.session === 'unknown')!.end -
      days[1].segments.find(s => s.session === 'unknown')!.start,
  ).toBe(11 * 3600);
  expect(
    days.slice(2).every(d => d.segments.every(s => s.session === 'unknown')),
  ).toBe(true);
  expect(coversLocalWeek(now, calendar)).toBe(false);
  const range = localWeekRange(now);
  calendar.range_end_at = range.end;
  expect(coversLocalWeek(now, calendar)).toBe(true);
  calendar.segments = [
    {
      session: 'regular',
      start_at: range.start + 500,
      end_at: range.start + 1000,
    },
    { session: 'pre', start_at: range.start + 600, end_at: range.start + 800 },
  ];
  expect(coversLocalWeek(now, calendar)).toBe(false);
});

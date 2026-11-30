import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { CalendarDay } from './marketCalendar';
import type { Sessions } from './types';

const seconds = (iso: string) => Date.parse(iso) / 1000;
const calendar = (now: string, start: string, end: string): Sessions => ({
  server_time: seconds(now),
  range_start_at: seconds(start),
  range_end_at: seconds(end),
  current: {
    session: 'closed',
    session_start_at: seconds(start),
    session_end_at: seconds(end),
    next_regular_open_at: null,
    closed_reason: null,
  },
  notices: [],
  special_days: [],
  segments: [],
});

// Jest's process.env is sandboxed. Run the real, pure production module in a
// fresh Node process so Date uses the requested IANA zone and its DST rules.
function inZone(zone: string, data: Sessions) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--experimental-strip-types',
        '--disable-warning=ExperimentalWarning',
        '-e',
        `const { localWeekRange, coversLocalWeek, buildLocalWeek } = require(process.argv[1]);
         const data = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
         process.stdout.write(JSON.stringify({
           range: localWeekRange(data.server_time),
           complete: coversLocalWeek(data.server_time, data),
           days: buildLocalWeek(data.server_time, data),
         }));`,
        resolve(__dirname, 'marketCalendar.ts'),
      ],
      {
        env: { ...process.env, TZ: zone },
        input: JSON.stringify(data),
        encoding: 'utf8',
      },
    ),
  ) as {
    range: { start: number; end: number };
    complete: boolean;
    days: CalendarDay[];
  };
}

it.each([
  {
    zone: 'Asia/Shanghai',
    now: '2026-11-30T04:32:44Z',
    start: '2026-11-22T05:00:00Z',
    end: '2026-12-07T05:00:00Z',
    monday: '2026-11-29T16:00:00Z',
    nextMonday: '2026-12-06T16:00:00Z',
    sundayHours: 24,
  },
  {
    zone: 'Pacific/Kiritimati',
    now: '2026-11-30T04:32:44Z',
    start: '2026-11-22T05:00:00Z',
    end: '2026-12-07T05:00:00Z',
    monday: '2026-11-29T10:00:00Z',
    nextMonday: '2026-12-06T10:00:00Z',
    sundayHours: 24,
  },
  {
    zone: 'Etc/GMT+12',
    now: '2026-11-30T06:00:00Z',
    start: '2026-11-23T05:00:00Z',
    end: '2026-12-08T05:00:00Z',
    monday: '2026-11-23T12:00:00Z',
    nextMonday: '2026-11-30T12:00:00Z',
    sundayHours: 24,
  },
  {
    zone: 'America/Los_Angeles',
    now: '2026-03-08T12:00:00Z',
    start: '2026-03-01T05:00:00Z',
    end: '2026-03-16T04:00:00Z',
    monday: '2026-03-02T08:00:00Z',
    nextMonday: '2026-03-09T07:00:00Z',
    sundayHours: 23,
  },
  {
    zone: 'America/Los_Angeles',
    now: '2026-11-01T12:00:00Z',
    start: '2026-10-25T04:00:00Z',
    end: '2026-11-09T05:00:00Z',
    monday: '2026-10-26T07:00:00Z',
    nextMonday: '2026-11-02T08:00:00Z',
    sundayHours: 25,
  },
])('clips the rolling 15-day calendar to $zone at $now', scenario => {
  const { zone, now, start, end, monday, nextMonday, sundayHours } = scenario;
  const result = inZone(zone, calendar(now, start, end));
  expect(result.complete).toBe(true);
  expect(result.range).toEqual({
    start: seconds(monday),
    end: seconds(nextMonday),
  });
  expect(result.days).toHaveLength(7);
  expect(result.days[0].start).toBe(result.range.start);
  expect(result.days[6].end).toBe(result.range.end);
  expect(result.days[6].end - result.days[6].start).toBe(sundayHours * 3600);
  result.days.forEach((day, index) => {
    if (index) expect(day.start).toBe(result.days[index - 1].end);
    expect(day.segments).toEqual([
      { start: day.start, end: day.end, session: 'closed' },
    ]);
  });
});

it('keeps the old 9-day response incomplete after Shanghai has entered Monday', () => {
  const result = inZone(
    'Asia/Shanghai',
    calendar(
      '2026-11-30T04:32:44Z',
      '2026-11-22T05:00:00Z',
      '2026-12-01T05:00:00Z',
    ),
  );
  expect(result.complete).toBe(false);
  expect(result.days[1].segments).toEqual([
    {
      session: 'closed',
      start: seconds('2026-11-30T16:00:00Z'),
      end: seconds('2026-12-01T05:00:00Z'),
    },
    {
      session: 'unknown',
      start: seconds('2026-12-01T05:00:00Z'),
      end: seconds('2026-12-01T16:00:00Z'),
    },
  ]);
  expect(
    result.days
      .slice(2)
      .every(day => day.segments.every(part => part.session === 'unknown')),
  ).toBe(true);
});

it('keeps Sunday and holiday-night sessions, including exact holiday and week boundaries', () => {
  const data = calendar(
    '2026-11-26T12:00:00Z',
    '2026-11-19T05:00:00Z',
    '2026-12-04T05:00:00Z',
  );
  const holidayEnd = seconds('2026-11-27T01:00:00Z');
  data.special_days = [
    {
      type: 'holiday',
      date: '2026-11-26',
      name: 'Thanksgiving',
      start_at: seconds('2026-11-26T01:00:00Z'),
      end_at: holidayEnd,
      reopen_at: seconds('2026-11-27T14:30:00Z'),
    },
  ];
  data.segments = [
    {
      session: 'overnight',
      start_at: seconds('2026-11-23T01:00:00Z'),
      end_at: seconds('2026-11-23T09:00:00Z'),
    },
    {
      session: 'post',
      start_at: seconds('2026-11-25T21:00:00Z'),
      end_at: seconds('2026-11-26T01:00:00Z'),
    },
    {
      session: 'overnight',
      start_at: holidayEnd,
      end_at: seconds('2026-11-27T09:00:00Z'),
    },
    {
      session: 'pre',
      start_at: seconds('2026-11-27T09:00:00Z'),
      end_at: seconds('2026-11-27T14:30:00Z'),
    },
    {
      session: 'overnight',
      start_at: seconds('2026-11-30T01:00:00Z'),
      end_at: seconds('2026-11-30T09:00:00Z'),
    },
  ];
  const result = inZone('America/New_York', data);
  expect(result.complete).toBe(true);
  const parts = result.days.flatMap(day => day.segments);
  const sessionAt = (at: number) =>
    parts.find(part => part.start <= at && at < part.end)?.session;
  expect(sessionAt(data.special_days[0].start_at)).toBe('closed');
  expect(sessionAt(holidayEnd - 1)).toBe('closed');
  expect(sessionAt(holidayEnd)).toBe('overnight');
  expect(sessionAt(seconds('2026-11-27T09:00:00Z'))).toBe('pre');
  expect(result.days[0].segments[0]).toEqual({
    session: 'overnight',
    start: result.range.start,
    end: seconds('2026-11-23T09:00:00Z'),
  });
  expect(result.days[6].segments.at(-1)).toEqual({
    session: 'overnight',
    start: seconds('2026-11-30T01:00:00Z'),
    end: result.range.end,
  });
});

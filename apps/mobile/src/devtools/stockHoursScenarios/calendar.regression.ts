import type {
  Market,
  MarketState,
  Notice,
  Sessions,
} from '@/screens/Stocks/types';
import { addDays, dayIn, exchange, instant } from './time.regression';
import {
  sundaySessions,
  thursdayMarket,
  thursdaySessions,
} from './captures.regression';

const thanksgivingDays = sundaySessions.special_days;
const earlyCloseNotice = sundaySessions.notices[0]!;

export type Variant =
  | 'calendar'
  | 'halt'
  | 'custom'
  | 'unnamed'
  | 'independent'
  | 'anonymousHoliday'
  | 'noReopen'
  | 'short'
  | 'unordered'
  | 'overlap'
  | 'error';
type Segment = Sessions['segments'][number];
type Special = Sessions['special_days'][number];
const holidays: Record<string, string> = {
  '2026-01-19': 'Martin Luther King, Jr. Day',
  '2026-04-03': 'Good Friday',
  '2026-11-26': 'Thanksgiving',
};
const earlyDay = earlyCloseNotice.event_date;
function trades(day: string) {
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays[day];
}
function nextTradingDay(day: string) {
  let next = addDays(day, 1);
  while (!trades(next)) {
    next = addDays(next, 1);
  }
  return next;
}
function followingOpen(day: string) {
  return instant(nextTradingDay(day), 9, 30);
}
const priority: Notice['type'][] = [
  'circuit_breaker',
  'early_close',
  'holiday',
  'dst',
  'other',
];

function calendarAt(
  now: number,
  variant: Variant,
  recovered = false,
): {
  market: Market;
  data?: Sessions;
  error: boolean;
} {
  const today = dayIn(now, exchange);
  const rangeStart = instant(addDays(today, -7));
  const rangeEnd = instant(addDays(today, 8));
  const segments: Segment[] = [];
  const special: Special[] = [];
  const notices: Notice[] = [];
  const unnamed = variant === 'anonymousHoliday';
  const interruptions: (Special & { end_at: number; noticeUntil: number })[] =
    [];
  if (
    variant === 'halt' ||
    variant === 'custom' ||
    variant === 'unnamed' ||
    variant === 'independent'
  ) {
    const halt = variant === 'halt';
    const planned = variant === 'independent';
    const date = halt ? '2026-11-17' : planned ? earlyDay : '2026-11-18';
    const start = instant(date, planned ? 12 : 10);
    interruptions.push({
      date,
      type: halt ? 'circuit_breaker' : 'other',
      name: halt || variant === 'unnamed' ? null : 'Exchange maintenance',
      start_at: start,
      end_at: start + 15 * 60,
      noticeUntil: start + (variant === 'custom' ? 10 : 30) * 60,
      reopen_at: variant === 'unnamed' ? null : followingOpen(date),
    });
  }
  // Build beyond both range edges so closed.current spans the full interruption
  // even when the returned segments are clipped at an exchange midnight.
  for (let i = -11; i <= 12; i++) {
    const date = addDays(today, i);
    const holidayName = holidays[date];
    if (holidayName) {
      const captured = thanksgivingDays.find(
        d => d.type === 'holiday' && d.date === date,
      );
      const next = addDays(date, 1);
      const day: Special = captured
        ? { ...captured }
        : {
            type: 'holiday',
            date,
            name: holidayName,
            start_at: instant(addDays(date, -1), 20),
            end_at: trades(next) ? instant(date, 20) : instant(next, 4),
            reopen_at: followingOpen(date),
          };
      if (unnamed) {
        day.name = null;
      }
      if (variant === 'noReopen') {
        day.reopen_at = null;
      }
      special.push(day);
      if (
        now >= instant(date) - 86400 &&
        now < instant(nextTradingDay(date), 4)
      ) {
        notices.push({
          type: 'holiday',
          name: day.name,
          event_date: date,
          event_at: null,
          reopen_at: day.reopen_at,
          dst_shift: null,
        });
      }
    }
    if (!trades(date)) {
      continue;
    }
    const start = instant(addDays(date, -1), 20);
    const close = instant(date, date === earlyDay ? 13 : 16);
    const postEnd = instant(date, date === earlyDay ? 17 : 20);
    const captured = sundaySessions.segments.filter(
      s =>
        s.start_at >= start &&
        s.start_at < postEnd &&
        postEnd <= sundaySessions.range_end_at,
    );
    if (captured.length) {
      segments.push(...captured);
    } else {
      const pre = instant(date, 4),
        regular = instant(date, 9, 30);
      segments.push(
        { session: 'overnight', start_at: start, end_at: pre },
        { session: 'pre', start_at: pre, end_at: regular },
        { session: 'regular', start_at: regular, end_at: close },
        { session: 'post', start_at: close, end_at: postEnd },
      );
    }
    if (date === earlyDay) {
      special.push(...thanksgivingDays.filter(d => d.type === 'early_close'));
      if (now >= instant(date) && now < instant(nextTradingDay(date), 4)) {
        notices.push(earlyCloseNotice);
      }
    }
  }

  for (const { noticeUntil, ...event } of interruptions) {
    const planned = variant === 'independent';
    if (!planned && now < event.start_at) {
      continue;
    }
    special.push(event);
    const index = segments.findIndex(
      s =>
        s.session === 'regular' &&
        s.start_at < event.start_at &&
        s.end_at > event.end_at,
    );
    const full = segments[index];
    if (full) {
      segments.splice(
        index,
        1,
        { ...full, end_at: event.start_at },
        { ...full, start_at: event.end_at },
      );
    }
    const announce = planned ? instant('2026-11-26') : event.start_at;
    if (now >= announce && now < Math.min(event.end_at, noticeUntil)) {
      notices.push({
        type: event.type,
        name: event.name,
        event_date: event.date,
        event_at: event.start_at,
        reopen_at: event.reopen_at,
        dst_shift: null,
      });
    }
  }

  for (const [date, utc, shift] of [
    ['2026-03-08', 1772953200, 'earlier'],
    ['2026-11-01', 1793512800, 'later'],
  ] as const) {
    if (now >= utc - 48 * 3600 && now < followingOpen(date)) {
      notices.push({
        type: 'dst',
        name: null,
        event_date: date,
        event_at: utc,
        reopen_at: null,
        dst_shift: shift,
      });
    }
  }
  notices.sort((a, b) => priority.indexOf(a.type) - priority.indexOf(b.type));
  special.sort((a, b) => a.start_at - b.start_at);
  const index = segments.findIndex(s => s.end_at > now);
  const next = segments[index]!;
  const open = next.start_at <= now;
  const reason = special.find(
    d => d.end_at != null && now >= d.start_at && now < d.end_at,
  );
  const regular =
    trades(today) && now < instant(today, 9, 30)
      ? instant(today, 9, 30)
      : followingOpen(today);
  const current: MarketState = {
    session: open ? next.session : 'closed',
    session_start_at: open ? next.start_at : segments[index - 1]!.end_at,
    session_end_at: open ? next.end_at : next.start_at,
    next_regular_open_at: variant === 'noReopen' ? null : regular,
    closed_reason: open
      ? null
      : reason && reason.type !== 'early_close'
      ? { type: reason.type, name: reason.name }
      : { type: 'weekend', name: null },
  };
  const market: Market = { ...current, server_time: now, notices };
  if (variant === 'error' && !recovered) {
    return { market, error: true };
  }
  const clipped = segments
    .filter(s => s.end_at > rangeStart && s.start_at < rangeEnd)
    .map(s => ({
      ...s,
      start_at: Math.max(s.start_at, rangeStart),
      end_at: Math.min(s.end_at, rangeEnd),
    }));
  if (!recovered && variant === 'unordered') {
    [clipped[0], clipped[1]] = [clipped[1]!, clipped[0]!];
  }
  if (!recovered && variant === 'overlap') {
    clipped[1]!.start_at = clipped[0]!.end_at - 60;
  }
  return {
    market,
    error: false,
    data: {
      current,
      notices,
      server_time: now,
      range_start_at: rangeStart,
      range_end_at: rangeEnd,
      segments: clipped,
      special_days: special.filter(
        d => d.start_at < rangeEnd && (d.end_at ?? d.start_at) >= rangeStart,
      ),
    },
  };
}

export type Feed =
  | 'paired'
  | 'sunday'
  | 'thursday'
  | 'marketFirst'
  | 'sessionsFirst'
  | 'sameSecond';

export function replay(
  now: number,
  variant: Variant,
  recovered = false,
  feed: Feed = 'paired',
) {
  if (feed === 'thursday') {
    return { market: thursdayMarket, data: thursdaySessions, error: false };
  }
  if (feed === 'sunday' || (variant === 'short' && !recovered)) {
    const { current, notices, server_time } = sundaySessions;
    return {
      market: { ...current, notices, server_time },
      data: sundaySessions,
      error: false,
    };
  }
  const frame = calendarAt(now, variant, recovered);
  if (feed === 'paired') {
    return frame;
  }

  // Deliver the two independent HTTP snapshots either side of Monday's 04:00 cutoff.
  const previous = calendarAt(1796029199, 'calendar');
  if (feed === 'marketFirst') {
    return { ...frame, data: previous.data };
  }
  if (feed === 'sessionsFirst') {
    return { ...frame, market: previous.market };
  }
  // A deliberately conflicting same-second notice list probes the sheet's tie-break.
  return {
    ...frame,
    market: { ...frame.market, notices: previous.market.notices },
  };
}

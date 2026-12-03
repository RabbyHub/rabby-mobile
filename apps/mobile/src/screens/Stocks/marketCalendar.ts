import type { MarketState, Notice, Sessions, Session } from './types';

export type CalendarDay = {
  start: number;
  end: number;
  segments: { start: number; end: number; session: Session | 'unknown' }[];
};
export function localWeekRange(now: number) {
  const day = new Date(now * 1000);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  const start = day.getTime() / 1000;
  day.setDate(day.getDate() + 7);
  return { start, end: day.getTime() / 1000 };
}

export function coversLocalWeek(
  now: number,
  calendar: Sessions,
  range = localWeekRange(now),
) {
  const { start, end } = range;
  if (
    !Number.isFinite(calendar.range_start_at) ||
    !Number.isFinite(calendar.range_end_at) ||
    calendar.range_start_at > start ||
    calendar.range_end_at < end
  )
    return false;
  let previousEnd = calendar.range_start_at;
  for (const part of calendar.segments) {
    if (
      !Number.isFinite(part.start_at) ||
      !Number.isFinite(part.end_at) ||
      part.start_at < previousEnd ||
      part.end_at <= part.start_at ||
      part.end_at > calendar.range_end_at
    )
      return false;
    previousEnd = part.end_at;
  }
  return true;
}
// Date's local calendar operations follow the device IANA zone, including
// midnight offset changes. Advancing by 86400 would shorten or extend DST rows.
function deviceMidnights(now: number) {
  const midnight = new Date(now * 1000);
  midnight.setHours(0, 0, 0, 0);
  midnight.setDate(midnight.getDate() - ((midnight.getDay() + 6) % 7));
  return Array.from({ length: 8 }, () => {
    const seconds = midnight.getTime() / 1000;
    midnight.setDate(midnight.getDate() + 1);
    return seconds;
  });
}

export function buildLocalWeek(
  now: number,
  calendar: Sessions,
  midnights: readonly number[] = deviceMidnights(now),
): CalendarDay[] {
  const days: CalendarDay[] = [];
  for (const [index, start] of midnights.entries()) {
    const end = midnights[index + 1];
    if (end === undefined) break;
    const segments: CalendarDay['segments'] = [];
    let cursor = start;
    const append = (until: number, session: Session | 'unknown') => {
      const stop = Math.min(end, until);
      if (stop > cursor) {
        segments.push({ start: cursor, end: stop, session });
        cursor = stop;
      }
    };
    append(calendar.range_start_at, 'unknown');
    for (const part of calendar.segments) {
      if (part.start_at >= end) break;
      if (part.end_at <= cursor) continue;
      append(part.start_at, 'closed');
      append(part.end_at, part.session);
    }
    append(calendar.range_end_at, 'closed');
    append(end, 'unknown');
    days.push({ start, end, segments });
  }
  return days;
}
export function utcOffset(
  seconds: number,
  offset = -new Date(seconds * 1000).getTimezoneOffset(),
) {
  const abs = Math.abs(offset);
  return (
    'UTC' +
    (offset < 0 ? '−' : '+') +
    Math.floor(abs / 60) +
    (abs % 60 ? ':' + String(abs % 60).padStart(2, '0') : '')
  );
}
export function countdown(market: MarketState, now: number) {
  const until =
    market.session === 'regular' || market.session === 'post'
      ? market.session_end_at
      : market.next_regular_open_at;
  if (until == null) return null;
  const minutes = Math.max(0, Math.ceil((until - now) / 60));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

export function visibleNotices(
  notices: Notice[],
  exchangeToday: string,
  current: MarketState,
) {
  return notices.filter(n => {
    if (
      n.type === 'holiday' &&
      current.session === 'closed' &&
      current.closed_reason?.type === 'holiday'
    ) {
      const name = current.closed_reason.name;
      if (name && n.name) return n.name !== name;
      return (
        n.reopen_at == null || n.reopen_at !== current.next_regular_open_at
      );
    }
    return (
      (n.type !== 'early_close' && n.type !== 'circuit_breaker') ||
      n.event_date === exchangeToday
    );
  });
}

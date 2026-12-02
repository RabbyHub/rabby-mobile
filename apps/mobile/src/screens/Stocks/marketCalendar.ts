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

export function coversLocalWeek(now: number, calendar: Sessions) {
  const { start, end } = localWeekRange(now);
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
export function buildLocalWeek(now: number, calendar: Sessions): CalendarDay[] {
  const midnight = new Date(now * 1000);
  midnight.setHours(0, 0, 0, 0);
  midnight.setDate(midnight.getDate() - ((midnight.getDay() + 6) % 7));
  const days: CalendarDay[] = [];
  for (let i = 0; i < 7; i++) {
    const start = midnight.getTime() / 1000;
    midnight.setDate(midnight.getDate() + 1);
    const end = midnight.getTime() / 1000;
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
export function utcOffset(seconds: number) {
  const offset = -new Date(seconds * 1000).getTimezoneOffset(),
    abs = Math.abs(offset);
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
export type CalendarNotice = Omit<Notice, 'event_date'> & {
  event_date: string | null;
};

export function visibleNotices(
  market: MarketState,
  notices: Notice[],
  specialDays: Sessions['special_days'],
  now: number,
  exchangeToday: string,
): CalendarNotice[] {
  // Holiday and DST lead times are scheduled by the API. Early closes and
  // trading halts belong only to the exchange date named in the notice.
  const visible = notices.filter(
    n =>
      (n.type !== 'early_close' && n.type !== 'circuit_breaker') ||
      n.event_date === exchangeToday,
  );
  if (
    market.session !== 'closed' ||
    market.closed_reason?.type !== 'holiday' ||
    now < market.session_start_at ||
    now >= market.session_end_at
  )
    return visible;

  const reason = market.closed_reason;
  const holiday = specialDays.find(
    day =>
      day.type === 'holiday' &&
      day.start_at <= now &&
      day.end_at != null &&
      now < day.end_at,
  );
  const currentNotice = visible.find(
    n =>
      n.type === 'holiday' &&
      (holiday ? n.event_date === holiday.date : n.name === reason.name),
  );
  const reopen = holiday?.reopen_at ?? market.next_regular_open_at;
  if (currentNotice) {
    if (currentNotice.reopen_at != null || reopen == null) return visible;
    return visible.map(n =>
      n === currentNotice ? { ...n, reopen_at: reopen } : n,
    );
  }
  // Sessions may identify the active holiday even with an empty notices array.
  // Insert in API priority order and keep unrelated notices in their order.
  const fallback: CalendarNotice = {
    type: 'holiday',
    name: holiday?.name ?? reason.name,
    event_date: holiday?.date ?? null,
    event_at: null,
    reopen_at: reopen,
    dst_shift: null,
  };
  const afterHoliday = visible.findIndex(
    n => n.type === 'dst' || n.type === 'other',
  );
  const result: CalendarNotice[] = [...visible];
  result.splice(
    afterHoliday === -1 ? result.length : afterHoliday,
    0,
    fallback,
  );
  return result;
}

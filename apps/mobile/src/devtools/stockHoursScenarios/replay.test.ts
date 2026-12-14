import { catalogue } from './scenarios.regression';
import { replay } from './calendar.regression';
import { sundaySessions, thursdaySessions } from './captures.regression';
import { weekMidnights, zones } from './time.regression';
import { coversLocalWeek } from '@/screens/Stocks/marketCalendar';

it.each(catalogue)(
  '$name matches its independent expectations on every selectable frame',
  scenario => {
    if (scenario.startBefore) {
      expect(
        scenario.points.find(p => p.label === scenario.startBefore)?.before,
      ).toBeDefined();
    }
    for (const point of scenario.points) {
      for (const delta of point.before ? [-1, 0, 1] : [0]) {
        const now = point.time + delta;
        const variant = scenario.variant ?? 'calendar';
        const fault = ['short', 'unordered', 'overlap', 'error'].includes(
          variant,
        );
        for (const recovered of fault ? [false, true] : [false]) {
          const { market, data, error } = replay(
            now,
            variant,
            recovered,
            point.feed,
          );
          const useMarket = !data || market.server_time > data.server_time;
          const current = useMarket ? market : data!.current;
          const notices = useMarket ? market.notices : data!.notices;
          expect({
            session: current.session,
            notices: notices.map(n => n.type),
          }).toEqual(delta < 0 ? point.before : point.expected);
          expect(error).toBe(variant === 'error' && !recovered);
          if (!data) {
            expect(error).toBe(true);
            continue;
          }
          expect(current.session_start_at).toBeLessThanOrEqual(now);
          expect(current.session_end_at).toBeGreaterThan(now);
          for (const zone of zones) {
            const bounds = weekMidnights(now, zone);
            const short =
              data === sundaySessions && bounds[7]! > data.range_end_at;
            const malformed =
              !recovered && (variant === 'unordered' || variant === 'overlap');
            expect(
              coversLocalWeek(now, data, {
                start: bounds[0]!,
                end: bounds[7]!,
              }),
            ).toBe(!short && !malformed);
          }
          const active = data.segments.find(
            s => s.start_at <= now && now < s.end_at,
          );
          expect(active?.session ?? 'closed').toBe(current.session);
        }
      }
    }
  },
);

it('keeps captured calendars intact and does not infer a notification from a historical special day', () => {
  const live = replay(
    thursdaySessions.server_time,
    'calendar',
    false,
    'thursday',
  );
  expect(live.data).toBe(thursdaySessions);
  expect(live.data!.segments).toHaveLength(41);
  expect(live.data!.special_days.map(d => d.type)).toEqual([
    'holiday',
    'early_close',
  ]);
  expect(live.market.notices).toEqual([]);
  const historic = replay(sundaySessions.server_time, 'short');
  expect(historic.data).toBe(sundaySessions);
  expect(historic.market.notices[0]).toMatchObject({
    type: 'early_close',
    event_at: 1795802400,
    reopen_at: 1796049000,
  });
});

it('uses actual reopen instants, distinct from the end of a holiday or intraday interruption', () => {
  const holiday = replay(1795741199, 'calendar').market;
  expect(holiday).toMatchObject({
    session: 'closed',
    session_end_at: 1795741200,
    next_regular_open_at: 1795789800,
  });
  expect(replay(1795741200, 'calendar').market.session).toBe('overnight');
  expect(replay(1795802400, 'calendar').market).toMatchObject({
    session: 'post',
    session_end_at: 1795816800,
    next_regular_open_at: 1796049000,
  });
  const halt = replay(Date.parse('2026-11-17T15:10:00Z') / 1000, 'halt');
  expect(halt.market.session_end_at).toBe(
    Date.parse('2026-11-17T15:15:00Z') / 1000,
  );
  expect(halt.market.notices[0]?.reopen_at).toBe(
    Date.parse('2026-11-18T14:30:00Z') / 1000,
  );
  const rows = halt.data!.segments.filter(
    s =>
      s.session === 'regular' &&
      s.start_at >= Date.parse('2026-11-17T00:00Z') / 1000 &&
      s.end_at < Date.parse('2026-11-18T00:00Z') / 1000,
  );
  expect(
    rows.map(s => [
      new Date(s.start_at * 1000).toISOString().slice(11, 16),
      new Date(s.end_at * 1000).toISOString().slice(11, 16),
    ]),
  ).toEqual([
    ['14:30', '15:00'],
    ['15:15', '21:00'],
  ]);
  for (const [now, hours] of [
    [1772953200, 23],
    [1793512800, 25],
  ] as const) {
    const week = weekMidnights(now, 'America/New_York');
    expect(week[7]! - week[6]!).toBe(hours * 3600);
  }
});

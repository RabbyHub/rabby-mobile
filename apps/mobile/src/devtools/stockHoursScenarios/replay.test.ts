import { catalogue } from './catalogue.regression';
import { replay } from './calendar.regression';
import { weekMidnights, zones } from './time.regression';

it('keeps market, calendar, coverage and notice order consistent across the selectable instants', () => {
  for (const scenario of catalogue) {
    for (const point of scenario.points) {
      for (const delta of point.before ? [-1, 0, 1] : [0]) {
        const now = point.time + delta;
        const { market, data } = replay(now, scenario.variant, true);
        const { notices, server_time, ...current } = market;
        expect(data).toMatchObject({ current, server_time: now, notices });
        expect(server_time).toBe(now);
        expect(current.session_start_at).toBeLessThanOrEqual(now);
        expect(current.session_end_at).toBeGreaterThan(now);
        const calendar = data!;
        let end = calendar.range_start_at;
        for (const part of calendar.segments) {
          if (
            !(
              end <= part.start_at &&
              part.start_at < part.end_at &&
              part.end_at <= calendar.range_end_at
            )
          )
            throw new Error(
              scenario.name + ': invalid interval ' + JSON.stringify(part),
            );
          end = part.end_at;
        }
        const active = calendar.segments.find(
          s => s.start_at <= now && now < s.end_at,
        );
        expect(active?.session ?? 'closed').toBe(current.session);
        if (active) expect(current.closed_reason).toBeNull();
        const order = notices.map(n =>
          ['circuit_breaker', 'early_close', 'holiday', 'dst', 'other'].indexOf(
            n.type,
          ),
        );
        expect(order).toEqual([...order].sort((a, b) => a - b));
        for (const zone of zones) {
          const bounds = weekMidnights(now, zone);
          expect(bounds[0]).toBeGreaterThanOrEqual(calendar.range_start_at);
          expect(bounds[7]).toBeLessThanOrEqual(calendar.range_end_at);
        }
      }
    }
  }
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
  const halt = replay(Date.parse('2026-11-17T15:20:00Z') / 1000, 'halt');
  expect(halt.market.session_end_at).toBe(
    Date.parse('2026-11-17T15:30:00Z') / 1000,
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
    ['14:30', '15:15'],
    ['15:30', '21:00'],
  ]);
  for (const [now, hours] of [
    [1772953200, 23],
    [1793512800, 25],
  ] as const) {
    const week = weekMidnights(now, 'America/New_York');
    expect(week[7]! - week[6]!).toBe(hours * 3600);
  }
});

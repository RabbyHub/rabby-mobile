import dayjs from 'dayjs';
import { combineMultiCurve, formChartData } from './curveShared';

const start = 1700000000;
const step = 30 * 60;
const point = (offset: number, value: number) => ({
  timestamp: start + offset,
  usd_value: value,
});

describe('Home day curve', () => {
  it('uses the first and last samples and the latest value per half-hour per address', () => {
    const curves = [
      [
        point(0, 1),
        point(step - 1, 9),
        point(step * 2 - 1, 7),
        point(step, 2),
        point(step * 2 - 1, 8),
        point(step * 2, 3),
        point(step * 46, 5),
        point(step * 47, 6),
      ],
      [point(-1, 10), point(step, 20), point(step * 50, 30)],
      [],
    ];
    const result = combineMultiCurve(curves);
    expect(result).toHaveLength(48);
    expect(result[0]).toEqual(point(0, 11));
    expect(result[1]).toEqual(point(step * 2, 27));
    expect(result[2]).toEqual(point(step * 3, 3));
    expect(result[3]).toEqual(point(step * 4, 0));
    expect(result[46]).toEqual(point(step * 47, 5));
    expect(result[47]).toEqual(point(step * 47, 36));
  });

  it('keeps empty input and per-address addition order', () => {
    expect(combineMultiCurve([])).toEqual([]);
    const values = [1e16, 1, -1e16, 2, 3];
    const curves = values.map(value => [point(0, value), point(step, value)]);
    const result = combineMultiCurve(curves);
    expect(result[0]?.usd_value).toBe(5);
    expect(result[1]?.usd_value).toBe(5);
    expect(result[47]?.usd_value).toBe(5);
  });

  it('keeps the local time labels of both historical and live points', () => {
    const realtimeTimestamp = (start + step) * 1000 + 987;
    const result = formChartData([point(0, 1)], {
      realtimeNetWorth: 2,
      realtimeTimestamp,
    });
    expect(result.list).toHaveLength(2);
    [start, realtimeTimestamp / 1000].forEach((timestamp, index) => {
      const time = dayjs.unix(timestamp);
      expect(result.list[index]).toMatchObject({
        timestamp: Math.floor(timestamp),
        dateString: time.format('MM DD, HH:mm'),
        clockTimeString: time.format('HH:mm'),
        dateTimeString: time.format('MM DD, HH:mm'),
      });
    });
  });
});

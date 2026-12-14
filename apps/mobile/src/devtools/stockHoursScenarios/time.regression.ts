export const zones = [
  'America/New_York',
  'Asia/Shanghai',
  'Asia/Kathmandu',
  'Australia/Sydney',
] as const;
export type Zone = (typeof zones)[number];
export const exchange = zones[0];
const formatters = new Map<Zone, Intl.DateTimeFormat>();

// Treat the zone's civil fields as UTC solely to measure its offset at this instant.
function civilSeconds(seconds: number, zone: Zone) {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    formatters.set(zone, format);
  }
  const fields: Record<string, number> = {};
  for (const part of format.formatToParts(seconds * 1000)) {
    if (part.type !== 'literal') {
      fields[part.type] = Number(part.value);
    }
  }
  const { year, month, day, hour, minute, second } = fields;
  return Date.UTC(year!, month! - 1, day, hour! % 24, minute, second) / 1000;
}

export function offsetMinutes(seconds: number, zone: Zone) {
  return (civilSeconds(seconds, zone) - seconds) / 60;
}

export function dayIn(seconds: number, zone: Zone) {
  return new Date(civilSeconds(seconds, zone) * 1000)
    .toISOString()
    .slice(0, 10);
}

// All fixture civil boundaries occur at unambiguous hours in the supported zones.
// DST transition instants themselves are specified in UTC in the catalogue.
export function instant(
  day: string,
  hour = 0,
  minute = 0,
  zone: Zone = exchange,
) {
  const wall =
    Date.parse(day + 'T00:00:00Z') / 1000 + hour * 3600 + minute * 60;
  const first = wall - offsetMinutes(wall, zone) * 60;
  return wall - offsetMinutes(first, zone) * 60;
}

export function addDays(day: string, days: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekMidnights(now: number, zone: Zone) {
  const day = dayIn(now, zone);
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay();
  const monday = addDays(day, -((weekday + 6) % 7));
  return Array.from({ length: 8 }, (_, index) =>
    instant(addDays(monday, index), 0, 0, zone),
  );
}

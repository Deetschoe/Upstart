/**
 * The clock on the wall in San Francisco, whatever the machine playing this has on its own.
 *
 * A quarter past ten means a quarter past ten *there*: the sun is worked out over San Francisco,
 * the card and the phone print the time there, and a player in New York who asks for one in the
 * afternoon wants an afternoon and not ten in the morning, which is what they used to get. The
 * browser knows the time zone, so nothing about summer time is written down here.
 */

export const CITY_ZONE = 'America/Los_Angeles';

const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

const PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: CITY_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

/** What the city's clock and calendar say, as if they were in UTC. To the minute. */
function wallMs(utcMs: number): number {
  const said: Record<string, number> = {};
  for (const { type, value } of PARTS.formatToParts(utcMs)) said[type] = Number(value);
  const { year = 1970, month = 1, day = 1, hour = 0, minute = 0 } = said;
  return Date.UTC(year, month - 1, day, hour, minute);
}

/** How far the city's clock is from UTC at a moment. Minus seven or minus eight hours. */
function offsetMs(utcMs: number): number {
  return wallMs(utcMs) - Math.floor(utcMs / MS_PER_MINUTE) * MS_PER_MINUTE;
}

/**
 * The moment the city's clock shows `minutes` past midnight, on the day it is there at `nowMs`.
 *
 * On the two days a year the clocks change, the difference is that of the hour asked for.
 */
export function clockMinutesToUtcMs(minutes: number, nowMs: number): number {
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const wall = Math.floor(wallMs(nowMs) / MS_PER_DAY) * MS_PER_DAY + wrapped * MS_PER_MINUTE;
  return wall - offsetMs(wall - offsetMs(nowMs));
}

/** The minute of the city's day a moment falls in. */
export function utcMsToClockMinutes(utcMs: number): number {
  return Math.floor((wallMs(utcMs) % MS_PER_DAY) / MS_PER_MINUTE);
}

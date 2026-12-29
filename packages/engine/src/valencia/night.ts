/**
 * Whether the man with the telescope is out tonight. Decided by the date and by nothing else, so
 * that everybody in a room finds him there, or nobody does, and he does not come and go.
 */

import { hash2 } from '../airport/hash.js';
import { minutesOfDay } from '../career/day-dial.js';

const DAY_MS = 86_400_000;
const NOON = 12 * 60;
/** In minutes since midnight: he sets up at nine and packs up at four. */
const FROM = 21 * 60;
const UNTIL = 4 * 60;

const DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/** The evening a moment belongs to, counted in days. A night is one evening until noon. */
export function eveningOf(skyMs: number): number {
  const parts = DATE.formatToParts(skyMs);
  const part = (type: string): number => Number(parts.find((one) => one.type === type)?.value ?? 0);
  const day = Date.UTC(part('year'), part('month') - 1, part('day')) / DAY_MS;
  return minutesOfDay(skyMs) < NOON ? day - 1 : day;
}

/** One evening in two. */
export function isHisEvening(evening: number): boolean {
  return hash2(evening, 6) < 0.5;
}

export function isOutLate(minutes: number): boolean {
  return minutes >= FROM || minutes < UNTIL;
}

/** For trying it out: with this in the address he is there whatever the date and the hour. */
export function isAskedFor(): boolean {
  return (
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('stargazer') === 'on'
  );
}

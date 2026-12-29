/**
 * What the sky does in Story Mode.
 *
 * A day there has three parts and is over when the third is used up; nothing runs down by itself.
 * So the clock stands at an hour that looks like the part of the day it is, and moves on when the
 * player does. Early January, when the story begins, and not today's date: that puts the evening in
 * the last of the sun and the end of the day after dark, whichever month it is played in.
 *
 * With the evening used up it is past midnight. No clock runs there either: the city is the
 * player's own until they go to bed.
 */

import { WORK_OPENS_HOUR } from '@upstart/shared';

import { clockMinutesToUtcMs } from '../gameplay/city-clock.js';

/** Noon in the city on Monday 4 January 2027. */
const FIRST_DAY_MS = Date.UTC(2027, 0, 4, 20);

/** Morning, afternoon and evening. */
const HOURS = Object.freeze([9 * 60 + 20, 13 * 60 + 10, 16 * 60 + 50]);
/** The day used up, and the next one not begun. */
const NIGHT = 20;
const DAY_MS = 24 * 60 * 60_000;

const MOMENTS = Object.freeze([
  ...HOURS.map((minutes) => clockMinutesToUtcMs(minutes, FIRST_DAY_MS)),
  clockMinutesToUtcMs(NIGHT, FIRST_DAY_MS) + DAY_MS,
]);

/** The moment to show. `used` counts the parts of the day that are gone, up to three. */
export function daySkyMs(used: number): number {
  return MOMENTS[Math.min(MOMENTS.length - 1, Math.max(0, Math.trunc(used)))] ?? FIRST_DAY_MS;
}

/** When whoever slept at home wakes up, which is when the offices open. Breakfast takes the rest. */
export const WAKING_SKY_MS = clockMinutesToUtcMs(WORK_OPENS_HOUR * 60, FIRST_DAY_MS);

/** How long the sun takes from one part of the day to the next, for who is standing under it. */
const PASSING_S = 5;
/** A clock that runs, and not a part of the day that is over. */
const RUNNING_MS = 60_000;

export interface StorySky {
  /** `null` where the real clock is right. */
  readonly nowMs: number | null;
  /** `toMs` is where the day has got to. */
  update(deltaS: number, toMs: number | null): void;
}

/** Lets the hours go by when a part of the day is used up. A new morning is there at once. */
export function createStorySky(): StorySky {
  let nowMs: number | null = null;
  let fromMs = 0;
  let headingMs = 0;
  let passed = 1;
  return {
    get nowMs() {
      return nowMs;
    },
    update(deltaS, toMs): void {
      if (toMs === null || nowMs === null || toMs < nowMs) {
        nowMs = toMs;
        headingMs = toMs ?? 0;
        passed = 1;
        return;
      }
      if (passed >= 1 && toMs - nowMs < RUNNING_MS) {
        nowMs = toMs;
        headingMs = toMs;
        return;
      }
      // A running clock that was let go of, by a tab nobody looked at or a lid that was shut, has a
      // long way to catch up, and is still running while it does.
      if (Math.abs(toMs - headingMs) >= RUNNING_MS) {
        fromMs = nowMs;
        passed = 0;
      }
      headingMs = toMs;
      if (passed >= 1) return;
      passed = Math.min(1, passed + deltaS / PASSING_S);
      const eased = passed * passed * (3 - 2 * passed);
      nowMs = passed === 1 ? toMs : fromMs + (toMs - fromMs) * eased;
    },
  };
}

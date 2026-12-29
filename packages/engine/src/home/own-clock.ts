/**
 * The clock of somebody who has slept in a city that has not.
 *
 * Online the sky is the real one. Going to bed puts the player's own clock on to the morning, and
 * from there it runs slower than the real one until that has caught up with it. The two then say
 * the same, so nothing jumps, and friends in the same city never notice.
 */

import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import type { SavedStorage } from '../gameplay/saved-places.js';

/** The hour one wakes up at. */
export const MORNING_HOUR = 8;
/** From here on one may go to bed. */
const BED_HOUR = 20;
/** Minutes of the own morning to an hour of the real night: a quarter. */
const PACE = 0.25;
const MINUTE_MS = 60_000;
const DAY_MIN = 24 * 60;
/** Longer than any night there is. Whatever says more was not written by this. */
const LONGEST_MS = DAY_MIN * MINUTE_MS;
const KEY = 'upstart.home';
const VERSION = 1;

/** A night slept: when the player lay down, and the morning they woke up in. */
export interface Night {
  readonly sleptAtMs: number;
  readonly wokeAtMs: number;
}

export const isBedtime = (clockMinutes: number): boolean =>
  clockMinutes >= BED_HOUR * 60 || clockMinutes < MORNING_HOUR * 60;

/** The next morning after a moment, by the clock in the city. */
export function morningAfter(ms: number): number {
  const minutes = utcMsToClockMinutes(ms);
  const wait = (MORNING_HOUR * 60 - minutes + DAY_MIN) % DAY_MIN;
  // To the full minute, whatever second it is now.
  return Math.floor(ms / MINUTE_MS) * MINUTE_MS + (wait === 0 ? DAY_MIN : wait) * MINUTE_MS;
}

/** What the own clock says, or `null` once the real one says the same. */
export function ownMs(night: Night | null, realMs: number): number | null {
  if (night === null || realMs < night.sleptAtMs) return null;
  const own = night.wokeAtMs + (realMs - night.sleptAtMs) * PACE;
  return realMs >= own ? null : own;
}

export interface OwnClock {
  /** The moment to show, `null` for the real one. */
  readonly nowMs: number | null;
  /** To bed: on to the next morning. */
  sleep(): void;
}

const isMoment = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

export function readNight(text: string | null): Night | null {
  try {
    const saved: unknown = JSON.parse(text ?? 'null');
    if (typeof saved !== 'object' || saved === null) return null;
    if (Reflect.get(saved, 'version') !== VERSION) return null;
    const sleptAtMs: unknown = Reflect.get(saved, 'sleptAtMs');
    const wokeAtMs: unknown = Reflect.get(saved, 'wokeAtMs');
    if (!isMoment(sleptAtMs) || !isMoment(wokeAtMs)) return null;
    const isNight = wokeAtMs > sleptAtMs && wokeAtMs - sleptAtMs <= LONGEST_MS;
    return isNight ? { sleptAtMs, wokeAtMs } : null;
  } catch {
    return null;
  }
}

export function createOwnClock(
  storage: SavedStorage | null,
  realNow: () => number = Date.now,
): OwnClock {
  let night: Night | null = null;
  try {
    night = readNight(storage?.getItem(KEY) ?? null);
  } catch {
    // Storage that may not be read is a night nobody slept.
  }
  return {
    get nowMs() {
      return ownMs(night, realNow());
    },
    sleep(): void {
      const real = realNow();
      night = { sleptAtMs: real, wokeAtMs: morningAfter(ownMs(night, real) ?? real) };
      try {
        storage?.setItem(KEY, JSON.stringify({ version: VERSION, ...night }));
      } catch {
        // Full or switched off: it lasts for this visit.
      }
    },
  };
}

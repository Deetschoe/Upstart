import { describe, expect, it } from 'vitest';

import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import { createOwnClock, isBedtime, morningAfter, ownMs, readNight } from './own-clock.js';

const HOUR = 3_600_000;
/** Half past ten in the evening in the city, in winter. */
const LATE = Date.UTC(2027, 0, 5, 6, 30);

describe('the clock of somebody who has slept', () => {
  it('wakes them at eight the next morning, whichever side of midnight they went to bed', () => {
    for (const from of [LATE, LATE + 3 * HOUR]) {
      const woke = morningAfter(from);
      expect(utcMsToClockMinutes(woke)).toBe(8 * 60);
      expect(woke - from).toBeGreaterThan(0);
      expect(woke - from).toBeLessThan(24 * HOUR);
    }
  });

  it('never goes back, and meets the real one without a jump', () => {
    let real = LATE;
    const clock = createOwnClock(null, () => real);
    expect(clock.nowMs).toBeNull();
    clock.sleep();
    let last = clock.nowMs!;
    expect(utcMsToClockMinutes(last)).toBe(8 * 60);
    let met = false;
    for (let i = 0; i < 24 * 60 && !met; i += 1) {
      real += 60_000;
      const now = clock.nowMs ?? real;
      expect(now).toBeGreaterThanOrEqual(last);
      // Never faster than the real one, up to the minute the two meet.
      expect(now - last).toBeLessThanOrEqual(60_000);
      last = now;
      met = clock.nowMs === null;
    }
    expect(met).toBe(true);
    expect(last).toBe(real);
  });

  it('is kept for the next visit, and forgotten when what was kept makes no sense', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    createOwnClock(storage, () => LATE).sleep();
    expect(createOwnClock(storage, () => LATE + HOUR).nowMs).toBe(morningAfter(LATE) + HOUR / 4);
    expect(createOwnClock(storage, () => LATE + 40 * HOUR).nowMs).toBeNull();
    for (const bad of [null, '', '{}', '{"version":1,"sleptAtMs":5,"wokeAtMs":4}', '[1]']) {
      expect(readNight(bad)).toBeNull();
    }
    // A clock of the computer that has been put back since.
    expect(ownMs({ sleptAtMs: LATE, wokeAtMs: LATE + HOUR }, LATE - 1)).toBeNull();
  });

  it('knows when it is time for bed', () => {
    expect([19 * 60 + 59, 8 * 60, 13 * 60].map(isBedtime)).toEqual([false, false, false]);
    expect([20 * 60, 23 * 60, 0, 7 * 60 + 59].map(isBedtime)).toEqual([true, true, true, true]);
  });
});

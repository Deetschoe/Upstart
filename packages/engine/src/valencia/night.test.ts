import { describe, expect, it } from 'vitest';

import { eveningOf, isHisEvening, isOutLate } from './night.js';

/** Ten in the evening in San Francisco on a summer day. */
const TEN = Date.UTC(2026, 6, 15, 5);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('the nights he is out', () => {
  it('stays one evening from dusk until he packs up', () => {
    const evening = eveningOf(TEN);
    for (const hours of [-1, 1, 1.99, 2.01, 4, 6]) {
      expect(eveningOf(TEN + hours * HOUR)).toBe(evening);
    }
    expect(eveningOf(TEN + DAY)).toBe(evening + 1);
  });

  it('is about every second one, and neither always nor never for long', () => {
    const nights = Array.from({ length: 1000 }, (_, n) => isHisEvening(eveningOf(TEN) + n));
    const share = nights.filter(Boolean).length / nights.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
    let run = 0;
    let longest = 0;
    nights.forEach((is, n) => {
      run = is === nights[n - 1] ? run + 1 : 1;
      longest = Math.max(longest, run);
    });
    expect(longest).toBeLessThan(16);
  });

  it('is between nine and four', () => {
    expect([20.9, 4, 12].map((h) => isOutLate(h * 60))).toEqual([false, false, false]);
    expect([21, 23.9, 0, 3.9].map((h) => isOutLate(h * 60))).toEqual([true, true, true, true]);
  });
});

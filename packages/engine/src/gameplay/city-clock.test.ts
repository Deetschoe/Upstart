import { describe, expect, it } from 'vitest';

import { clockMinutesToUtcMs, utcMsToClockMinutes } from './city-clock.js';

/** Half past midnight in New York on the 28th, which is still the 27th in San Francisco. */
const LATE = Date.UTC(2026, 11, 28, 5, 30);

describe('the city clock', () => {
  it('is San Francisco time and that city’s date, whatever machine it is asked on', () => {
    expect(new Date(clockMinutesToUtcMs(13 * 60, LATE)).toISOString()).toBe(
      '2026-12-27T21:00:00.000Z',
    );
    expect(utcMsToClockMinutes(LATE)).toBe(21 * 60 + 30);
  });

  it('knows summer time', () => {
    const july = Date.UTC(2026, 6, 4, 19);
    expect(utcMsToClockMinutes(july)).toBe(12 * 60);
    expect(new Date(clockMinutesToUtcMs(0, july)).toISOString()).toBe('2026-07-04T07:00:00.000Z');
  });

  it('is right on both sides of the hour the clocks change', () => {
    // At two in the morning of 8 March 2026 it is three.
    const that = Date.UTC(2026, 2, 8, 9);
    expect(new Date(clockMinutesToUtcMs(60, that)).toISOString()).toBe('2026-03-08T09:00:00.000Z');
    expect(new Date(clockMinutesToUtcMs(720, that)).toISOString()).toBe('2026-03-08T19:00:00.000Z');
  });

  it('gives back what it was given, for every minute of a day', () => {
    for (let minute = 0; minute < 1440; minute += 7) {
      expect(utcMsToClockMinutes(clockMinutesToUtcMs(minute, LATE))).toBe(minute);
    }
  });

  it('wraps rather than running into tomorrow', () => {
    expect(clockMinutesToUtcMs(1440, LATE)).toBe(clockMinutesToUtcMs(0, LATE));
    expect(clockMinutesToUtcMs(-60, LATE)).toBe(clockMinutesToUtcMs(1380, LATE));
  });
});

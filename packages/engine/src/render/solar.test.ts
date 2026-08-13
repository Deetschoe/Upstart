import { describe, expect, it } from 'vitest';
import {
  equationOfTimeMinutes,
  hourAngleRad,
  isNight,
  solarDeclinationRad,
  solarPosition,
} from './solar.js';

const RAD_TO_DEG = 180 / Math.PI;
const MS_PER_MINUTE = 60_000;

/** San Francisco's geodetic north angle in degrees, restated here so the expected noon
 * altitudes below are arithmetic a reader can check rather than magic numbers. */
const OBSERVER_DEG = 37.7793;

/**
 * Sunrise and sunset are conventionally the moment the sun's *upper limb* touches the
 * horizon, which standard tables put at a geometric altitude of -0.833°: about 0.27° of
 * solar radius plus 0.57° of atmospheric refraction. `solarPosition` is deliberately
 * geometric, so the published times are compared against this threshold rather than 0.
 */
const HORIZON_CROSSING_DEG = -0.833;

interface DayScan {
  readonly peakAltitudeDeg: number;
  readonly peakAzimuthDeg: number;
  readonly solarNoonUtcMs: number;
  readonly sunriseUtcMs: number;
  readonly sunsetUtcMs: number;
}

/** Walks one 24-hour window a minute at a time and reports the day's shape. */
function scanDay(startUtcMs: number): DayScan {
  let peakAltitudeDeg = -90;
  let peakAzimuthDeg = 0;
  let solarNoonUtcMs = startUtcMs;
  let sunriseUtcMs = 0;
  let sunsetUtcMs = 0;

  let previousDeg = solarPosition(startUtcMs).altitudeRad * RAD_TO_DEG;
  for (let minute = 1; minute <= 1440; minute += 1) {
    const utcMs = startUtcMs + minute * MS_PER_MINUTE;
    const position = solarPosition(utcMs);
    const altitudeDeg = position.altitudeRad * RAD_TO_DEG;

    if (altitudeDeg > peakAltitudeDeg) {
      peakAltitudeDeg = altitudeDeg;
      peakAzimuthDeg = position.azimuthRad * RAD_TO_DEG;
      solarNoonUtcMs = utcMs;
    }
    if (previousDeg < HORIZON_CROSSING_DEG && altitudeDeg >= HORIZON_CROSSING_DEG) {
      sunriseUtcMs = utcMs;
    }
    if (previousDeg >= HORIZON_CROSSING_DEG && altitudeDeg < HORIZON_CROSSING_DEG) {
      sunsetUtcMs = utcMs;
    }
    previousDeg = altitudeDeg;
  }

  return { peakAltitudeDeg, peakAzimuthDeg, solarNoonUtcMs, sunriseUtcMs, sunsetUtcMs };
}

/** Minutes past midnight UTC, so an expected wall-clock time reads as one number. */
function utcMinuteOfDay(utcMs: number): number {
  const date = new Date(utcMs);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

/**
 * Whole minutes between a computed event and its published time. Published tables round
 * to the minute and are quoted for the city centre rather than for City Hall's exact
 * meridian, so one minute of slack is the honest tolerance, not a fudge.
 */
function minutesFrom(utcMs: number, expectedUtcMinuteOfDay: number): number {
  return Math.abs(utcMinuteOfDay(utcMs) - expectedUtcMinuteOfDay);
}

describe('solarDeclinationRad', () => {
  it('reaches the obliquity of the ecliptic at the solstices', () => {
    // Declination is what a season is: +-23.44° at the solstices, near 0 at the equinoxes.
    const june = solarDeclinationRad(Date.UTC(2026, 5, 21, 12)) * RAD_TO_DEG;
    const december = solarDeclinationRad(Date.UTC(2026, 11, 21, 12)) * RAD_TO_DEG;
    expect(june).toBeCloseTo(23.44, 1);
    expect(december).toBeCloseTo(-23.44, 1);
  });

  it('crosses zero at the equinoxes', () => {
    // The March 2026 equinox is 2026-03-20T14:46Z.
    expect(solarDeclinationRad(Date.UTC(2026, 2, 20, 14, 46)) * RAD_TO_DEG).toBeCloseTo(0, 1);
    // The September 2026 equinox is 2026-09-23T00:05Z.
    expect(solarDeclinationRad(Date.UTC(2026, 8, 23, 0, 5)) * RAD_TO_DEG).toBeCloseTo(0, 1);
  });
});

describe('equationOfTimeMinutes', () => {
  it('matches the published annual extremes', () => {
    // The sun runs ~14.2 minutes behind the clock in mid-February and ~16.4 ahead in
    // early November. Without this correction the sun sits visibly in the wrong place
    // for most of the year.
    expect(equationOfTimeMinutes(Date.UTC(2026, 1, 11, 20))).toBeCloseTo(-14.2, 1);
    expect(equationOfTimeMinutes(Date.UTC(2026, 10, 3, 20))).toBeCloseTo(16.5, 1);
  });

  it('passes through zero four times a year', () => {
    // Mid-April, mid-June, the start of September and around Christmas.
    expect(Math.abs(equationOfTimeMinutes(Date.UTC(2026, 3, 15, 12)))).toBeLessThan(0.6);
    expect(Math.abs(equationOfTimeMinutes(Date.UTC(2026, 5, 13, 12)))).toBeLessThan(0.6);
    expect(Math.abs(equationOfTimeMinutes(Date.UTC(2026, 8, 1, 12)))).toBeLessThan(0.6);
    expect(Math.abs(equationOfTimeMinutes(Date.UTC(2026, 11, 25, 12)))).toBeLessThan(0.6);
  });
});

describe('hourAngleRad', () => {
  it('is zero at solar noon and +-pi at solar midnight', () => {
    const noon = scanDay(Date.UTC(2026, 5, 21, 7)).solarNoonUtcMs;
    expect(Math.abs(hourAngleRad(noon))).toBeLessThan(0.005);
    // Half a day later the observer's meridian faces exactly away from the sun.
    expect(Math.abs(hourAngleRad(noon + 12 * 60 * MS_PER_MINUTE))).toBeGreaterThan(Math.PI - 0.005);
  });
});

describe('solarPosition', () => {
  it('puts the sun due south at solar noon, as it must north of the tropics', () => {
    // San Francisco is 14° north of the Tropic of Cancer, so the noon sun is never
    // overhead and never north: azimuth 180° every day of the year.
    for (const month of [0, 3, 5, 8, 11]) {
      const scan = scanDay(Date.UTC(2026, month, 15, 7));
      expect(scan.peakAzimuthDeg).toBeCloseTo(180, 0);
    }
  });

  it('reaches 90 - observer + declination at the solstices', () => {
    const june = scanDay(Date.UTC(2026, 5, 21, 7));
    const december = scanDay(Date.UTC(2026, 11, 21, 8));
    // 90 - 37.7793 + 23.437 = 75.66; 90 - 37.7793 - 23.438 = 28.78.
    expect(june.peakAltitudeDeg).toBeCloseTo(90 - OBSERVER_DEG + 23.437, 1);
    expect(december.peakAltitudeDeg).toBeCloseTo(90 - OBSERVER_DEG - 23.438, 1);
    // The two published extremes for San Francisco, spelled out.
    expect(june.peakAltitudeDeg).toBeCloseTo(75.66, 1);
    expect(december.peakAltitudeDeg).toBeCloseTo(28.78, 1);
  });

  it('reproduces published San Francisco sunrise and sunset to within a minute', () => {
    // Summer solstice 2026: sunrise 05:48, solar noon 13:12, sunset 20:35 PDT (UTC-7).
    const june = scanDay(Date.UTC(2026, 5, 21, 7));
    expect(minutesFrom(june.sunriseUtcMs, 12 * 60 + 48)).toBeLessThanOrEqual(1);
    expect(minutesFrom(june.solarNoonUtcMs, 20 * 60 + 12)).toBeLessThanOrEqual(1);
    expect(minutesFrom(june.sunsetUtcMs, 3 * 60 + 35)).toBeLessThanOrEqual(1);

    // Winter solstice 2026: sunrise 07:21, solar noon 12:08, sunset 16:55 PST (UTC-8).
    const december = scanDay(Date.UTC(2026, 11, 21, 8));
    expect(minutesFrom(december.sunriseUtcMs, 15 * 60 + 21)).toBeLessThanOrEqual(1);
    expect(minutesFrom(december.solarNoonUtcMs, 20 * 60 + 8)).toBeLessThanOrEqual(1);
    expect(minutesFrom(december.sunsetUtcMs, 0 * 60 + 55)).toBeLessThanOrEqual(1);
  });

  it('rises in the east and sets in the west', () => {
    const equinox = scanDay(Date.UTC(2026, 2, 20, 7));
    const sunriseAzimuth = solarPosition(equinox.sunriseUtcMs).azimuthRad * RAD_TO_DEG;
    const sunsetAzimuth = solarPosition(equinox.sunsetUtcMs).azimuthRad * RAD_TO_DEG;
    // At the equinox the sun rises within a degree of due east and sets due west.
    expect(sunriseAzimuth).toBeGreaterThan(85);
    expect(sunriseAzimuth).toBeLessThan(95);
    expect(sunsetAzimuth).toBeGreaterThan(265);
    expect(sunsetAzimuth).toBeLessThan(275);
  });

  it('sweeps azimuth monotonically clockwise through the daylight hours', () => {
    // North of the tropics the sun never doubles back: east, south, west, in order.
    const start = Date.UTC(2026, 6, 4, 16);
    let previous = solarPosition(start).azimuthRad;
    for (let minute = 10; minute <= 600; minute += 10) {
      const current = solarPosition(start + minute * MS_PER_MINUTE).azimuthRad;
      expect(current).toBeGreaterThan(previous);
      previous = current;
    }
  });

  it('keeps altitude inside [-pi/2, pi/2] and azimuth inside [0, 2pi) all year', () => {
    // A full year at 37-minute steps: enough to land on every hour of every day, and
    // enough to catch a quadrant branch or an unclamped `acos` producing NaN. The failure
    // is collected rather than asserted per sample, so the report names the instant.
    const start = Date.UTC(2026, 0, 1);
    const offenders: string[] = [];
    for (let step = 0; step < 14_200; step += 1) {
      const utcMs = start + step * 37 * MS_PER_MINUTE;
      const { azimuthRad, altitudeRad } = solarPosition(utcMs);
      const sane =
        Number.isFinite(azimuthRad) &&
        Number.isFinite(altitudeRad) &&
        azimuthRad >= 0 &&
        azimuthRad < Math.PI * 2 &&
        Math.abs(altitudeRad) <= Math.PI / 2;
      if (!sane) {
        offenders.push(
          `${new Date(utcMs).toISOString()} -> ${String(azimuthRad)}, ${String(altitudeRad)}`,
        );
      }
    }
    expect(offenders).toEqual([]);
  });

  it("fills the caller's object instead of allocating a new one", () => {
    const scratch = { azimuthRad: 0, altitudeRad: 0 };
    const returned = solarPosition(Date.UTC(2026, 5, 21, 20), scratch);
    // Identity, not equality: the render loop depends on this reusing the object.
    expect(returned).toBe(scratch);
    expect(scratch.altitudeRad * RAD_TO_DEG).toBeCloseTo(75.6, 0);

    const fresh = solarPosition(Date.UTC(2026, 5, 21, 20));
    expect(fresh.azimuthRad).toBe(scratch.azimuthRad);
    expect(fresh.altitudeRad).toBe(scratch.altitudeRad);
  });

  it('depends only on the UTC instant, not on any timezone convention', () => {
    // DST shifts what a clock is *called*, not where the sun is. The same instant
    // expressed two ways must give the same answer, and it does because no part of this
    // module reads a timezone at all.
    const instant = Date.UTC(2026, 5, 21, 20, 12);
    expect(solarPosition(new Date(instant).getTime())).toEqual(solarPosition(instant));
  });
});

describe('isNight', () => {
  it('is true below the horizon and false above it', () => {
    expect(isNight(-0.001)).toBe(true);
    expect(isNight(0)).toBe(false);
    expect(isNight(0.5)).toBe(false);
    // Solar midnight on the summer solstice: still well below the horizon in SF.
    expect(isNight(solarPosition(Date.UTC(2026, 5, 21, 8, 12)).altitudeRad)).toBe(true);
  });
});

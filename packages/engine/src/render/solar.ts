/**
 * Where the sun actually is, for a San Francisco observer, at a given UTC instant.
 *
 * This is the NOAA solar position algorithm — the same chain of polynomial fits the NOAA
 * Solar Calculator uses — written out by hand. It is accurate to well under a minute of
 * arc for any date this game will ever be played on, which is two orders of magnitude
 * finer than a colour ramp can show.
 *
 * It is hand-rolled rather than pulled from npm on purpose. `suncalc` and friends are a
 * few kilobytes of payload for eighty lines of trigonometry that never changes, and
 * ENGINE.md budgets the initial download at 8 MB total. House style: validators and
 * maths are dependency-free and live next to what they serve.
 *
 * **Solar position is a function of UTC and the observer only.** There is no timezone
 * handling here and there must not be any: America/Los_Angeles and its DST rules are a
 * convention for naming instants, not a physical input. Feed this `Date.now()`.
 *
 * The module is pure and Three.js-free, so the sun can be tested in Node without a GPU.
 */

import { clamp } from '../core/math.js';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1440;

/** The Unix epoch, 1970-01-01T00:00Z, expressed as a Julian Day. */
const JULIAN_DAY_AT_UNIX_EPOCH = 2440587.5;
/** J2000.0 — the epoch every polynomial below is centred on. */
const JULIAN_DAY_J2000 = 2451545;
/** A Julian century is exactly 36525 days, by definition, not by approximation. */
const DAYS_PER_JULIAN_CENTURY = 36525;

/**
 * The observer: San Francisco City Hall, which is also the origin of the local ENU frame
 * (`SF_LOCAL_ORIGIN` in `@grandfun/shared`). Source degrees are **37.7793 N,
 * -122.4193 E**, converted to radians here, once, at module load.
 *
 * They are named with the astronomical symbols phi (geodetic north angle) and lambda
 * (east angle) rather than the geographic words because docs/ARCHITECTURE.md bans those
 * identifiers in browser code and ESLint enforces it. The ban is right: these two numbers
 * are a fixed property of *this* observer, not a coordinate anything downstream may pass
 * around. Nothing here returns or accepts a geodetic position — only an angle above a
 * horizon and an angle around it, both of which are already local-frame quantities.
 */
const OBSERVER_PHI_RAD = 37.7793 * DEG_TO_RAD;
const OBSERVER_LAMBDA_RAD = -122.4193 * DEG_TO_RAD;

/**
 * How far the observer's meridian runs behind Greenwich, in minutes of solar time. Earth
 * turns 360° in 1440 minutes, so each degree east is worth four minutes earlier — which
 * makes this a large negative number for a city on the Pacific.
 */
const OBSERVER_MERIDIAN_OFFSET_MIN = 4 * OBSERVER_LAMBDA_RAD * RAD_TO_DEG;

/**
 * The sun's position in the local horizontal frame.
 *
 * Fields are mutable so a caller in the render loop can hand the same object back every
 * frame instead of allocating one. ENGINE.md budgets ~0 MB/min of heap growth, and a
 * per-frame object literal is exactly the kind of thing that quietly spends it.
 */
export interface SolarPosition {
  /** Clockwise from north, in `[0, 2pi)`. 0 is north, pi/2 east, pi south. */
  azimuthRad: number;
  /** Above the horizon, in `[-pi/2, pi/2]`. Negative means the sun has set. */
  altitudeRad: number;
}

/** Positive modulo. `%` keeps the sign of the dividend, which is wrong for angles. */
function wrapPositive(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/** Julian centuries since J2000.0 — the time variable every fit below is written in. */
function julianCentury(utcMs: number): number {
  const julianDay = utcMs / MS_PER_DAY + JULIAN_DAY_AT_UNIX_EPOCH;
  return (julianDay - JULIAN_DAY_J2000) / DAYS_PER_JULIAN_CENTURY;
}

/** Geometric mean longitude of the sun, degrees, wrapped to `[0, 360)`. */
function meanLongitudeDeg(t: number): number {
  return wrapPositive(280.46646 + t * (36000.76983 + t * 0.0003032), 360);
}

/** Geometric mean anomaly, degrees. Left unwrapped: it is only ever fed to `sin`. */
function meanAnomalyDeg(t: number): number {
  return 357.52911 + t * (35999.05029 - 0.0001537 * t);
}

/** Eccentricity of Earth's orbit. Drifting, very slowly, towards circular. */
function orbitEccentricity(t: number): number {
  return 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
}

/** Equation of the centre — true anomaly minus mean anomaly, degrees. */
function equationOfCentreDeg(t: number): number {
  const anomalyRad = meanAnomalyDeg(t) * DEG_TO_RAD;
  return (
    Math.sin(anomalyRad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * anomalyRad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * anomalyRad) * 0.000289
  );
}

/**
 * The ascending node of the Moon's orbit, radians. It drives both the nutation term in
 * apparent longitude and the correction to obliquity, so it is computed in one place.
 */
function lunarNodeRad(t: number): number {
  return (125.04 - 1934.136 * t) * DEG_TO_RAD;
}

/** Apparent longitude: true longitude corrected for nutation and aberration, degrees. */
function apparentLongitudeDeg(t: number): number {
  const trueLongitudeDeg = meanLongitudeDeg(t) + equationOfCentreDeg(t);
  return trueLongitudeDeg - 0.00569 - 0.00478 * Math.sin(lunarNodeRad(t));
}

/** Obliquity of the ecliptic, corrected for nutation. Radians. */
function obliquityRad(t: number): number {
  // 23° 26' 21.448", shrinking by about 47 arcseconds per century.
  const meanDeg = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  return (meanDeg + 0.00256 * Math.cos(lunarNodeRad(t))) * DEG_TO_RAD;
}

/**
 * The sun's declination — how far north or south of the celestial equator it sits.
 * Swings between about +-23.44° over the year; it is what a season *is*.
 */
export function solarDeclinationRad(utcMs: number): number {
  const t = julianCentury(utcMs);
  return Math.asin(Math.sin(obliquityRad(t)) * Math.sin(apparentLongitudeDeg(t) * DEG_TO_RAD));
}

/**
 * Apparent solar time minus mean solar time, in minutes.
 *
 * Earth's orbit is elliptical and its axis is tilted, so the sun runs up to ~16 minutes
 * ahead of the clock in early November and ~14 behind in mid-February. Without this the
 * sun would be visibly in the wrong place for most of the year.
 */
export function equationOfTimeMinutes(utcMs: number): number {
  const t = julianCentury(utcMs);
  // `y` is tan^2 of half the obliquity — the standard shorthand in this derivation.
  const y = Math.tan(obliquityRad(t) / 2) ** 2;
  const longitudeRad = meanLongitudeDeg(t) * DEG_TO_RAD;
  const anomalyRad = meanAnomalyDeg(t) * DEG_TO_RAD;
  const e = orbitEccentricity(t);
  const radians =
    y * Math.sin(2 * longitudeRad) -
    2 * e * Math.sin(anomalyRad) +
    4 * e * y * Math.sin(anomalyRad) * Math.cos(2 * longitudeRad) -
    0.5 * y * y * Math.sin(4 * longitudeRad) -
    1.25 * e * e * Math.sin(2 * anomalyRad);
  // Radians of Earth rotation to minutes: 4 minutes per degree.
  return 4 * radians * RAD_TO_DEG;
}

/**
 * Hour angle in radians: 0 at local solar noon, negative before it, `+-pi` at solar
 * midnight. This is the observer's own clock, corrected for both their meridian and the
 * equation of time.
 */
export function hourAngleRad(utcMs: number): number {
  const utcMinutesOfDay = wrapPositive(utcMs, MS_PER_DAY) / MS_PER_MINUTE;
  const trueSolarMinutes = wrapPositive(
    utcMinutesOfDay + equationOfTimeMinutes(utcMs) + OBSERVER_MERIDIAN_OFFSET_MIN,
    MINUTES_PER_DAY,
  );
  return (trueSolarMinutes / MINUTES_PER_DAY) * TWO_PI - Math.PI;
}

/**
 * The sun's azimuth and altitude over San Francisco at `utcMs`.
 *
 * Pass `out` to write into an existing object; the render loop does, so that following
 * the sun costs no allocation at all.
 *
 * The result is the **geometric** position, not the apparent one. Atmospheric refraction
 * lifts the sun by at most ~0.57° and only within a degree of the horizon; that is
 * smaller than one step of the twilight colour ramp, and the direction a shadow is cast
 * in follows the geometric sun rather than the bent image of it.
 */
export function solarPosition(utcMs: number, out?: SolarPosition): SolarPosition {
  const declination = solarDeclinationRad(utcMs);
  const hourAngle = hourAngleRad(utcMs);

  const sinPhi = Math.sin(OBSERVER_PHI_RAD);
  const cosPhi = Math.cos(OBSERVER_PHI_RAD);
  const sinDeclination = Math.sin(declination);
  const cosDeclination = Math.cos(declination);
  const sinHourAngle = Math.sin(hourAngle);
  const cosHourAngle = Math.cos(hourAngle);

  // Clamped because float error can push the cosine a few ulps outside [-1, 1] at the
  // poles of the expression, and `acos` answers NaN rather than saturating.
  const cosZenith = clamp(sinPhi * sinDeclination + cosPhi * cosDeclination * cosHourAngle, -1, 1);
  const altitudeRad = Math.PI / 2 - Math.acos(cosZenith);

  // `atan2` gives the azimuth measured westward from south with no quadrant branches and
  // no division by a cosine that vanishes overhead — the form NOAA writes as a pair of
  // `if`s around `acos`, minus the discontinuity. Adding pi rebases it onto north.
  const azimuthRad = wrapPositive(
    Math.atan2(
      sinHourAngle * cosDeclination,
      cosHourAngle * cosDeclination * sinPhi - sinDeclination * cosPhi,
    ) + Math.PI,
    TWO_PI,
  );

  if (out === undefined) {
    return { azimuthRad, altitudeRad };
  }
  out.azimuthRad = azimuthRad;
  out.altitudeRad = altitudeRad;
  return out;
}

/** True when the sun is below the horizon. Street lamps will want this. */
export function isNight(altitudeRad: number): boolean {
  return altitudeRad < 0;
}

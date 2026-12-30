/**
 * The walking bridge over the freeway between San Bruno Avenue and Utah Street, in numbers.
 *
 * The lines are OpenStreetMap's (© OpenStreetMap contributors, ODbL): the middle of US-101, the
 * bridge with the round ramp at its western foot, the walls beside the road. The heights of the
 * road are from the city's own survey from the air. Everything that is seen, stood on or run into
 * here is laid from this file, so that no two of them can disagree.
 *
 * Small enough to be there from the start. What is drawn is `./near-crossing.ts`.
 */

import type { StreetMap } from '../traffic/streets.js';

/** Where the bridge crosses the middle of the road. */
export const SITE = Object.freeze({ x: 1180.5, z: 1862.3 });

/** The middle of the freeway, north to south: east, south. */
const AXIS: readonly (readonly [x: number, z: number])[] = Object.freeze([
  [1247, 1600], [1246, 1620], [1244.7, 1640], [1243.1, 1660], [1240.8, 1680], [1237.9, 1700],
  [1233.9, 1720], [1229, 1740], [1223, 1760], [1216.2, 1780], [1208.3, 1800], [1199.3, 1820],
  [1189.7, 1840], [1179.8, 1860], [1169.8, 1880], [1160, 1900], [1150.8, 1920], [1142.8, 1940],
  [1136.1, 1960], [1130.9, 1980], [1126.9, 2000], [1124.5, 2020], [1123.4, 2040], [1123.5, 2060],
  [1125, 2080], [1127.7, 2100], [1131.8, 2120], [1137.4, 2140], [1144.5, 2160], [1153.2, 2180],
  [1163.7, 2200], [1176.2, 2220], [1191, 2240], [1208.4, 2260], [1228.1, 2280], [1249.5, 2300],
  [1271.8, 2320], [1293.7, 2340], [1313.7, 2360], [1331.7, 2380], [1347.3, 2400], [1360.3, 2420],
  [1371.2, 2440], [1380.4, 2460], [1387.8, 2480], [1393.7, 2500], [1398.3, 2520], [1401.7, 2540],
  [1404.3, 2560], [1406.3, 2580], [1407.8, 2600], [1410.4, 2640], [1413.4, 2680], [1416, 2712],
] as const); // prettier-ignore

/** Between two cross sections, which is also how long a joint in the concrete lasts. */
export const STEP_M = 4.88;

/** One cross section: where, and which way the road goes there, as a unit vector. */
export interface Station {
  readonly x: number;
  readonly z: number;
  /** Down the road, southwards. */
  readonly tx: number;
  readonly tz: number;
}

function catmull(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  );
}

function laidOut(): readonly Station[] {
  const fine: [number, number][] = [];
  for (let i = 0; i + 1 < AXIS.length; i += 1) {
    const at = (k: number): readonly [number, number] =>
      AXIS[Math.min(AXIS.length - 1, Math.max(0, k))] ?? [0, 0];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let n = 0; n < 20; n += 1) {
      const t = n / 20;
      fine.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]);
    }
  }
  const even: [number, number][] = [];
  let left = 0;
  fine.forEach(([x, z], i) => {
    const [px, pz] = fine[i - 1] ?? [x, z];
    const long = Math.hypot(x - px, z - pz);
    while (left <= long) {
      const t = long === 0 ? 0 : left / long;
      even.push([px + (x - px) * t, pz + (z - pz) * t]);
      left += STEP_M;
    }
    left -= long;
  });
  return even.map(([x, z], i) => {
    const [ax, az] = even[Math.max(0, i - 1)] ?? [x, z];
    const [bx, bz] = even[Math.min(even.length - 1, i + 1)] ?? [x, z];
    const long = Math.hypot(bx - ax, bz - az) || 1;
    return { x, z, tx: (bx - ax) / long, tz: (bz - az) / long };
  });
}

export const STATIONS: readonly Station[] = Object.freeze(laidOut());

/** A place on the freeway: down the road in cross sections, and east of its middle in metres. */
export interface OnRoad {
  s: number;
  u: number;
}

const clamp = (value: number, from: number, to: number): number =>
  Math.min(to, Math.max(from, value));

/** Where on the road that is, `null` past either end. */
export function locate(x: number, z: number, out: OnRoad): OnRoad | null {
  const last = STATIONS.length - 2;
  // It runs south all the way and bends little, so the sections in order of `z` are nearly those
  // in order of place, and a few steps from the first guess find the right one.
  let i = clamp(Math.floor((z - 1600) / STEP_M), 0, last);
  for (let tries = 0; tries < 200; tries += 1) {
    const [a, b] = [STATIONS[i], STATIONS[i + 1]];
    if (a === undefined || b === undefined) return null;
    const before = (x - a.x) * a.tx + (z - a.z) * a.tz;
    const after = (x - b.x) * b.tx + (z - b.z) * b.tz;
    if (before < 0) {
      if (i === 0) return null;
      i -= 1;
      if (tries > 190) return null;
      continue;
    }
    if (after > 0) {
      if (i === last) return null;
      i += 1;
      continue;
    }
    const t = before - after < 1e-6 ? 0 : before / (before - after);
    const [tx, tz] = [a.tx + (b.tx - a.tx) * t, a.tz + (b.tz - a.tz) * t];
    const [mx, mz] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
    out.s = i + t;
    out.u = ((x - mx) * tz - (z - mz) * tx) / (Math.hypot(tx, tz) || 1);
    return out;
  }
  return null;
}

/** The world at a place on the road. */
export function placeAt(s: number, u: number): readonly [x: number, z: number] {
  const i = clamp(Math.floor(s), 0, STATIONS.length - 2);
  const t = s - i;
  const a = STATIONS[i];
  const b = STATIONS[i + 1];
  if (a === undefined || b === undefined) return [0, 0];
  return [
    a.x + a.tz * u + (b.x + b.tz * u - a.x - a.tz * u) * t,
    a.z - a.tx * u + (b.z - b.tx * u - a.z + a.tx * u) * t,
  ];
}

/** The way the road goes there, for somebody going south. */
export function headingAt(s: number): number {
  const a = STATIONS[clamp(Math.floor(s), 0, STATIONS.length - 1)];
  const b = STATIONS[clamp(Math.floor(s) + 1, 0, STATIONS.length - 1)];
  if (a === undefined || b === undefined) return 0;
  const t = s - Math.floor(s);
  return Math.atan2(a.tx + (b.tx - a.tx) * t, a.tz + (b.tz - a.tz) * t);
}

/** Straight between the rows of a table, the first column of which is a `z`. */
export function between(rows: readonly (readonly number[])[], z: number, column = 1): number {
  const first = rows[0];
  if (first === undefined || z <= (first[0] ?? 0)) return first?.[column] ?? 0;
  for (let i = 1; i < rows.length; i += 1) {
    const [a, b] = [rows[i - 1], rows[i]];
    const [za = 0, zb = 0] = [a?.[0], b?.[0]];
    if (z <= zb) {
      const t = (z - za) / (zb - za || 1);
      return (a?.[column] ?? 0) * (1 - t) + (b?.[column] ?? 0) * t;
    }
  }
  return rows[rows.length - 1]?.[column] ?? 0;
}

/**
 * How far the ground is laid anew to both sides of the middle: `z`, west, east. In the cutting up
 * to the pavement of Utah Street and nearly to that of San Bruno Avenue; beyond it only the road.
 */
const REACH: readonly (readonly [number, number, number])[] = Object.freeze([
  [1640, -19.6, 19.6], [1700, -19.6, 19.6], [1728, -20.5, 24], [1740, -23, 29.5], [1760, -28, 31.5],
  [1785, -33, 34], [1812, -36.5, 33], [1830, -37.5, 29], [1842, -37.5, 27.5], [1854, -36, 29],
  [1866, -31, 32], [1885, -25, 35], [1905, -28, 38], [1950, -28, 37], [1980, -25, 32], [2010, -20, 24],
  [2040, -19.6, 19.6], [2130, -18.8, 18.8],
] as const); // prettier-ignore

/** The first and the last cross section of the stretch that is laid anew. */
export const LAID = Object.freeze({
  from: STATIONS.findIndex(({ z }) => z >= 1640),
  to: STATIONS.findIndex(({ z }) => z >= 2130),
});
export const westAt = (z: number): number => between(REACH, z, 1);
export const eastAt = (z: number): number => between(REACH, z, 2);

/** Both ends of a cross section of what is laid, west first. */
export function endsOf(i: number): readonly [number, number, number, number] {
  const { z } = STATIONS[i] ?? { z: 0 };
  return [...placeAt(i, westAt(z)), ...placeAt(i, eastAt(z))];
}

const EDGES: readonly (readonly [number, number])[] = STATIONS.map(({ z }) => [westAt(z), eastAt(z)]); // prettier-ignore

/** Whether the ground at a place on the road is laid by this. */
export function isLaid({ s, u }: Readonly<OnRoad>): boolean {
  if (s < LAID.from || s > LAID.to) return false;
  const i = Math.floor(s);
  const [a, b] = [EDGES[i], EDGES[i + 1] ?? EDGES[i]];
  if (a === undefined || b === undefined) return false;
  const t = s - i;
  return u >= a[0] + (b[0] - a[0]) * t && u <= a[1] + (b[1] - a[1]) * t;
}

/** The concrete: both carriageways with their shoulders, and what parts them. */
export const ROAD = Object.freeze({
  west: -19.2,
  east: 18.5,
  /** From the middle to the near edge of the first lane, and the width of each of the four. */
  laneFrom: 1.9,
  laneM: 3.5,
  lanes: 4,
  barrierHalfM: 0.3,
  barrierHighM: 0.86,
});

/** Exit 433A, which climbs away north of the bridge: `z` and its middle. */
const RAMP: readonly (readonly [number, number])[] = Object.freeze([
  [1738, 25.8], [1746, 24.2], [1756, 22.7], [1775, 21.4], [1800, 20.7], [1825, 20.3], [1838, 18.6],
  [1856, 15.2],
] as const); // prettier-ignore
export const RAMP_HALF_M = 2.35;
export const RAMP_Z = Object.freeze({ from: 1738, to: 1856 });
export const rampAt = (z: number): number => between(RAMP, z);

/**
 * The bridge from the pavement of Utah Street up the round ramp and across to San Bruno Avenue:
 * east, south. The circle is OpenStreetMap's, a little rounder than its corners.
 */
const TURN = Object.freeze({ x: 1156.4, z: 1842.9, r: 6.05 });
export interface WayPoint {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  /** Metres from its beginning in the west. */
  readonly s: number;
  readonly headingRad: number;
}

/** `s` in metres and the height of the floor. The road is ten parts under it at the middle. */
const FLOOR: readonly (readonly [number, number])[] = Object.freeze([
  [0, 31.1], [11, 32.08], [14, 32.44], [18, 32.95], [21, 33.24], [66, 39.55],
  [72, 39.86], [97, 40.32], [114, 40.24], [117, 40.68], [120, 41.06], [123, 41.45], [126, 41.76],
  [129, 41.84],
] as const); // prettier-ignore

/** Metres along the way where the steel begins and ends. */
export const SPAN = Object.freeze({ from: 64, to: 112 });
/** It begins behind the pavement of Utah Street, so many metres along. */
export const FOOT_S = 11;
/** Where there is a railing. Before and after it one is on the ground. */
export const RAIL = Object.freeze({ from: 19, to: 119 });
/** From the middle of the floor to the railing, and to the edge of the slab. */
export const WAY_HALF_M = 1.42;
export const SLAB_HALF_M = 1.66;

function way(): readonly WayPoint[] {
  const line: [number, number][] = [
    [1138.9, 1859.2],
    [1147.6, 1854.8],
    [1153.2, 1851.7],
  ];
  // Round from the south by the east and the north, seven eighths of the way and a bit.
  for (let n = 0; n <= 32; n += 1) {
    const turn = 0.32 + (n / 32) * (Math.PI * 2 - 0.72);
    line.push([TURN.x + Math.sin(turn) * TURN.r, TURN.z + Math.cos(turn) * TURN.r]);
  }
  line.push([1156, 1849.75], [1160.9, 1852.2], [1204.9, 1874.7], [1213.9, 1879.5], [1217.2, 1881.1], [1219.4, 1881.5]); // prettier-ignore
  let points: readonly [number, number][] = line;
  for (let round = 0; round < 2; round += 1) {
    const next: [number, number][] = [points[0] ?? [0, 0]];
    for (let i = 0; i + 1 < points.length; i += 1) {
      const a = points[i] ?? [0, 0];
      const b = points[i + 1] ?? a;
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    next.push(points[points.length - 1] ?? [0, 0]);
    points = next;
  }
  const even: { x: number; z: number; s: number }[] = [];
  let [s, due] = [0, 0];
  points.forEach(([x, z], i) => {
    const [px, pz] = points[i - 1] ?? [x, z];
    const long = Math.hypot(x - px, z - pz);
    while (due <= s + long + 1e-9) {
      const t = long === 0 ? 0 : (due - s) / long;
      even.push({ x: px + (x - px) * t, z: pz + (z - pz) * t, s: due });
      due += 1;
    }
    s += long;
  });
  return even.map((at, i) => {
    const [a, b] = [even[Math.max(0, i - 1)] ?? at, even[Math.min(even.length - 1, i + 1)] ?? at];
    return { ...at, y: between(FLOOR, at.s), headingRad: Math.atan2(b.x - a.x, b.z - a.z) };
  });
}

/** One of them every metre. */
export const WAY: readonly WayPoint[] = Object.freeze(way());
export const WAY_LONG_M = WAY.length - 1;
/** No part of the bridge is outside of this. */
export const WAY_BOX = Object.freeze({
  minX: Math.min(...WAY.map((at) => at.x)) - 2,
  maxX: Math.max(...WAY.map((at) => at.x)) + 2,
  minZ: Math.min(...WAY.map((at) => at.z)) - 2,
  maxZ: Math.max(...WAY.map((at) => at.z)) + 2,
});

/** Along the way at so many metres, `off` to the right of somebody walking east. */
export function onWay(s: number, off = 0): { x: number; y: number; z: number; headingRad: number } {
  const i = clamp(Math.floor(s), 0, WAY.length - 2);
  const t = clamp(s - i, 0, 1);
  const a = WAY[i] ?? { x: 0, y: 0, z: 0, headingRad: 0 };
  const b = WAY[i + 1] ?? a;
  let turn = b.headingRad - a.headingRad;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  const headingRad = a.headingRad + turn * t;
  return {
    x: a.x + (b.x - a.x) * t - Math.cos(headingRad) * off,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t + Math.sin(headingRad) * off,
    headingRad,
  };
}

const asked: OnRoad = { s: 0, u: 0 };

/** The eight lanes and their shoulders, where the way may well be overhead. No place for walkers. */
export function onFreeway(x: number, z: number): boolean {
  if (Math.abs(x - SITE.x) > 160 || Math.abs(z - SITE.z) > 320) return false;
  const at = locate(x, z, asked);
  return at !== null && isLaid(at) && at.u > ROAD.west - 0.5 && at.u < ROAD.east + 0.5;
}

/** Metres from a place to the middle of the bridge or of its ramp. */
export function awayFromWay(x: number, z: number): number {
  let least = Infinity;
  for (const at of WAY.slice(FOOT_S)) least = Math.min(least, Math.hypot(at.x - x, at.z - z));
  return least;
}

/** A floor of the bridge at a place: how high, and how far along. */
export interface Floor {
  y: number;
  s: number;
  off: number;
}

/** Up here one is on it, from below it is not reached. */
const STEP_UP_M = 1.3;

/**
 * The highest floor of the bridge at a place that somebody at height `y` can be on. The ramp goes
 * round over its own foot, so there may be two. `null` beside it, and for whoever is under it.
 */
export function floorAt(x: number, z: number, y: number, out: Floor): Floor | null {
  if (x < WAY_BOX.minX || x > WAY_BOX.maxX || z < WAY_BOX.minZ || z > WAY_BOX.maxZ) return null;
  let found = false;
  let bestOff = Infinity;
  for (let i = FOOT_S; i + 1 < WAY.length; i += 1) {
    const [a, b] = [WAY[i], WAY[i + 1]];
    if (a === undefined || b === undefined) break;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = dx * dx + dz * dz;
    const along = ((x - a.x) * dx + (z - a.z) * dz) / long;
    if (along < -0.3 || along > 1.3) continue;
    const t = clamp(along, 0, 1);
    const off = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (off > SLAB_HALF_M) continue;
    const floor = a.y + (b.y - a.y) * t;
    if (floor > y + STEP_UP_M) continue;
    // Of one and the same floor the nearest stretch counts, of two floors the upper one.
    const isOther = !found || Math.abs(a.s + t - out.s) > 6;
    if (isOther ? found && floor < out.y : off >= bestOff) continue;
    found = true;
    bestOff = off;
    out.y = floor;
    out.s = a.s + t;
    out.off = off * Math.sign((x - a.x) * -dz + (z - a.z) * dx || 1);
  }
  return found ? out : null;
}

/** How near anybody is to the freeway or its bridge, for deciding whether it is worth putting up. */
export function awayFrom(x: number, z: number): number {
  return Math.hypot(x - SITE.x, z - SITE.z);
}

const spot: OnRoad = { s: 0, u: 0 };

/**
 * The map without the freeway, for whoever sends cars over it. It has a flow of its own there, eight
 * lanes wide, and the few cars of the streets would be in its way.
 */
export function withoutFreeway(map: StreetMap): StreetMap {
  const streets = map.streets.filter(({ points }) => {
    const on = points.filter(({ x, z }) => {
      const at = locate(x, z, spot);
      return at !== null && Math.abs(at.u) < 16;
    });
    return on.length < points.length * 0.7;
  });
  return streets.length === map.streets.length ? map : { ...map, streets };
}

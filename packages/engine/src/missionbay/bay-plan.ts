/**
 * Mission Bay in numbers: the platforms of the T, the way its trains go, the houseboats on the
 * creek, the signs on the walls. Nothing here draws, so the tests can read it too.
 */

import type { Spot2 } from '../park/park-plan.js';
import { lineOf, nearestTo, onLine, type Line } from './line.js';
import { LOOP, NORTHBOUND, SOUTHBOUND } from './rails.js';

/** From the King Street bridge to the loop, and from the freeway to the Bay. */
export const BOX = Object.freeze({ minX: 1740, maxX: 3180, minZ: 200, maxZ: 2340 });

/** Two cars of two halves each, and what lies between the two. */
export const CAR_M = 18.6;
export const TRAIN_M = CAR_M * 2 + 0.6;
export const TRAIN_WIDE_M = 2.3;
/** Of a platform, over the rails. */
export const PLATFORM_UP_M = 0.32;

/** A platform beside a stretch of straight track. */
export interface Platform {
  readonly name: string;
  readonly from: Spot2;
  readonly to: Spot2;
  readonly wideM: number;
  /** An island has a track on either side; the others turn their back on the traffic. */
  readonly back: 'west' | 'east' | null;
}

const between = (
  track: readonly Spot2[],
  x: number,
  z: number,
  longM: number,
  offM: number,
): readonly [Spot2, Spot2] => {
  // prettier-ignore
  const line = lineOf(track);
  const { s } = nearestTo(line, x, z);
  let i = 0;
  while (i + 2 < line.at.length && line.at[i + 1]! < s) i += 1;
  const [[ax, az], [bx, bz]] = [track[i]!, track[i + 1]!];
  const long = Math.hypot(bx - ax, bz - az);
  const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
  const t = s - line.at[i]!;
  const [mx, mz] = [ax + ux * t - uz * offM, az + uz * t + ux * offM];
  const h = longM / 2;
  return [
    [mx - ux * h, mz - uz * h],
    [mx + ux * h, mz + uz * h],
  ];
};

/** From the middle of a track to the edge of the platform beside it. */
const EDGE_M = 1.32;
const SIDE_WIDE_M = 2.1;
const aside = EDGE_M + SIDE_WIDE_M / 2;

function side(
  name: string,
  track: readonly Spot2[],
  x: number,
  z: number,
  back: 'west' | 'east',
): Platform {
  // prettier-ignore
  // On the right of the way its own trains go, which is the outside.
  const [from, to] = between(track, x, z, TRAIN_M + 4, aside);
  return { name, from, to, wideM: SIDE_WIDE_M, back };
}

/** Halfway between the two tracks, wherever they run there. */
function island(name: string, a: Spot2, b: Spot2, wideM: number): Platform {
  const [south, north] = [lineOf(SOUTHBOUND), lineOf(NORTHBOUND)];
  const middle = ([x, z]: Spot2): Spot2 => {
    const one = onLine(south, nearestTo(south, x, z).s, 0, { x: 0, z: 0, yaw: 0 });
    const two = onLine(north, nearestTo(north, x, z).s, 0, { x: 0, z: 0, yaw: 0 });
    return [(one.x + two.x) / 2, (one.z + two.z) / 2];
  };
  return { name, from: middle(a), to: middle(b), wideM, back: null };
}

export const PLATFORMS: readonly Platform[] = Object.freeze([
  island('4TH & KING', [2233.2, 309.2], [2262, 332.4], 5),
  side('MISSION ROCK', NORTHBOUND, 2590.6, 610, 'east'),
  side('MISSION ROCK', SOUTHBOUND, 2594.8, 713, 'west'),
  island('UCSF / CHASE CENTER', [2627.9, 1143], [2636.6, 1238], 4.9),
  side('MARIPOSA', NORTHBOUND, 2662.9, 1563.5, 'east'),
  side('MARIPOSA', SOUTHBOUND, 2667, 1674, 'west'),
]);

/** Where a train changes from the way north to the way south, having turned round. */
const CROSS_FROM: Spot2 = [2288, 355.7];
const CROSS_TO: Spot2 = [2311, 385];
/** Its nose here when it can go no further. */
const BUFFER: Spot2 = [2232.6, 299.6];

const upTo = (track: readonly Spot2[], [x, z]: Spot2): readonly Spot2[] => {
  const line = lineOf(track);
  const { s } = nearestTo(line, x, z);
  return [...track.filter((_, i) => line.at[i]! < s - 0.5), [x, z]];
};
const from = (track: readonly Spot2[], [x, z]: Spot2): readonly Spot2[] => {
  const line = lineOf(track);
  const { s } = nearestTo(line, x, z);
  return [[x, z], ...track.filter((_, i) => line.at[i]! > s + 0.5)];
};

/**
 * The whole way of a train, by its nose. It ends where it began, but the other way about: whoever
 * gets to the end stands exactly where a train stands that has just left, a train's length in.
 */
export const WAY: Line = (() => {
  const south = upTo(from(SOUTHBOUND, CROSS_TO), LOOP[0]!);
  const north = upTo(from(NORTHBOUND, LOOP[LOOP.length - 1]!), BUFFER);
  const out = upTo([...north].reverse(), CROSS_FROM);
  return lineOf([...out, ...south.slice(0, -1), ...LOOP.slice(0, -1), ...north]);
})();

/** The switch from the one track to the other. */
export const CROSSOVER: readonly Spot2[] = Object.freeze([CROSS_FROM, CROSS_TO]);

export interface Stop {
  /** Where the nose is when it stands there. */
  readonly s: number;
  readonly name: string;
}

/** Every platform that the way comes by, in the order it does. */
export const STOPS: readonly Stop[] = (() => {
  const stops: Stop[] = [];
  for (const { name, from: a, to: b, wideM } of PLATFORMS) {
    if (name === '4TH & KING') continue;
    const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // Twice for an island: once on the way there, and once on the way back.
    const reach = wideM / 2 + EDGE_M + 1.2;
    let best = Infinity;
    let bestS = -1;
    for (let s = 100; s <= WAY.longM + 1; s += 1) {
      const near = s <= WAY.longM ? awayAt(s, mx, mz) : Infinity;
      if (near < reach && near < best) [best, bestS] = [near, s];
      else if (near >= reach && bestS >= 0) {
        stops.push({ s: bestS + TRAIN_M / 2, name });
        [best, bestS] = [Infinity, -1];
      }
    }
  }
  stops.sort((one, two) => one.s - two.s);
  return [...stops, { s: WAY.longM, name: '4TH & KING' }];
})();

function awayAt(s: number, x: number, z: number): number {
  let i = 0;
  while (i + 2 < WAY.at.length && WAY.at[i + 1]! < s) i += 1;
  const [[ax, az], [bx, bz]] = [WAY.points[i]!, WAY.points[i + 1]!];
  const t = (s - WAY.at[i]!) / (WAY.at[i + 1]! - WAY.at[i]! || 1);
  return Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
}

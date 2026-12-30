/**
 * What is planted in Mission Bay, and what is not. Its parks are young and drawn with a ruler:
 * open lawns, and trees in rows beside the promenades. Read by the script that plants the city.
 */

import type { Spot2, Woods } from '../park/park-plan.js';
import { chanceAt, SF_FURNITURE } from '../world/sf-furniture.js';
import { BOX } from './bay-plan.js';
import { TRAILS } from './crowd-plan.js';
import { lineOf, onLine } from './line.js';
import { isOnTramway } from './tramway.js';

/** Rows that belong to no promenade: round the lawn of the campus, on its long sides two deep. */
const ROWS: readonly (readonly [Spot2, Spot2])[] = [
  [[2374, 1158], [2462, 1151.5]],
  [[2374, 1165.5], [2462, 1159]],
  [[2380, 1232.5], [2466, 1226]],
  [[2380, 1225], [2466, 1218.5]],
  [[2372, 1172], [2377, 1220]],
]; // prettier-ignore
const EVERY_M = 9.5;
/** From the edge of a promenade to its trees. */
const BESIDE_M = 2.6;

/** The two drawbridges with the ramps up to them, half as wide as they are. */
const BRIDGES: readonly (readonly [Spot2, Spot2, number])[] = [
  [[2331, 402.2], [2379.4, 451.9], 11],
  [[2526.6, 214.2], [2559.4, 265.2], 13],
]; // prettier-ignore
/** The freeway. What grows beyond it is Potrero Hill's. */
const LAWNS_FROM_X = 1960;
/** Where the boats stand on their props. */
const YARD: readonly [Spot2, Spot2] = [[2790, 1512], [2886, 1630]]; // prettier-ignore

type Tree = Readonly<{ kind: number; x: number; z: number; headingRad: number }>;

function row(points: readonly Spot2[], right: number): readonly Tree[] {
  const line = lineOf(points);
  return Array.from({ length: Math.floor(line.longM / EVERY_M) }, (_, i) => {
    const at = onLine(line, (i + 0.5) * EVERY_M, right, { x: 0, z: 0, yaw: 0 });
    return {
      kind: SF_FURNITURE.parkTree,
      x: at.x,
      z: at.z,
      headingRad: chanceAt(at.x, at.z, 23) * 6,
    };
  });
}

function isBare(x: number, z: number): boolean {
  if (isOnTramway(x, z)) return true;
  const [[x0, z0], [x1, z1]] = YARD;
  if (x > x0 && x < x1 && z > z0 && z < z1) return true;
  return BRIDGES.some(([[ax, az], [bx, bz], halfM]) => {
    const [dx, dz] = [bx - ax, bz - az];
    const long = Math.hypot(dx, dz);
    const along = ((x - ax) * dx + (z - az) * dz) / long;
    const out = ((x - ax) * dz - (z - az) * dx) / long;
    return along > 0 && along < long && Math.abs(out) < halfM;
  });
}

export const BAY_PLANTING = Object.freeze({
  items: [
    ...ROWS.flatMap((ends) => row(ends, 0)),
    ...TRAILS.filter(({ way }) => way === 'shore').flatMap(({ line, halfM }) => [
      ...row(line, halfM + BESIDE_M),
      ...row(line, -halfM - BESIDE_M),
    ]),
  ],
  has: isBare,
});

/** Lawns, with a tree here and there that nobody had the heart to move. */
export function lawnAt(x: number, z: number): Woods | null {
  const isIn = x > LAWNS_FROM_X && x < BOX.maxX && z > BOX.minZ && z < BOX.maxZ;
  return isIn ? { share: 0.06, isDark: false } : null;
}

/**
 * The parklets of Valencia Street: a deck where two cars would stand, with planters round it and
 * the tables of the café behind.
 */

import { hash2 } from '../airport/hash.js';
import { SKIN, type Plan, type Shape } from '../airport/shape.js';
import { DIVISION } from '../render/bikeway.js';
import type { Blocker } from '../world/blockers.js';

import { CROSSINGS, lotsOf, toWorld, TURN_RAD, VALENCIA, VALENCIA_U } from './plan.js';
import { tuft } from './planting.js';
import { standing, turnedBox } from './solids.js';

export interface Parklet {
  readonly v: number;
  /** Which kerb: `1` for the one towards Mission Street. */
  readonly side: 1 | -1;
  readonly seed: number;
}

const LONG_M = 7.6;
/** From the middle of the road. The bike lane stays open and a passing car clears the planters. */
const INNER_M = DIVISION.parkM + 0.05;
const OUTER_M = VALENCIA.half;
const DEEP_M = OUTER_M - INNER_M;
const PLANTER_M = 0.42;
const HIGH_M = 0.82;
/** The row of tables, with room to walk behind it. */
export const PARKLET_TABLE_M = INNER_M + PLANTER_M + 0.95;
/** The green paint of the bike lane and whoever waits at the light want this much. */
const CORNER_M = 26;
const APART_M = 34;

const WOOD = 0x9a6b42;
const DARK = 0x3a332c;
const LEAF: readonly number[] = Object.freeze([0x5c8450, 0x7fa35c, 0x8a3b45, 0x6b8f55]);
const PAINT: readonly number[] = Object.freeze([
  0x2f6f6a, 0xd9713a, 0x37508c, 0xe0b13c, 0xb8412f, 0x9a6b42,
]);

function all(): readonly Parklet[] {
  const found: Parklet[] = [];
  for (const lot of lotsOf()) {
    if (lot.street !== 'Valencia' || lot.use !== 'shop' || lot.wide < 7) continue;
    const [a, b] = lot.corners;
    if (a === undefined || b === undefined) continue;
    const v = (a[1] + b[1]) / 2;
    const side = a[0] > VALENCIA_U ? 1 : -1;
    const seed = hash2(Math.round(v), side + 90);
    if (seed > 0.62) continue;
    if (CROSSINGS.some(({ ns, ew }) => ns === VALENCIA && Math.abs(ew.at - v) < CORNER_M)) continue;
    if (found.some((each) => each.side === side && Math.abs(each.v - v) < APART_M)) continue;
    found.push(Object.freeze({ v, side, seed }));
  }
  return Object.freeze(found);
}
let made: readonly Parklet[] | null = null;
export const parklets = (): readonly Parklet[] => (made ??= all());

/** Whether a place in the plan is on a deck, or so near one that a car parked there would be. */
export function onParklet(u: number, v: number, room = 0): boolean {
  const off = Math.abs(u - VALENCIA_U);
  if (off < INNER_M - room || off > OUTER_M) return false;
  const side = u > VALENCIA_U ? 1 : -1;
  return parklets().some((each) => each.side === side && Math.abs(each.v - v) < LONG_M / 2 + room);
}

/** The deck on the plan, wound the way the ground is. */
export function deckOf({ v, side }: Parklet): Plan {
  const [a, b] = side > 0 ? [INNER_M, OUTER_M] : [-OUTER_M, -INNER_M];
  const half = LONG_M / 2;
  return [
    toWorld(VALENCIA_U + a, v + half),
    toWorld(VALENCIA_U + b, v + half),
    toWorld(VALENCIA_U + b, v - half),
    toWorld(VALENCIA_U + a, v - half),
  ];
}

/** The three sides that are closed: middle, and how far it reaches along `u` and along `v`. */
function planters({ v, side }: Parklet): readonly (readonly [number, number, number, number])[] {
  const middle = VALENCIA_U + side * (INNER_M + DEEP_M / 2);
  const end = LONG_M / 2 - PLANTER_M / 2;
  return [
    [VALENCIA_U + side * (INNER_M + PLANTER_M / 2), v, PLANTER_M, LONG_M],
    [middle + (side * PLANTER_M) / 2, v - end, DEEP_M - PLANTER_M, PLANTER_M],
    [middle + (side * PLANTER_M) / 2, v + end, DEEP_M - PLANTER_M, PLANTER_M],
  ];
}

export function parkletSolids(
  groundAt: (x: number, z: number) => number | null,
): readonly Blocker[] {
  return parklets()
    .flatMap(planters)
    .map(([u, v, du, dv]) => standing(turnedBox([u, v], 0, du, dv), HIGH_M, groundAt))
    .filter((each) => each !== null);
}

/** Everything but the deck, which is laid with the street. `groundAt` is the surface to stand on. */
export function drawParklet(
  shape: Shape,
  parklet: Parklet,
  groundAt: (x: number, z: number) => number,
): void {
  const { v, side, seed } = parklet;
  const n = Math.floor(seed * 7919);
  const paint = PAINT[n % PAINT.length] ?? WOOD;
  const put = (u: number, along: number, up: number, w: number, h: number, d: number, hex: number, base = false): void => {
    const [x, z] = toWorld(u, along);
    shape.box(x, groundAt(x, z) + up, z, w, h, d, hex, SKIN.plain, TURN_RAD, base);
  }; // prettier-ignore

  for (const [u, along, du, dv] of planters(parklet)) {
    put(u, along, -0.2, du, HIGH_M, dv, paint);
    // Long grasses and red flax, the way half the street plants them.
    const long = Math.max(du, dv);
    const count = Math.max(2, Math.round(long / 0.42));
    for (let k = 0; k < count; k += 1) {
      const off = ((k + 0.5) / count - 0.5) * long;
      const wild = hash2(k + n, Math.round(along * 3));
      const [x, z] = toWorld(du > dv ? u + off : u, du > dv ? along : along + off);
      tuft(
        shape,
        x,
        groundAt(x, z) + HIGH_M - 0.22,
        z,
        0.34 + wild * 0.3,
        LEAF[k % 4] ?? 0x4f7347,
        wild * 6,
      );
    }
  }
  const inner = VALENCIA_U + side * PARKLET_TABLE_M;
  for (const off of [-1.9, 0.2, 2.1]) {
    put(inner, v + off, 0, 0.08, 0.72, 0.08, DARK);
    put(inner, v + off, 0.7, 0.68, 0.05, 0.68, WOOD, true);
    for (const seat of [-0.68, 0.68]) put(inner, v + off + seat, 0, 0.34, 0.46, 0.34, paint);
  }
  if (n % 2 === 0) return;
  // Every other one has a frame over it with a few slats, open to the pavement.
  const [near, far] = [VALENCIA_U + side * (INNER_M + 0.2), VALENCIA_U + side * (OUTER_M - 0.12)];
  for (const u of [near, far]) {
    for (const end of [-1, 1]) put(u, v + end * (LONG_M / 2 - 0.2), 0, 0.12, 2.55, 0.12, DARK);
    put(u, v, 2.5, 0.12, 0.14, LONG_M, DARK, true);
  }
  for (let k = 0; k < 9; k += 1) {
    put((near + far) / 2, v + (k / 8 - 0.5) * (LONG_M - 0.5), 2.62, DEEP_M, 0.05, 0.2, WOOD, true);
  }
}

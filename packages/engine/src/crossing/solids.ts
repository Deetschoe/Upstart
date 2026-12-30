/**
 * What one runs into at the bridge and on the freeway below it.
 *
 * A blocker of the world has a top and no bottom, and here there is something to walk on over and
 * under nearly everything. So each comes with the height it begins at, and is left out for
 * whoever is wholly below that.
 */

import type { Blocker } from '../world/blockers.js';
import {
  ABUTMENTS,
  BENCHES,
  BOX_HIGH_M,
  COLUMNS,
  COLUMN_HALF_M,
  FENCE_HIGH_M,
  SOLID_UNDER_M,
  type Below,
} from './deck.js';
import type { Cutting } from './ground.js';
import { LAID, RAIL, ROAD, SPAN, WAY_HALF_M, onWay, placeAt } from './plan.js';
import { LAMPS, TREES, hasWall, wallTopY } from './road.js';

export interface Solid {
  readonly blocker: Blocker;
  /** Nobody whose head is lower than this can touch it. */
  readonly bottomY: number;
  /** Nor anybody whose feet are higher than this. */
  readonly clearY: number;
}

/** Of a railing, thicker outwards than it is drawn, so that nobody is through it in one step. */
const RAIL_THICK_M = 0.46;
const RAIL_LONG_M = 2;
const HEAD_M = 1.75;
/** Further up than a jump, so that one can still come down on a bench. */
const CLEAR_M = 2.2;

type Corner = readonly [x: number, z: number];

/** Anything with corners that bulges nowhere inwards, whichever way round they come. */
export function blockerOf(corners: readonly Corner[], maxY: number): Blocker {
  const next = (i: number): Corner => corners[(i + 1) % corners.length] ?? [0, 0];
  const area = corners.reduce((sum, [x, z], i) => sum + x * next(i)[1] - next(i)[0] * z, 0);
  const ring = area < 0 ? [...corners].reverse() : corners;
  const xs = ring.map(([x]) => x);
  const zs = ring.map(([, z]) => z);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY,
    outline: Float64Array.from(ring.flatMap((at, i) => [...at, ...(ring[(i + 1) % ring.length] ?? at)])), // prettier-ignore
  };
}

export function crossingSolids(cutting: Cutting, below: Below): readonly Solid[] {
  const solids: Solid[] = [];
  const add = (
    corners: readonly Corner[],
    maxY: number,
    bottomY = -Infinity,
    clearY = maxY + CLEAR_M,
  ): void => {
    solids.push({ blocker: blockerOf(corners, maxY), bottomY, clearY });
  };
  /** What holds the bridge up is done with as soon as somebody is on it. */
  const hold = (corners: readonly Corner[], maxY: number): void => {
    add(corners, maxY, -Infinity, maxY);
  };
  const post = (x: number, z: number, half: number): readonly Corner[] => [
    [x - half, z - half],
    [x + half, z - half],
    [x + half, z + half],
    [x - half, z + half],
  ];
  const on = (s: number, off: number): Corner => {
    const { x, z } = onWay(s, off);
    return [x, z];
  };

  for (let s = RAIL.from; s < RAIL.to; s += RAIL_LONG_M) {
    const to = Math.min(RAIL.to, s + RAIL_LONG_M);
    const middle = onWay((s + to) / 2);
    const isBox = s >= SPAN.from && s < SPAN.to;
    const high = Math.max(onWay(s).y, onWay(to).y) + (isBox ? BOX_HIGH_M : FENCE_HIGH_M);
    const isSolid = middle.y - below(middle.x, middle.z) < SOLID_UNDER_M;
    for (const way of [-1, 1]) {
      const [a, b] = [way * (WAY_HALF_M + 0.04), way * (WAY_HALF_M + RAIL_THICK_M)];
      add([on(s, a), on(to, a), on(to, b), on(s, b)], high, isSolid ? -Infinity : middle.y - 0.6);
    }
  }
  for (const { from, to, half } of ABUTMENTS) {
    hold([on(from, -half), on(to, -half), on(to, half), on(from, half)], onWay(from).y - 0.2);
  }
  for (const s of COLUMNS) {
    const { x, y, z } = onWay(s);
    hold(post(x, z, COLUMN_HALF_M), y - 0.45);
  }
  for (const [s, off] of BENCHES) {
    const [x, z] = on(s, off);
    add([on(s - 0.85, off - 0.26), on(s + 0.85, off - 0.26), on(s + 0.85, off + 0.2), on(s - 0.85, off + 0.2)], below(x, z) + 0.8); // prettier-ignore
  }

  const { barrierHalfM: w, barrierHighM } = ROAD;
  for (let i = LAID.from; i < LAID.to; i += 1) {
    const strip = (a: number, b: number, maxY: number): void => {
      add([placeAt(i, a), placeAt(i + 1, a), placeAt(i + 1, b), placeAt(i, b)], maxY);
    };
    const roadY = Math.min(cutting.heightOn({ s: i, u: 0 }), cutting.heightOn({ s: i + 1, u: 0 }));
    strip(-w, w, roadY + barrierHighM);
    if (hasWall(i) && hasWall(i + 1)) {
      strip(ROAD.west - 0.35, ROAD.west + 0.05, Math.min(wallTopY(cutting, i), wallTopY(cutting, i + 1))); // prettier-ignore
    }
  }
  for (const { i, side } of LAMPS) {
    const u = side < 0 ? ROAD.west - 0.45 : ROAD.east + 0.15;
    add(post(...placeAt(i, u), 0.14), cutting.heightOn({ s: i, u }) + 10);
  }
  for (const { i, u, high } of TREES) {
    add(post(...placeAt(i, u), 0.2), cutting.heightOn({ s: i, u }) + high * 0.5);
  }
  return solids;
}

/**
 * Those near a place that somebody with their feet at `y` can touch. What is far below is left out
 * here because a car asks no blocker how high it is: the barrier of the freeway stopped it on the
 * bridge. A `y` of `Infinity` is a height nobody knows, and gets them all.
 */
export function solidsNear(
  solids: readonly Solid[],
  x: number,
  z: number,
  radiusM: number,
  y: number,
  out: Blocker[],
): void {
  for (const { blocker, bottomY, clearY } of solids) {
    if (y + HEAD_M < bottomY || (y > clearY && y < Infinity)) continue;
    if (blocker.minX > x + radiusM || blocker.maxX < x - radiusM) continue;
    if (blocker.minZ > z + radiusM || blocker.maxZ < z - radiusM) continue;
    out.push(blocker);
  }
}

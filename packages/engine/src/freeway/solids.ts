/**
 * What one runs into on the freeways and under them: parapets, columns, the solid foot of a ramp and
 * the barrels at a nose. Read off `./plan.ts` the first time somebody is near, square by square.
 */

import type { Blocker } from '../world/blockers.js';
import { blockerOf, type Solid } from '../crossing/solids.js';
import {
  EDGE,
  PARAPET,
  DECKS,
  isWalled,
  columnHalfM,
  decksAt,
  depthOf,
  edgeOf,
  placeOn,
  type Road,
  type Station,
} from './plan.js';
import { BARREL, NOSES } from './noses.js';
import { VISTA, toWorld, vistaAt, vistaY } from './bay-line.js';
import { ENDS, STANDING } from './lookout.js';

const CELL_M = 48;
/** Of a parapet, thicker outwards than it is drawn, so that nobody is through it in one step. */
const THICK_M = 0.5;
/** The list is asked for again only after some metres, and a ramp has gone up or down by then. */
const SLACK_M = 1.3;
const HEAD_M = 1.75;
const CLEAR_M = 2.2;

type Corner = readonly [x: number, z: number];
const on = (at: Station, u: number): Corner => [at.x - at.hz * u, at.z + at.hx * u];

/** Whether a place at the edge of a deck lies well inside another, which one drives over there. */
export function isAcross(road: Road, at: Station, u: number): boolean {
  const [x, z] = on(at, u);
  let is = false;
  decksAt(x, z, (other) => {
    if (other.road === road || Math.abs(other.y - at.y) > 0.9) return;
    const { left, right } = placeOn(other.road, other.s);
    is ||= other.u < right - 1.1 && other.u > 1.1 - left;
  });
  return is;
}

type Add = (corners: readonly Corner[], maxY: number, bottomY: number, clearY: number) => void;

function wallsOf(road: Road, add: Add): void {
  const { stations } = road;
  stations.forEach((a, i) => {
    const b = stations[i + 1];
    const before = stations[i - 1];
    if (b === undefined) return;
    const isSolid = isWalled(a) && isWalled(b);
    const [low, high] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    if (a.left + a.right > 0.5) {
      for (const side of [-1, 1]) {
        const kind = edgeOf(a, b, side);
        const reach = (at: Station): number => (side < 0 ? at.left : at.right);
        if (kind === EDGE.open) {
          continue;
        }
        const inside = kind === EDGE.median ? PARAPET.wideM / 2 : PARAPET.wideM;
        const strip = [on(a, side * (reach(a) - inside)), on(b, side * (reach(b) - inside)), on(b, side * (reach(b) - inside + THICK_M)), on(a, side * (reach(a) - inside + THICK_M))]; // prettier-ignore
        if (isAcross(road, a, side * reach(a)) || isAcross(road, b, side * reach(b))) continue;
        add(strip, high + PARAPET.highM, isSolid ? -Infinity : low - 0.6, high + PARAPET.highM + CLEAR_M); // prettier-ignore
      }
    }
    // Where the solid part stops one stands in front of it.
    if (before === undefined || isSolid === (isWalled(before) && isWalled(a))) return;
    if (a.y - a.ground < 1.5) return;
    const way = isSolid ? 1 : -1;
    const far = placeOn(road, a.s + way * 0.6);
    add([on(a, -a.left), on(a, a.right), on(far, far.right), on(far, -far.left)], a.y - 0.4, -Infinity, a.y - 1.2); // prettier-ignore
  });
}

function columnsOf(road: Road, add: Add): void {
  for (const { s, columns } of road.bents) {
    const at = placeOn(road, s);
    const half = columnHalfM(at);
    const under = at.y - depthOf(at);
    for (const { u } of columns) {
      const [p, q] = [placeOn(road, s), at];
      const corner = (du: number, ds: number): Corner => {
        const [x, z] = on(p, u + du);
        return [x + q.hx * ds, z + q.hz * ds];
      };
      const cut = half * 0.42;
      add(
        [
          corner(-half, -cut), corner(-cut, -half), corner(cut, -half), corner(half, -cut),
          corner(half, cut), corner(cut, half), corner(-cut, half), corner(-half, cut),
        ], // prettier-ignore
        under,
        -Infinity,
        under,
      );
    }
  }
}

/** On the lookout of the island: its two ends, which no road has a wall for, and what stands there. */
function lookoutOf(add: Add): void {
  const spot = (x: number, z: number): Corner => {
    const at = toWorld(x, z);
    return [at.x, at.z];
  };
  const { innerM, outerM, from } = VISTA;
  for (const step of ENDS) {
    const y = vistaY(step);
    // Outwards from the lookout, and in two halves, for none may be longer than `LONGEST_M`.
    const beyond = step === from ? 1 : -1;
    const midM = (innerM + outerM) / 2;
    for (const [a, b] of [
      [innerM, midM],
      [midM, outerM],
    ] as const) {
      // prettier-ignore
      const thick = (radiusM: number): number => (beyond * THICK_M) / (radiusM * (Math.PI / 36));
      const corner = (radiusM: number, isOut: boolean): Corner => {
        const at = vistaAt(radiusM, step + (isOut ? thick(radiusM) : 0));
        return spot(at.x, at.z);
      };
      add([corner(a, false), corner(b, false), corner(b, true), corner(a, true)], y + PARAPET.highM, y - 0.6, y + PARAPET.highM + CLEAR_M); // prettier-ignore
    }
  }
  for (const { x, y, z, yawRad, wideM, deepM, highM } of STANDING) {
    const [sin, cos] = [Math.sin(yawRad), Math.cos(yawRad)];
    const corner = (w: number, d: number): Corner =>
      spot(x + w * wideM * cos + d * deepM * sin, z - w * wideM * sin + d * deepM * cos);
    add([corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)], y + highM, y - 0.6, y + highM + CLEAR_M); // prettier-ignore
  }
}

let squares: Map<number, Solid[]> | null = null;
const keyOf = (cx: number, cz: number): number => (cx + 512) * 4096 + cz + 512;

function sort(into: Map<number, Solid[]>, solid: Solid): void {
  const { minX, maxX, minZ, maxZ } = solid.blocker;
  // Once, in the square its middle is in. None is longer than the rim that is asked as well.
  const key = keyOf(Math.floor((minX + maxX) / 2 / CELL_M), Math.floor((minZ + maxZ) / 2 / CELL_M));
  const there = into.get(key);
  if (there === undefined) into.set(key, [solid]);
  else there.push(solid);
}

function sorted(): Map<number, Solid[]> {
  if (squares !== null) return squares;
  const made = new Map<number, Solid[]>();
  const add: Add = (corners, maxY, bottomY, clearY) =>
    sort(made, { blocker: blockerOf(corners, maxY), bottomY, clearY });
  for (const road of DECKS) {
    wallsOf(road, add);
    columnsOf(road, add);
  }
  lookoutOf(add);
  for (const { road, at, u } of NOSES) {
    const back = placeOn(road, at.s - BARREL.count * BARREL.everyM - 0.4);
    const { halfM, highM } = BARREL;
    add([on(at, u - halfM), on(at, u + halfM), on(back, u + halfM), on(back, u - halfM)], at.y + highM, at.y - 0.6, at.y + highM + CLEAR_M); // prettier-ignore
  }
  squares = made;
  return made;
}

let more: readonly Solid[] | null = null;
/** What stands in the lots below, once it is drawn. */
export function addSolids(solids: readonly Solid[]): void {
  if (more !== null) return;
  more = solids;
  for (const solid of solids) sort(sorted(), solid);
}

/** Longer than this none of them is, metres. */
const LONGEST_M = 20;

/** Those near a place that somebody with their feet at `y` can touch. */
export function freewaySolids(
  x: number,
  z: number,
  radiusM: number,
  y: number,
  out: Blocker[],
): void {
  const all = sorted();
  const reach = radiusM + LONGEST_M / 2;
  for (let cx = Math.floor((x - reach) / CELL_M); cx <= Math.floor((x + reach) / CELL_M); cx += 1) {
    for (
      let cz = Math.floor((z - reach) / CELL_M);
      cz <= Math.floor((z + reach) / CELL_M);
      cz += 1
    ) {
      // prettier-ignore
      for (const { blocker, bottomY, clearY } of all.get(keyOf(cx, cz)) ?? []) {
        if (y + HEAD_M + SLACK_M < bottomY || y > clearY) continue;
        if (blocker.minX > x + radiusM || blocker.maxX < x - radiusM) continue;
        if (blocker.minZ > z + radiusM || blocker.maxZ < z - radiusM) continue;
        out.push(blocker);
      }
    }
  }
}

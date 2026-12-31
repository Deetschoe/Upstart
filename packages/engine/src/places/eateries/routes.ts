/** How somebody with a plate gets from the kitchen to a table without walking through another. */

import type { Blocker } from '../../world/blockers.js';

const CELL_M = 0.2;
/** Half as wide as a waiter who turns sideways where he has to. */
const BODY_M = 0.2;
/** People are square to walk into, this far to each side. See `people.ts`. */
const SQUARE_M = 0.26;
/** From there to the middle of whoever is in the chair, or they are shoved out of it. */
const APART_M = 0.42;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

export interface Routes {
  /** From the pass to wherever a plate can be put down on `table`, corners only. */
  to(table: Spot, seat: Spot): readonly Spot[];
}

/** From the edge of somebody standing at `spot` to the middle of whoever sits at `seat`. */
export function elbowRoomM(spot: Spot, seat: Spot): number {
  const over = (a: number, b: number): number => Math.max(0, Math.abs(a - b) - SQUARE_M);
  return Math.hypot(over(spot.x, seat.x), over(spot.z, seat.z));
}

/** @param blockers In the city's metres, as the room has them. */
export function findRoutes(
  blockers: readonly Blocker[],
  origin: { readonly x: number; readonly y: number; readonly z: number },
  { width, depth }: { readonly width: number; readonly depth: number },
  from: Spot,
): Routes {
  const wide = Math.floor(width / CELL_M);
  const deep = Math.floor(depth / CELL_M);
  const at = (cell: number): Spot => ({
    x: ((cell % wide) + 0.5) * CELL_M - width / 2,
    z: (Math.floor(cell / wide) + 0.5) * CELL_M,
  });
  const isFree = ({ x, z }: Spot): boolean => {
    const [wx, wz] = [origin.x + x, origin.z + z];
    return blockers.every(
      (box) =>
        (box.maxY ?? Infinity) < origin.y + 0.4 ||
        wx + BODY_M < box.minX ||
        wx - BODY_M > box.maxX ||
        wz + BODY_M < box.minZ ||
        wz - BODY_M > box.maxZ,
    );
  };
  const cells = wide * deep;
  const free = Array.from({ length: cells }, (_, cell) => isFree(at(cell)));
  let first = 0;
  let best = Infinity;
  for (let cell = 0; cell < cells; cell += 1) {
    const spot = at(cell);
    const away = Math.hypot(spot.x - from.x, spot.z - from.z);
    if (away < best && free[cell] === true) [first, best] = [cell, away];
  }
  return {
    to(table, seat): readonly Spot[] {
      /** The cell each was reached from. Itself where it began, -1 where nobody gets to. */
      const before = new Int32Array(cells).fill(-1);
      before[first] = first;
      const queue = [first];
      let end = first;
      let least = Infinity;
      for (const cell of queue) {
        const column = cell % wide;
        const next = [column > 0 ? cell - 1 : -1, column < wide - 1 ? cell + 1 : -1, cell - wide, cell + wide]; // prettier-ignore
        for (const one of next) {
          if (free[one] !== true || before[one] !== -1) continue;
          // Round whoever has ordered and not only up to him: the way there goes past chairs too.
          if (elbowRoomM(at(one), seat) < APART_M) continue;
          before[one] = cell;
          queue.push(one);
        }
        const spot = at(cell);
        const away = Math.hypot(spot.x - table.x, spot.z - table.z);
        if (away < least) [end, least] = [cell, away];
      }
      const cellsBack = [end];
      for (let cell = end; cell !== first;) {
        cell = before[cell] ?? first;
        cellsBack.push(cell);
      }
      const all = cellsBack.reverse();
      return all
        .filter((cell, i) => {
          const [last, next] = [all[i - 1], all[i + 1]];
          return last === undefined || next === undefined || cell - last !== next - cell;
        })
        .map(at);
    },
  };
}

/** The last of it, a step at a time: where the waiter is while the plate is being looked at. */
export function lastSteps(way: readonly Spot[]): readonly Spot[] {
  const back = [...way].reverse();
  return [0, 0.3, 0.6, 0.9, 1.2].map((backM) => along(back, backM));
}

/** `walkedM` along it, and which way it goes there. The end once that is past it. */
export function along(
  way: readonly Spot[],
  walkedM: number,
): Spot & { readonly headingRad: number; readonly isThere: boolean } {
  // prettier-ignore
  let left = walkedM;
  let headingRad = 0;
  for (let i = 1; i < way.length; i += 1) {
    const [a, b] = [way[i - 1], way[i]];
    if (a === undefined || b === undefined) break;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (long < 1e-6) continue;
    headingRad = Math.atan2(b.x - a.x, b.z - a.z);
    if (left < long) {
      const t = left / long;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, headingRad, isThere: false };
    }
    left -= long;
  }
  const end = way[way.length - 1] ?? { x: 0, z: 0 };
  return { ...end, headingRad, isThere: true };
}

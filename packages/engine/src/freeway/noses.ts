import { EDGE, ROADS, decksAt, edgeOf, placeOn, type Road, type Station } from './plan.js';

/** Barrels of sand at a nose, where the wall between two ways begins. */
export const BARREL = Object.freeze({ halfM: 0.42, highM: 0.95, everyM: 1.25, count: 4 });

export interface Nose {
  readonly road: Road;
  readonly at: Station;
  /** Metres to the right of the middle of its road. */
  readonly u: number;
}

const LOOK_ON_M = 24;
/** Of the deck beside it, so much has to be left that far on, or it was a lane that ends there. */
const STILL_M = 2.5;

/** Whether the way beside a road goes on by itself from there, and does not run out into it. */
function isLeft(road: Road, before: Station, side: number): boolean {
  const u = side * ((side < 0 ? before.left : before.right) + 0.9);
  let isSo = false;
  decksAt(before.x - before.hz * u, before.z + before.hx * u, (other) => {
    if (other.road === road || Math.abs(other.y - before.y) > 1) return;
    const on = placeOn(other.road, other.s + LOOK_ON_M);
    if (on.hx * before.hx + on.hz * before.hz < 0.5 || on.s < other.s + LOOK_ON_M - 1) return;
    isSo ||= on.left + on.right > STILL_M;
  });
  return isSo;
}

export const NOSES: readonly Nose[] = Object.freeze(
  ROADS.flatMap((road) =>
    road.stations.flatMap((at, i) => {
      const [before, after] = [road.stations[i - 1], road.stations[i + 1]];
      if (before === undefined || after === undefined || !road.isMain) return [];
      return ([-1, 1] as const).flatMap((side) => {
        if (edgeOf(before, at, side) !== EDGE.open) return [];
        if (edgeOf(at, after, side) !== EDGE.wall) return [];
        if (!isLeft(road, before, side)) return [];
        return [{ road, at, u: side * ((side < 0 ? at.left : at.right) - 0.3) }];
      });
    }),
  ),
);

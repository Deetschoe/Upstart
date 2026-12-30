import { EDGE, ROADS, edgeOf, type Road, type Station } from './plan.js';

/** Barrels of sand at a nose, where the wall between two ways begins. */
export const BARREL = Object.freeze({ halfM: 0.42, highM: 0.95, everyM: 1.25, count: 4 });

export interface Nose {
  readonly road: Road;
  readonly at: Station;
  /** Metres to the right of the middle of its road. */
  readonly u: number;
}

export const NOSES: readonly Nose[] = Object.freeze(
  ROADS.flatMap((road) =>
    road.stations.flatMap((at, i) => {
      const [before, after] = [road.stations[i - 1], road.stations[i + 1]];
      if (before === undefined || after === undefined || !road.isMain) return [];
      return ([-1, 1] as const).flatMap((side) => {
        if (edgeOf(before, at, side) !== EDGE.open) return [];
        if (edgeOf(at, after, side) !== EDGE.wall) return [];
        return [{ road, at, u: side * ((side < 0 ? at.left : at.right) - 0.3) }];
      });
    }),
  ),
);

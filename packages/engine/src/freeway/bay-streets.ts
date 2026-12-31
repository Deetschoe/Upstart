/**
 * The way over the Bay Bridge for whoever finds their way by the map: the police and the line to a
 * place. The baked streets end where the skyway does, and lead from one deck to the other there.
 */

import type { StreetMap, StreetPoint } from '../traffic/streets.js';
import { BAY, placeOn } from './plan.js';

const SAME_M = 6;
/** So many points at most lie on the short cut from one deck to the other. */
const MOST = 6;
const OUT = placeOn(BAY.leaves, BAY.leaves.longM);
const HOME = placeOn(BAY.arrives, 0);

const isAt = (a: StreetPoint | undefined, b: { readonly x: number; readonly z: number }): boolean =>
  a !== undefined && Math.hypot(a.x - b.x, a.z - b.z) < SAME_M;

const OVER: readonly StreetPoint[] = [BAY.out, BAY.loop, BAY.back].flatMap(({ stations }) =>
  stations.slice(1).map(({ x, y, z }) => ({ x, y, z })),
);

/** The same map, out to the island and round and home instead. */
export function overTheBay(map: StreetMap): StreetMap {
  const streets = map.streets.map((street) => {
    const { points } = street;
    const turn = points.findIndex((at) => isAt(at, OUT));
    const home = points.findIndex((at, i) => i > turn && i <= turn + MOST && isAt(at, HOME));
    if (turn < 0 || home < 0) return street;
    return {
      ...street,
      points: [...points.slice(0, turn + 1), ...OVER.slice(0, -1), ...points.slice(home)],
    };
  });
  return { ...map, streets };
}

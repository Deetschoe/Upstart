/** Up on a freeway only what comes along the same road gets to anybody: the next deck may as well be a mile off. */

import { pointAlong, type Lane, type LaneGraph } from '../traffic/lanes.js';

/** As far as the rail of the lookout is from the road it lies beside. */
const NEAR_M = 60;
/** A deck this far above or below is another one. */
const LEVEL_M = 4;

interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function laneUnder(graph: LaneGraph, { x, y, z }: Place): Lane | null {
  const near: Lane[] = [];
  graph.near(x, z, NEAR_M, near);
  const point = { x: 0, y: 0, z: 0 };
  let best: Lane | null = null;
  let leastM = NEAR_M;
  for (const lane of near) {
    for (let s = 0; s <= lane.lengthM; s += 3) {
      pointAlong(lane, s, point);
      const awayM = Math.hypot(point.x - x, point.z - z);
      if (awayM >= leastM || Math.abs(point.y - y) > LEVEL_M) continue;
      best = lane;
      leastM = awayM;
    }
  }
  return best;
}

/** The lanes that lead to somebody within `withinM` of driving, or failing that the ones they go on by. */
export function lanesOfTheRoad(
  graph: LaneGraph,
  whom: Place,
  leastM: number,
  withinM: number,
  out: Lane[],
): void {
  out.length = 0;
  const under = laneUnder(graph, whom);
  if (under === null) return;
  for (const isBack of [true, false]) {
    const seen = new Set<Lane>([under]);
    const next = [{ lane: under, m: 0 }];
    let farM = 0;
    for (const { lane, m } of next) {
      out.push(lane);
      farM = Math.max(farM, m + lane.lengthM);
      if (m + lane.lengthM > withinM) continue;
      const on = graph.junctions[isBack ? lane.from : lane.to];
      for (const other of (isBack ? on?.arriving : on?.leaving) ?? []) {
        if (seen.has(other)) continue;
        seen.add(other);
        next.push({ lane: other, m: m + lane.lengthM });
      }
    }
    if (farM > leastM) return;
    out.length = 0;
  }
}

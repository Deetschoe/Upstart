/** Finds a way from one lane to a place, by the shortest road a car may take. */

import { pointAlong, type Lane, type LaneGraph } from './lanes.js';

export interface Route {
  /** The lanes to take after the one it starts on. */
  readonly lanes: readonly Lane[];
  /** Road from the start to the end of the last of them. */
  readonly lengthM: number;
}

export interface Place {
  readonly lane: Lane;
  readonly s: number;
  readonly x: number;
  readonly z: number;
  readonly awayM: number;
}

/**
 * Lanes looked at before giving up. A ride across town needs a few hundred, and one to a place on
 * the way to the airport thirteen thousand, since every street this side of the freeway seems nearer
 * until it ends.
 */
const MOST_LOOKS = 14_000;
/** The same for a car that is only sent past somebody a few streets away. */
const PASSING_LOOKS = 400;

/** The lane that passes closest to a point, and where on it. */
export function nearestLane(graph: LaneGraph, x: number, z: number, withinM: number): Place | null {
  const near: Lane[] = [];
  graph.near(x, z, withinM, near);
  const point = { x: 0, y: 0, z: 0 };
  let best: Place | null = null;
  for (const lane of near) {
    if (lane.index > 0) continue;
    for (let s = 0; s <= lane.lengthM; s += 3) {
      pointAlong(lane, s, point);
      const awayM = Math.hypot(point.x - x, point.z - z);
      // It cannot get back into reach any sooner than this.
      if (awayM > withinM + 3) s += awayM - withinM - 3;
      else if (awayM <= withinM && (best === null || awayM < best.awayM)) {
        best = { lane, s, x: point.x, z: point.z, awayM };
      }
    }
  }
  return best;
}

interface Guess {
  readonly lane: Lane;
  readonly m: number;
}

/** Puts one in a heap whose least is always first. */
function put(heap: Guess[], one: Guess): void {
  let at = heap.length;
  heap.push(one);
  while (at > 0) {
    const up = (at - 1) >> 1;
    const above = heap[up];
    if (above === undefined || above.m <= one.m) break;
    heap[at] = above;
    at = up;
  }
  heap[at] = one;
}

/** Takes the least out of such a heap. */
function take(heap: Guess[]): Guess | undefined {
  const least = heap[0];
  const last = heap.pop();
  if (last === undefined || heap.length === 0) return least;
  let at = 0;
  for (;;) {
    let down = at * 2 + 1;
    let below = heap[down];
    const other = heap[down + 1];
    if (below !== undefined && other !== undefined && other.m < below.m) {
      down += 1;
      below = other;
    }
    if (below === undefined || below.m >= last.m) break;
    heap[at] = below;
    at = down;
  }
  heap[at] = last;
  return least;
}

/**
 * Lanes from the end of `from` towards a point.
 *
 * Whatever gets closest is the answer, so an address nobody can drive to still gets a ride to
 * the end of the road.
 *
 * @param past The lane the point is on, for a car that need only come along it. Without it the
 * search goes on for a lane that ends at the point, and since most points are half way down a
 * street it looked at every lane it was allowed to: 3 to 20 ms, for each car that turned up.
 */
export function findRoute(
  graph: LaneGraph,
  from: Lane,
  toX: number,
  toZ: number,
  past?: Lane,
): Route {
  const most = past === undefined ? MOST_LOOKS : PASSING_LOOKS;
  const cost = new Map<Lane, number>([[from, 0]]);
  const cameFrom = new Map<Lane, Lane>();
  const done = new Set<Lane>();
  const away = (lane: Lane): number => {
    const n = lane.xs.length - 1;
    return Math.hypot((lane.xs[n] ?? 0) - toX, (lane.zs[n] ?? 0) - toZ);
  };
  let best = from;
  let bestM = away(from);
  const open: Guess[] = [{ lane: from, m: bestM }];
  for (let looks = 0; looks < most; looks += 1) {
    const lane = take(open)?.lane;
    if (lane === undefined) break;
    if (done.has(lane)) continue;
    done.add(lane);
    if (lane === past) {
      best = lane;
      break;
    }
    if (away(lane) < bestM) {
      best = lane;
      bestM = away(lane);
    }
    if (bestM < 12) break;
    for (const turn of graph.turnsFrom(lane)) {
      if (Math.abs(turn.bendRad) > 2.7) continue;
      const total = (cost.get(lane) ?? 0) + turn.lengthM + turn.to.lengthM;
      if (total >= (cost.get(turn.to) ?? Infinity)) continue;
      cost.set(turn.to, total);
      cameFrom.set(turn.to, lane);
      put(open, { lane: turn.to, m: total + away(turn.to) });
    }
  }
  const lanes: Lane[] = [];
  for (let lane: Lane | undefined = best; lane !== undefined && lane !== from;) {
    lanes.unshift(lane);
    lane = cameFrom.get(lane);
  }
  return { lanes, lengthM: cost.get(best) ?? 0 };
}

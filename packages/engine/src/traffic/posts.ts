/** The signals and stop signs along the streets nearby. */

import type { Blocker } from '../world/blockers.js';
import type { Post } from './fleet-view.js';
import { pointAlong, type JunctionInfo, type Lane, type LaneGraph } from './lanes.js';

export const MOST_POSTS = 30;
const WITHIN_M = 125;
const LOOK_EVERY_S = 0.6;
const RADIUS_M = 0.14;
const HEIGHT_M = 3.4;

export interface Posts {
  readonly blockers: readonly Blocker[];
  /** True when `list` has changed. */
  update(deltaS: number, x: number, z: number): boolean;
  readonly list: readonly Post[];
}

/** Finding room for a pole looks at the buildings round it, so only a few at a time. */
const NEW_AT_ONCE = 4;
const BACK_FROM_CORNER_M = [0, 2.5, 5, 8];

/**
 * @param isClear Whether a pole fits there, outside every wall.
 * @param isRoad Whether that is where people drive, if anybody knows.
 */
export function createPosts(
  graph: LaneGraph,
  isClear: (x: number, z: number) => boolean,
  isRoad: (x: number, z: number) => boolean | null,
): Posts {
  /** Worked out once for each lane. `null` where there is no room for one. */
  const known = new Map<Lane, Post | null>();
  const near: { readonly junction: JunctionInfo; readonly awayM: number }[] = [];
  let list: readonly Post[] = [];
  let blockers: readonly Blocker[] = [];
  let waitS = 0;

  function place(lane: Lane): Post | null {
    const end = { x: 0, y: 0, z: 0 };
    const back = { x: 0, y: 0, z: 0 };
    pointAlong(lane, lane.lengthM, end);
    pointAlong(lane, lane.lengthM - 2, back);
    const run = Math.hypot(end.x - back.x, end.z - back.z) || 1;
    const fx = (end.x - back.x) / run;
    const fz = (end.z - back.z) / run;
    const postAt = (x: number, z: number): Post => ({
      x,
      y: end.y,
      z,
      headingRad: Math.atan2(-fx, -fz),
      isSignal: lane.control === 'signal',
      junction: lane.to,
      phase: lane.phase,
    });
    let against: Post | null = null;
    // A little further out if the kerb is not quite where the map says it is, and a little
    // further back where the corner itself is cut away.
    for (const backM of BACK_FROM_CORNER_M) {
      if (backM > lane.lengthM / 3) break;
      let last: Post | null = null;
      for (const extra of [0.55, 1.1, 1.8, 2.6, 3.4]) {
        const x = end.x - fx * backM - fz * (lane.kerbM + extra);
        const z = end.z - fz * backM + fx * (lane.kerbM + extra);
        if (!isClear(x, z)) {
          // An alley has no pavement. There it stands against the house.
          against ??= last;
          break;
        }
        last = postAt(x, z);
        if (isRoad(x, z) !== true) return last;
      }
    }
    // Tar as far as anybody can see: a pole in the middle of it would be worse than none.
    return against;
  }

  return {
    get list() {
      return list;
    },
    get blockers() {
      return blockers;
    },
    update(deltaS, x, z): boolean {
      waitS -= deltaS;
      if (waitS > 0) return false;
      waitS = LOOK_EVERY_S;
      near.length = 0;
      for (const junction of graph.junctions) {
        const awayM = Math.hypot(junction.x - x, junction.z - z);
        if (awayM < WITHIN_M) near.push({ junction, awayM });
      }
      near.sort((a, b) => a.awayM - b.awayM);
      const next: Post[] = [];
      let placed = 0;
      for (const { junction } of near) {
        for (const lane of junction.arriving) {
          if (lane.index !== 0 || (lane.control !== 'signal' && lane.control !== 'stop')) continue;
          let post = known.get(lane);
          if (post === undefined) {
            if (placed >= NEW_AT_ONCE) {
              waitS = 0.05;
              continue;
            }
            placed += 1;
            post = place(lane);
            known.set(lane, post);
          }
          if (post !== null && next.length < MOST_POSTS) next.push(post);
        }
      }
      if (next.length === list.length && next.every((post, i) => post === list[i])) return false;
      list = next;
      blockers = next.map((post) => ({
        minX: post.x - RADIUS_M,
        maxX: post.x + RADIUS_M,
        minZ: post.z - RADIUS_M,
        maxZ: post.z + RADIUS_M,
        maxY: post.y + HEIGHT_M,
      }));
      return true;
    },
  };
}

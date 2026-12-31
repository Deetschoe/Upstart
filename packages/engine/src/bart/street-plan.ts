/** What stands round the way down, up in the street, and what of it one walks into. */

import { HOLE_M, PARAPET_M, shaftX, shaftZ, STAIR, type Plan, type Shaft, type Wall } from './plan.js'; // prettier-ignore

/** Along the way down, and across it. */
export type Spot = readonly [s: number, u: number];

/** The parapet is this thick, outside of what is cut from the ground. */
export const PARAPET_WIDE_M = 0.34;
export const EDGE_U = STAIR.half + PARAPET_WIDE_M;
/** The post with the name on it, beside the top step. */
export const PYLON: Spot = [-0.9, 4.1];
export const PYLON_HIGH_M = 4.3;
/** Beside one of the two at 16th Street: glass in four colours. */
export const TOWER = Object.freeze({ s: 5, u: -5.6, half: 1.15, high: 4.4 });
export const BENCHES: readonly Spot[] = Object.freeze([
  [2, 5.4],
  [6, 5.4],
]);
export const BENCH_M = 2.2;
/** Four feet of a roof over the steps. */
export const ROOF_POSTS: readonly Spot[] = Object.freeze([
  [0.3, -EDGE_U + 0.12],
  [0.3, EDGE_U - 0.12],
  [HOLE_M, -EDGE_U + 0.12],
  [HOLE_M, EDGE_U - 0.12],
]);
/** The blue posts with a round head where the stairs begin. */
export const DOMES: readonly Spot[] = Object.freeze([
  [-0.25, -EDGE_U + 0.1],
  [-0.25, EDGE_U - 0.1],
]);

export const hasTower = (plan: Plan, at: Shaft): boolean =>
  plan.station.index === 4 && at.entrance?.id === 'a';
export const hasBenches = (at: Shaft): boolean => at.entrance?.over === 'plaza';

/** In metres of the station, like the walls of the plan. */
export function streetWalls(plan: Plan): Wall[] {
  return plan.shafts.flatMap((at) => {
    const wall = (from: Spot, to: Spot, high: number, half: number): Wall => ({
      ax: shaftX(at, ...from),
      az: shaftZ(at, ...from),
      bx: shaftX(at, ...to),
      bz: shaftZ(at, ...to),
      low: at.top - 1,
      high: at.top + high,
      half,
    });
    const [head, back] = [-0.35, HOLE_M + 0.35];
    const mid = STAIR.half + PARAPET_WIDE_M / 2;
    const out = [
      wall([head, -mid], [back, -mid], PARAPET_M, PARAPET_WIDE_M / 2),
      wall([head, mid], [back, mid], PARAPET_M, PARAPET_WIDE_M / 2),
      wall([back - 0.15, -mid], [back - 0.15, mid], PARAPET_M, 0.17),
      wall([PYLON[0], PYLON[1] - 0.45], [PYLON[0], PYLON[1] + 0.45], PYLON_HIGH_M, 0.14),
    ];
    if (hasTower(plan, at)) {
      const { s, u, half, high } = TOWER;
      out.push(wall([s - half, u], [s + half, u], high, half));
    }
    if (hasBenches(at)) {
      for (const [s, u] of BENCHES) {
        out.push(wall([s - BENCH_M / 2, u], [s + BENCH_M / 2, u], 0.46, 0.24));
      }
    }
    return out;
  });
}

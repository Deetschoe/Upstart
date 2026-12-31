/** What stands round the way down, up in the street, and what of it one walks into. */

import { HOLE_M, PARAPET_M, shaftX, shaftZ, STAIR, type Plan, type Shaft, type Wall } from './plan.js'; // prettier-ignore
import { frameOf, localX, localZ } from './stations.js';
import { cosOf, PI, sinOf } from './numbers.js'; // prettier-ignore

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

/** The house over a station that has one: from its threshold in, and to both sides. */
export const HOUSE = Object.freeze({ half: 6.4, deep: 9, high: 4.2, door: 1.6 });
export const HOUSE_PYLON: Spot = [-1.2, 7.8];
/** To both sides of the door, what is paved before a house. */
export const COURT_U = 5.4;
/** The airport put up its own. */
export function houseAt({
  station,
  y,
}: Pick<Plan, 'station' | 'y'>): Pick<Shaft, 'x' | 'z' | 'sin' | 'cos' | 'top'> | null {
  // prettier-ignore
  const { house, style, yaw } = station;
  if (house === null || style === 'airport') return null;
  const f = frameOf(station);
  const into = house.headingRad + PI - yaw;
  return {
    x: localX(f, house.x, house.z),
    z: localZ(f, house.x, house.z),
    sin: sinOf(into),
    cos: cosOf(into),
    top: house.y - y,
  };
}

export const hasTower = (plan: Plan, at: Shaft): boolean =>
  plan.station.index === 4 && at.entrance?.id === 'a';
export const hasBenches = (at: Shaft): boolean => at.entrance?.over === 'plaza';

function wallOf(
  at: Pick<Shaft, 'x' | 'z' | 'sin' | 'cos' | 'top'>,
  from: Spot,
  to: Spot,
  high: number,
  half: number,
): Wall {
  // prettier-ignore
  return {
    ax: shaftX(at, ...from),
    az: shaftZ(at, ...from),
    bx: shaftX(at, ...to),
    bz: shaftZ(at, ...to),
    low: at.top - 1,
    high: at.top + high,
    half,
  };
}

/** In metres of the station, like the walls of the plan. */
export function streetWalls(plan: Plan): Wall[] {
  const at = houseAt(plan);
  if (at !== null) {
    const { half, deep, high } = HOUSE;
    const [s, u] = HOUSE_PYLON;
    return [
      wallOf(at, [-0.9, -half + 0.3], [deep, -half + 0.3], high, 0.3),
      wallOf(at, [-0.9, half - 0.3], [deep, half - 0.3], high, 0.3),
      wallOf(at, [0.55, -half], [0.55, half], high, 0.15),
      wallOf(at, [deep - 0.2, -half], [deep - 0.2, half], high, 0.2),
      wallOf(at, [s, u - 0.45], [s, u + 0.45], PYLON_HIGH_M, 0.14),
    ];
  }
  return plan.shafts.flatMap((at) => {
    const wall = (from: Spot, to: Spot, high: number, half: number): Wall =>
      wallOf(at, from, to, high, half);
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

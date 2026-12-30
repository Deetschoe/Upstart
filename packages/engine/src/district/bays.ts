/** The parking spaces of Valencia Street, where the paint in `render/bikeway.ts` has them. */

import { BAY_M, CLEAR_M, DIVISION, DRIVE } from '../render/bikeway.js';

import { onParklet } from './parklets.js';
import {
  BAKE_SHIFT,
  CROSSINGS,
  REGION,
  toPlan,
  toWorld,
  TURN_RAD,
  VALENCIA,
  VALENCIA_U,
} from './plan.js';

export interface Bay {
  readonly u: number;
  readonly v: number;
  /** Which kerb: `1` for the one towards Mission Street. */
  readonly side: 1 | -1;
  /** Its middle in the world, and the way the traffic beside it goes. */
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** From the middle of the road to the middle of a space. */
export const BAY_U = (DIVISION.parkM + DIVISION.kerbM) / 2;
/** The last of the street that is ours to park in. */
const PAST_M = 60;

function all(): readonly Bay[] {
  const across = CROSSINGS.filter(({ ns }) => ns === VALENCIA).map(({ ew }) => ew);
  const from = Math.min(...across.map(({ at }) => at)) - PAST_M;
  const to = Math.max(...across.map(({ at }) => at)) + PAST_M;
  const found: Bay[] = [];
  for (let n = Math.ceil(from / BAY_M); n * BAY_M < to; n += 1) {
    const v = n * BAY_M;
    if (across.some((ew) => Math.abs(ew.at - v) < ew.half + CLEAR_M + BAY_M / 2)) continue;
    for (const side of [1, -1] as const) {
      const u = VALENCIA_U + side * BAY_U;
      if (onParklet(u, v, BAY_M / 2)) continue;
      if (side === DRIVE.side && Math.abs(v - DRIVE.v) < DRIVE.half + BAY_M / 2) continue;
      const [x, z] = toWorld(u, v);
      if (z < REGION.minZ || z > REGION.maxZ) continue;
      found.push(Object.freeze({ u, v, side, x, z, headingRad: TURN_RAD + (side > 0 ? Math.PI : 0) })); // prettier-ignore
    }
  }
  return Object.freeze(found);
}
let made: readonly Bay[] | null = null;
export const bays = (): readonly Bay[] => (made ??= all());

/** Those round a place in the world, which beside the baked blocks is measured from elsewhere. */
export function spacesNear(
  isBeside: boolean,
  x: number,
  z: number,
  withinM: number,
): readonly { readonly x: number; readonly z: number; readonly headingRad: number }[] {
  const shift = isBeside ? BAKE_SHIFT : { x: 0, z: 0 };
  return bays()
    .map((bay) => ({ x: bay.x + shift.x, z: bay.z + shift.z, headingRad: bay.headingRad }))
    .filter((space) => Math.hypot(space.x - x, space.z - z) < withinM);
}

/** The spaces at the kerb somebody is on, nearest first. */
export function baysBeside(x: number, z: number, withinM: number): readonly Bay[] {
  const [u, v] = toPlan(x, z);
  if (Math.abs(u - VALENCIA_U) > VALENCIA.half + VALENCIA.pave + 1) return [];
  const side = u > VALENCIA_U ? 1 : -1;
  return bays()
    .filter((bay) => bay.side === side && Math.abs(bay.v - v) < withinM)
    .sort((a, b) => Math.abs(a.v - v) - Math.abs(b.v - v));
}

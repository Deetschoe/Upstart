/**
 * Where somebody comes down who asked the map for the island in the bay, or for the bridge or the
 * water on this side of it: on the lookout, with the city before them. Nothing else out there is
 * meant for being stood on by whoever has not driven there.
 */

import { BRIDGE, toBridge, toWorld, vistaAt } from './bay-line.js';
import { isIslandSide } from './over-bay.js';
import { STALLS } from './lookout.js';

export interface BayPose {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

const STEP_RAD = Math.PI / 36;
/** Between the benches and the cars, one after the other until one of them is free. */
const SPOTS_M = 38.4;
const SPOT_STEPS = [-7, -4, -13.6, -1.8, 1] as const;
/** Down the bridge at the towers of the city, and a little to the right of it. */
const CITYWARDS_RAD = -1.42;

const pose = (radiusM: number, step: number, yawRad: number): BayPose => {
  const at = vistaAt(radiusM, step);
  return { ...toWorld(at.x, at.z), headingRad: yawRad + BRIDGE.yawRad };
};

export function bayLanding(
  x: number,
  z: number,
  isBlocked: (x: number, z: number) => boolean,
): BayPose | null {
  if (!isIslandSide(x, z)) return null;
  const free = SPOT_STEPS.map((step) => pose(SPOTS_M, step, CITYWARDS_RAD));
  return free.find((at) => !isBlocked(at.x, at.z)) ?? free[0] ?? null;
}

/** Where their car stands for whoever comes down there: in a bay of the lookout, nose to the view. */
export function bayStall(x: number, z: number): BayPose | null {
  const at = toBridge(x, z);
  const step = -5.75;
  const spot = vistaAt(SPOTS_M, step);
  if (Math.hypot(at.x - spot.x, at.z - spot.z) > 40) return null;
  return pose((STALLS.innerM + STALLS.outerM) / 2, step, step * STEP_RAD);
}

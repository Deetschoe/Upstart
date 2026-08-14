/**
 * Stopping the car at a wall.
 *
 * This is not a physics engine and it is not trying to be one. There are no contact
 * manifolds, no restitution, no angular response: the car is pushed out of anything it has
 * ended the step inside, and the part of its speed that was aimed into the surface is
 * removed. That is the whole model, and it is enough for the thing it exists to prevent —
 * driving through a building — while staying a pure function of numbers that runs in Node
 * with no GPU, like `vehicle-math.ts` beside it.
 *
 * Resolution is positional, applied *after* the integration step rather than by predicting
 * the sweep. At the car's top speed of ~30 m/s a 16 ms step is half a metre, well under the
 * thinnest wall in the bake, so a discrete test does not tunnel. It would at 300 m/s, and
 * the fix then is a swept test, not a smaller timestep.
 *
 * The closest-point test itself is not here. It is shared with the character, who is pushed
 * out of the same boxes by the same arithmetic — see `world/blockers.ts`.
 */

import {
  BLOCKER_EPSILON,
  BLOCKER_RESOLVE_PASSES,
  pushOutOfBox,
  type Blocker,
} from '../world/blockers.js';

export type { Blocker } from '../world/blockers.js';

/** The part of {@link import('./vehicle-math.js').VehicleState} collision may change. */
export interface CarPose {
  readonly x: number;
  readonly z: number;
  /** `0` faces `+z` (South), matching `VehicleState.headingRad`. */
  readonly headingRad: number;
  readonly speedMps: number;
}

export interface CarExtents {
  readonly halfWidthM: number;
  readonly halfLengthM: number;
}

/**
 * How many discs stand in for the car's rectangle.
 *
 * Three, laid along the centreline with radius = half-width. At the car's 2.2 m half-length
 * and 0.95 m half-width they sit 1.25 m apart, and 1.25 < 2 × 0.95, so their union covers
 * the centreline with no gap for a wall to slip through. The approximation rounds the four
 * corners off the car — it will clip a kerb-side corner by up to 0.4 m that a true oriented
 * box would catch. That is invisible at driving speed and it buys a resolver with no
 * separating-axis code in it.
 *
 * Two discs would leave the middle of a long car free to straddle a thin wall. Five would
 * cost more and catch nothing: the gap is already closed at three.
 */
const PROBE_COUNT = 3;

/**
 * Pushes the car out of everything it is overlapping and bleeds off the speed it hit with.
 *
 * Returns `pose` itself when nothing was touched, so a caller can use identity to skip work
 * on the overwhelmingly common clear step.
 *
 * The speed rule is one line and worth stating plainly: a car only ever moves along its own
 * heading, so its velocity direction is fully determined by the heading and the sign of the
 * speed. Projecting that onto the accumulated push direction gives how square the impact
 * was — 1 for head-on, 0 for a graze — and the surviving speed is scaled by the remainder.
 * Hitting a wall dead-on stops the car; sideswiping it costs almost nothing and the car
 * slides along the face, which is what makes a narrow street driveable rather than a trap.
 */
export function resolveCarCollision(
  pose: CarPose,
  extents: CarExtents,
  blockers: readonly Blocker[],
): CarPose {
  if (blockers.length === 0) {
    return pose;
  }

  const sin = Math.sin(pose.headingRad);
  const cos = Math.cos(pose.headingRad);
  const radius = extents.halfWidthM;
  // Outermost discs sit one radius in from each end, so the union spans the full length.
  const reach = Math.max(0, extents.halfLengthM - radius);
  const spacing = PROBE_COUNT > 1 ? (reach * 2) / (PROBE_COUNT - 1) : 0;

  let x = pose.x;
  let z = pose.z;
  let pushX = 0;
  let pushZ = 0;

  for (let pass = 0; pass < BLOCKER_RESOLVE_PASSES; pass += 1) {
    let touched = false;
    for (let probe = 0; probe < PROBE_COUNT; probe += 1) {
      const along = -reach + spacing * probe;
      const probeX = x + sin * along;
      const probeZ = z + cos * along;
      for (const blocker of blockers) {
        const push = pushOutOfBox(probeX, probeZ, radius, blocker);
        if (push === null) {
          continue;
        }
        x += push.x;
        z += push.z;
        pushX += push.x;
        pushZ += push.z;
        touched = true;
      }
    }
    if (!touched) {
      break;
    }
  }

  const pushLength = Math.hypot(pushX, pushZ);
  if (pushLength < BLOCKER_EPSILON) {
    return pose;
  }

  const normalX = pushX / pushLength;
  const normalZ = pushZ / pushLength;
  const direction = Math.sign(pose.speedMps);
  // The push points away from the surface, so travel straight into it scores -1 here.
  const into = Math.max(0, -(sin * direction * normalX + cos * direction * normalZ));

  return {
    x,
    z,
    headingRad: pose.headingRad,
    speedMps: pose.speedMps * (1 - into),
  };
}

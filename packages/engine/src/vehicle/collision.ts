/**
 * Stopping the car at a wall, and throwing it back off one.
 *
 * This is not a physics engine and it is not trying to be one. There are no contact
 * manifolds and no angular response: the car is pushed out of anything it has ended the step
 * inside, and the part of its speed that was aimed into the surface is reflected — mostly
 * absorbed, a little returned. That is the whole model, and it is enough for the thing it
 * exists to prevent — driving through a building — while staying a pure function of numbers
 * that runs in Node with no GPU, like `vehicle-math.ts` beside it.
 *
 * ## Why there is restitution at all now
 *
 * There was none, and a wall behaved like glue: hit a building at 160 kph and the car simply
 * stopped, dead, touching it, with nothing on screen to say anything had happened. Speed is
 * the only channel this model has to say "that was an impact" with, so it says it there —
 * the rebound scales from nothing at a parking nudge to a real shove at top speed, which is
 * the difference between kerbing a wheel and crashing.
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
  pushOut,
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
 * Below this closing speed a contact is parking, not a crash, and nothing bounces.
 *
 * It is not a feel decision so much as a stability one. A car held against a wall on the
 * throttle re-collides every single frame, and any rebound at all at that scale is a car
 * that buzzes against the building at 60 Hz. A floor makes the whole low-speed regime
 * behave exactly as it did before: touch the wall, stop, stay stopped.
 *
 * 5 m/s is 18 kph — faster than anyone parks and slower than anyone crashes.
 */
const BOUNCE_FLOOR_MPS = 5;

/**
 * The closing speed that earns the full rebound.
 *
 * `DEFAULT_VEHICLE_TUNING.maxSpeedMps`, which is 45. Duplicated rather than imported because
 * tuning is swappable per car — drunk driving raises the top speed — and a rebound curve that
 * moved with it would make the same crash feel different for a reason the player cannot see.
 * This is the speed the *game* considers flat out, and hitting a wall above it is simply
 * capped rather than scaled further.
 */
const BOUNCE_FULL_MPS = 45;

/**
 * How much of the impact comes back, at the floor and at full speed.
 *
 * 0.28 at 45 m/s throws the car back at about 12 m/s — hard enough to be unmistakably a
 * crash, and just above the 10 m/s the car can reverse under its own power, so the worst
 * impact in the game is also the fastest you will ever travel backwards. 0.05 at the floor
 * means the curve starts from almost nothing rather than stepping up out of it.
 *
 * Squared in between, not linear: a linear ramp spends most of its range in the middle, and
 * ordinary street-speed bumps at 15–20 m/s should still read as bumps. The curve keeps the
 * drama near the top, where the player already knows they were going too fast.
 */
const BOUNCE_AT_FLOOR = 0.05;
const BOUNCE_AT_FULL = 0.28;

/** Above this, about 60 degrees, a hit is square: the car stops there and does not swing round. */
const SQUARE_HIT = 0.87;

/** Most the nose may swing in one step, so that being put down inside a wall is not a spin. */
const MAX_TURN_RAD = 0.08;

/**
 * What fraction of an impact at `closingMps` comes back as reverse speed.
 *
 * Exported for the test, which is the only honest way to pin a curve: the alternative is
 * asserting on speeds that fall out of it and re-deriving the shape by hand every time one
 * of the three numbers above moves.
 */
export function bounceFraction(closingMps: number): number {
  if (!(closingMps > BOUNCE_FLOOR_MPS)) {
    // `!(x > y)` rather than `x <= y` so a NaN closing speed — which a degenerate blocker
    // could produce — lands on "no bounce" instead of propagating into the car's position.
    return 0;
  }
  const t = Math.min(1, (closingMps - BOUNCE_FLOOR_MPS) / (BOUNCE_FULL_MPS - BOUNCE_FLOOR_MPS));
  return BOUNCE_AT_FLOOR + (BOUNCE_AT_FULL - BOUNCE_AT_FLOOR) * t * t;
}

/**
 * Pushes the car out of everything it is overlapping and bleeds off the speed it hit with.
 *
 * Returns `pose` itself when nothing was touched, so a caller can use identity to skip work
 * on the overwhelmingly common clear step.
 *
 * The speed rule is one line and worth stating plainly: a car only ever moves along its own
 * heading, so its velocity direction is fully determined by the heading and the sign of the
 * speed. Projecting that onto the accumulated push direction gives how square the impact
 * was — 1 for head-on, 0 for a graze. The component aimed into the surface is removed and a
 * fraction of it is returned in the opposite direction; the component along the face is
 * kept. Sideswiping a wall therefore costs almost nothing and the car slides along it, which
 * is what makes a narrow street driveable rather than a trap, and a head-on hit comes back off
 * the building instead of sticking to it.
 *
 * `speed × (√(1 − into²) − into × bounce)` is that whole rule. At `into = 0` it is the
 * identity; at `into = 1` it is `−bounce × speed`, the textbook coefficient of restitution.
 *
 * Something that drives the same way itself is a wall that moves: the rule then only counts for how
 * much faster the car is, so a touch from behind on a freeway is a bump and not the end of the ride.
 *
 * The nose also gives way. The rule runs every step, so a car still aimed into the wall pays it
 * sixty times a second, and one held there on the throttle crawled. Whatever pushed one end of
 * the car out also turned it, by that distance over the length it acts at, until it lies along
 * the wall. A square hit has no side to turn to and is left as it is.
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
  const direction = Math.sign(pose.speedMps);
  const speed = Math.abs(pose.speedMps);
  /** How fast what is hit goes the same way itself. Anything that stands makes it 0. */
  let alongMps = speed;

  for (let pass = 0; pass < BLOCKER_RESOLVE_PASSES; pass += 1) {
    let touched = false;
    for (let probe = 0; probe < PROBE_COUNT; probe += 1) {
      const along = -reach + spacing * probe;
      const probeX = x + sin * along;
      const probeZ = z + cos * along;
      for (const blocker of blockers) {
        const push = pushOut(probeX, probeZ, radius, blocker);
        if (push === null) {
          continue;
        }
        x += push.x;
        z += push.z;
        pushX += push.x;
        pushZ += push.z;
        const { goes } = blocker;
        const same = goes === undefined ? 0 : (goes.x * sin + goes.z * cos) * direction;
        alongMps = Math.min(alongMps, Math.max(0, same));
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
  // The push points away from the surface, so travel straight into it scores -1 here.
  const into = Math.max(0, -(sin * direction * normalX + cos * direction * normalZ));
  // Only the part of the speed actually aimed at the wall counts as the impact, so a car
  // scraping a face at 40 m/s does not get thrown off it the way a head-on hit does.
  const restitution = bounceFraction((speed - alongMps) * into);
  const turnRad =
    into > SQUARE_HIT || reach === 0
      ? 0
      : Math.min(Math.asin(into), pushLength / reach, MAX_TURN_RAD);
  // Which way round: the sign of the cross product of the travel and the way out of the wall.
  const side = Math.sign((cos * normalX - sin * normalZ) * direction);

  return {
    x,
    z,
    headingRad: pose.headingRad + side * turnRad,
    speedMps:
      direction *
      (alongMps +
        (speed - alongMps) * (Math.sqrt(Math.max(0, 1 - into * into)) - into * restitution)),
  };
}

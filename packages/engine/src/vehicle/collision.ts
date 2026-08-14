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
 */

/**
 * A footprint the car cannot enter, in local ENU metres.
 *
 * Deliberately 2D. Buildings in this bake are footprints extruded from the ground up, so
 * the footprint is the whole obstacle and carrying a height range would be four bytes of
 * ceremony per building. A bake that ever emits an overhang — an archway, a bridge deck —
 * breaks that assumption, and that is the moment to add `minY`/`maxY`, not before.
 */
export interface Blocker {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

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
 * Passes over the blocker set per step.
 *
 * One pass resolves a flat wall. A second is needed at an inside corner, where being pushed
 * out of the north face can leave the car inside the east one. A third has never changed an
 * outcome in the bake's geometry — buildings are convex boxes and the car cannot reach a
 * corner tighter than 90° — so this stops at two rather than iterating to a fixed point and
 * paying for the check every frame.
 */
const RESOLVE_PASSES = 2;

/** Below this, a push direction is numerically meaningless rather than merely small. */
const EPSILON = 1e-9;

interface Push {
  readonly x: number;
  readonly z: number;
}

/**
 * The shortest move that puts a disc outside a box, or `null` if it is already outside.
 *
 * The usual closest-point test, with the degenerate case spelled out: once the disc's
 * *centre* is inside the box there is no "away from the surface" direction to normalise,
 * because the closest point is the centre itself. Leaving by the nearest face is the only
 * answer that does not depend on undefined arithmetic, and it is also the right one — it is
 * the direction the car came in from, for any entry shallower than half the building.
 */
function pushOutOfBox(x: number, z: number, radius: number, blocker: Blocker): Push | null {
  const nearestX = Math.min(Math.max(x, blocker.minX), blocker.maxX);
  const nearestZ = Math.min(Math.max(z, blocker.minZ), blocker.maxZ);
  const dx = x - nearestX;
  const dz = z - nearestZ;
  const distanceSq = dx * dx + dz * dz;

  if (distanceSq > radius * radius) {
    return null;
  }

  if (distanceSq > EPSILON) {
    const distance = Math.sqrt(distanceSq);
    const depth = radius - distance;
    return { x: (dx / distance) * depth, z: (dz / distance) * depth };
  }

  const toMinX = x - blocker.minX + radius;
  const toMaxX = blocker.maxX - x + radius;
  const toMinZ = z - blocker.minZ + radius;
  const toMaxZ = blocker.maxZ - z + radius;
  const shortest = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);

  if (shortest === toMinX) {
    return { x: -toMinX, z: 0 };
  }
  if (shortest === toMaxX) {
    return { x: toMaxX, z: 0 };
  }
  if (shortest === toMinZ) {
    return { x: 0, z: -toMinZ };
  }
  return { x: 0, z: toMaxZ };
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

  for (let pass = 0; pass < RESOLVE_PASSES; pass += 1) {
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
  if (pushLength < EPSILON) {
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

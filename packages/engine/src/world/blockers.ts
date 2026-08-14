/**
 * Building footprints, and the one piece of geometry that keeps things out of them.
 *
 * Shared rather than owned by either caller: the car and the character are pushed out of the
 * same boxes by the same closest-point test, and the only difference between them is the
 * shape doing the pushing — three discs along a chassis, or one around a person. Keeping the
 * test in a neutral module is what stops the second consumer from copying the first.
 *
 * This is not a physics engine. There are no contact manifolds, no restitution, no angular
 * response. Things are pushed out of what they ended the step inside, and that is the whole
 * model — enough for what it exists to prevent, and a pure function of numbers that runs in
 * Node with no GPU.
 */

/**
 * A footprint nothing can walk or drive into, in local ENU metres.
 *
 * Horizontally it is an axis-aligned box, because buildings in this bake are footprints
 * extruded straight up from the ground and the footprint is the whole obstacle.
 *
 * `maxY` is the exception, and it earns its four bytes: **a flying player has to be able to
 * land on a roof.** Without a height the footprint is an infinitely tall column, so crossing
 * above a building in creative mode shoves you sideways out of thin air. Anything at or above
 * `maxY` is over the building rather than against it, and passes through.
 *
 * There is still no `minY`. A bake that emits an overhang — an archway, a bridge deck — is
 * what would justify one, and this bake does not.
 */
export interface Blocker {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Roof height in world metres: the top of the extrusion. */
  readonly maxY: number;
}

/** Below this, a push direction is numerically meaningless rather than merely small. */
export const BLOCKER_EPSILON = 1e-9;

export interface Push {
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
 * the direction the mover came in from, for any entry shallower than half the building.
 */
export function pushOutOfBox(x: number, z: number, radius: number, blocker: Blocker): Push | null {
  const nearestX = Math.min(Math.max(x, blocker.minX), blocker.maxX);
  const nearestZ = Math.min(Math.max(z, blocker.minZ), blocker.maxZ);
  const dx = x - nearestX;
  const dz = z - nearestZ;
  const distanceSq = dx * dx + dz * dz;

  if (distanceSq > radius * radius) {
    return null;
  }

  if (distanceSq > BLOCKER_EPSILON) {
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
 * Passes over the blocker set per step.
 *
 * One pass resolves a flat wall. A second is needed at an inside corner, where being pushed
 * out of the north face can leave the mover inside the east one. A third has never changed an
 * outcome in the bake's geometry — buildings are convex boxes and nothing can reach a corner
 * tighter than 90° — so this stops at two rather than iterating to a fixed point and paying
 * for the check every frame.
 */
export const BLOCKER_RESOLVE_PASSES = 2;

export interface WalkerPose {
  readonly x: number;
  readonly z: number;
}

/**
 * Pushes a person-sized disc out of every wall it is standing in.
 *
 * Returns `x`/`z` unchanged when nothing was touched, so a caller can compare and skip work
 * on the overwhelmingly common clear step.
 *
 * `feetY` is what makes a roof reachable: a blocker whose roof is at or below the feet is
 * something being stood on, not something being walked into. Without that test a character
 * who flies over a building is thrown sideways the moment they cross its outline, and one who
 * lands on a roof is ejected off the side of it.
 *
 * Unlike the car there is no speed to bleed off. A character's speed is re-derived from
 * intent every frame, so scrubbing it here would be overwritten before it was ever drawn —
 * walking into a wall simply stops making progress, which is what it looks like anyway.
 */
export function resolveWalkerCollision(
  pose: WalkerPose,
  feetY: number,
  radiusM: number,
  blockers: readonly Blocker[],
): WalkerPose {
  if (blockers.length === 0) {
    return pose;
  }

  let x = pose.x;
  let z = pose.z;
  let moved = false;

  for (let pass = 0; pass < BLOCKER_RESOLVE_PASSES; pass += 1) {
    let touched = false;
    for (const blocker of blockers) {
      if (feetY >= blocker.maxY) {
        continue;
      }
      const push = pushOutOfBox(x, z, radiusM, blocker);
      if (push === null) {
        continue;
      }
      x += push.x;
      z += push.z;
      touched = true;
      moved = true;
    }
    if (!touched) {
      break;
    }
  }

  return moved ? { x, z } : pose;
}

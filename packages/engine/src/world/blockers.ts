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
 * The box is axis-aligned and, on its own, is the whole obstacle: that is what a building the
 * player puts down is. The city is not laid out along the axes. Valencia runs four and a half
 * degrees off them, which over a thirty-metre front puts the box a metre and a half through the
 * shop windows at one end and as far out over the pavement at the other. So a building of the
 * city brings its `outline` as well, and the box is then only the quick test before it.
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
  /**
   * The walls, as `x, z, x, z` from corner to corner in world metres, outside on the side
   * `(dz, -dx)` points to. They close, but need not be in order. See `./footprint.ts`.
   */
  readonly outline?: Float64Array;
  /** It drives itself, this fast, in metres per second: who runs into it from behind loses only the rest. */
  readonly goes?: { readonly x: number; readonly z: number };
  /** Put down in the road to be driven round, like a cone: nobody waits for it to step aside. */
  readonly isSetDown?: true;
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

/** {@link pushOutOfBox} for whatever shape the blocker is. */
export function pushOut(x: number, z: number, radius: number, blocker: Blocker): Push | null {
  const { outline } = blocker;
  if (outline === undefined) {
    return pushOutOfBox(x, z, radius, blocker);
  }
  if (
    x < blocker.minX - radius ||
    x > blocker.maxX + radius ||
    z < blocker.minZ - radius ||
    z > blocker.maxZ + radius
  ) {
    return null;
  }

  let nearestSq = Infinity;
  let awayX = 0;
  let awayZ = 0;
  let normalX = 0;
  let normalZ = 0;
  let inside = false;
  for (let from = 0; from < outline.length; from += 4) {
    const ax = outline[from] ?? 0;
    const az = outline[from + 1] ?? 0;
    const bx = outline[from + 2] ?? 0;
    const bz = outline[from + 3] ?? 0;
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSq = dx * dx + dz * dz;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
    const toX = x - ax - dx * t;
    const toZ = z - az - dz * t;
    const distanceSq = toX * toX + toZ * toZ;
    if (distanceSq < nearestSq) {
      nearestSq = distanceSq;
      awayX = toX;
      awayZ = toZ;
      const length = Math.sqrt(lengthSq);
      normalX = dz / length;
      normalZ = -dx / length;
    }
    // Even-odd: a ray towards +x crosses the walls an odd number of times from the inside.
    if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) {
      inside = !inside;
    }
  }

  if (!inside && nearestSq > radius * radius) {
    return null;
  }
  if (nearestSq <= BLOCKER_EPSILON) {
    // On the wall itself there is no direction to measure, but the wall knows which way is out.
    return { x: normalX * radius, z: normalZ * radius };
  }
  const nearest = Math.sqrt(nearestSq);
  const move = (inside ? -nearest - radius : radius - nearest) / nearest;
  return { x: awayX * move, z: awayZ * move };
}

/** Where, from 0 at `from` to 1 at `to`, a sight line first comes within `marginM` of a wall. */
export function wallAhead(
  from: { readonly x: number; readonly z: number },
  to: { readonly x: number; readonly z: number },
  marginM: number,
  blocker: Blocker,
): number {
  const minX = blocker.minX - marginM;
  const maxX = blocker.maxX + marginM;
  const minZ = blocker.minZ - marginM;
  const maxZ = blocker.maxZ + marginM;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const within = from.x > minX && from.x < maxX && from.z > minZ && from.z < maxZ;

  let enter = 0;
  if (!within) {
    const inX = from.x > minX && from.x < maxX;
    const inZ = from.z > minZ && from.z < maxZ;
    const x0 = dx === 0 ? (inX ? -Infinity : Infinity) : (minX - from.x) / dx;
    const x1 = dx === 0 ? Infinity : (maxX - from.x) / dx;
    const z0 = dz === 0 ? (inZ ? -Infinity : Infinity) : (minZ - from.z) / dz;
    const z1 = dz === 0 ? Infinity : (maxZ - from.z) / dz;
    enter = Math.max(Math.min(x0, x1), Math.min(z0, z1));
    const leave = Math.min(Math.max(x0, x1), Math.max(z0, z1));
    if (enter <= 0 || enter > 1 || enter >= leave) {
      return Infinity;
    }
  }

  const { outline } = blocker;
  if (outline === undefined) {
    // Standing in it, on it or against it: an interior is not a wall between the two.
    return within ? Infinity : enter;
  }
  if (within && pushOut(from.x, from.z, marginM, blocker) !== null) {
    return Infinity;
  }
  let first = Infinity;
  for (let start = 0; start < outline.length; start += 4) {
    const ax = outline[start] ?? 0;
    const az = outline[start + 1] ?? 0;
    const alongX = (outline[start + 2] ?? 0) - ax;
    const alongZ = (outline[start + 3] ?? 0) - az;
    const length = Math.hypot(alongX, alongZ);
    const unitX = alongX / length;
    const unitZ = alongZ / length;
    const before = (from.x - ax) * unitZ - (from.z - az) * unitX - marginM;
    const after = (to.x - ax) * unitZ - (to.z - az) * unitX - marginM;
    if (before <= 0 || after > 0) {
      continue;
    }
    const t = before / (before - after);
    const along = (from.x + dx * t - ax) * unitX + (from.z + dz * t - az) * unitZ;
    // Past the ends by the margin too, which is what closes the corners.
    if (t < first && along >= -marginM && along <= length + marginM) {
      first = t;
    }
  }
  return first;
}

/**
 * Passes over the blocker set per step.
 *
 * One pass resolves a flat wall. A second is needed at an inside corner, where being pushed
 * out of the north face can leave the mover inside the east one. A third has never changed an
 * outcome in the bake's geometry — the corners between buildings are square, give or take a few
 * degrees — so this stops at two rather than iterating to a fixed point and paying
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
      const push = pushOut(x, z, radiusM, blocker);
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

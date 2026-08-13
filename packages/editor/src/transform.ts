/**
 * Transform hygiene for anything the editor is about to emit.
 *
 * `isLocalTransform` rejects a quaternion whose length is off by more than `1e-4`, and a
 * gizmo that composes a few hundred incremental rotations will drift past that inside one
 * drag. Every command normalises on the way in rather than at the persistence boundary,
 * so a delta cannot be minted from a transform its own validator would reject.
 *
 * Everything returned here is frozen. A command's captured "before" transform is the only
 * record of what a feature looked like before an edit; if a later gizmo frame could write
 * through it, undo would restore the wrong pose.
 */

import type { LocalTransform, Quaternion, Vec3 } from '@grandfun/shared';
import { IDENTITY_QUATERNION } from '@grandfun/shared';

/**
 * Below this the quaternion carries no usable direction and renormalising would amplify
 * float noise into an arbitrary rotation. Identity is the only safe answer, and it is a
 * visible one — a prop snapping to its default orientation is a bug you can see, where a
 * random rotation looks like the artist did it.
 */
const DEGENERATE_LENGTH = 1e-8;

export function freezeVec3(value: Vec3): Vec3 {
  return Object.freeze({ x: value.x, y: value.y, z: value.z });
}

export function normaliseQuaternion(rotation: Quaternion): Quaternion {
  const length = Math.hypot(rotation.x, rotation.y, rotation.z, rotation.w);
  if (length < DEGENERATE_LENGTH) {
    return IDENTITY_QUATERNION;
  }
  const inverse = 1 / length;
  return Object.freeze({
    x: rotation.x * inverse,
    y: rotation.y * inverse,
    z: rotation.z * inverse,
    w: rotation.w * inverse,
  });
}

/** Normalise the rotation and deep-freeze the result. */
export function normaliseTransform(transform: LocalTransform): LocalTransform {
  return Object.freeze({
    position: freezeVec3(transform.position),
    rotation: normaliseQuaternion(transform.rotation),
    scale: freezeVec3(transform.scale),
  });
}

/** The nullable form, for `ReplaceDelta.transform` where `null` means "keep the placement". */
export function normaliseOptionalTransform(
  transform: LocalTransform | null,
): LocalTransform | null {
  return transform === null ? null : normaliseTransform(transform);
}

/** Exact structural equality. Used to drop no-op edits before they reach the stack. */
export function transformsEqual(a: LocalTransform, b: LocalTransform): boolean {
  return (
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.position.z === b.position.z &&
    a.rotation.x === b.rotation.x &&
    a.rotation.y === b.rotation.y &&
    a.rotation.z === b.rotation.z &&
    a.rotation.w === b.rotation.w &&
    a.scale.x === b.scale.x &&
    a.scale.y === b.scale.y &&
    a.scale.z === b.scale.z
  );
}

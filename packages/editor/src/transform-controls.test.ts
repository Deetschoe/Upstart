import { describe, expect, it } from 'vitest';
import { IDENTITY_QUATERNION, isLocalTransform } from '@grandfun/shared';
import { Object3D, Quaternion, Vector3 } from 'three';
import {
  MIN_SCALE,
  TRANSFORM_MODES,
  isTransformMode,
  readObjectTransform,
  withUsableScale,
  writeObjectTransform,
  yawStepRad,
} from './transform-controls.js';

/**
 * `createTransformGizmo` itself is not exercised here. `TransformControls` binds pointer
 * and wheel listeners to a `domElement` on construction, and the vitest environment is
 * `node` — there is no DOM to bind to, and a jsdom stub would be testing the addon rather
 * than this file. What this file actually owns is the pose maths on either side of the
 * addon, and that is what is covered.
 */
describe('the pose the gizmo hands to a command', () => {
  it('round-trips an object through a transform unchanged', () => {
    const object = new Object3D();
    object.position.set(120.5, 4, -37.25);
    object.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 3);
    object.scale.set(2, 2, 2);

    const read = readObjectTransform(object);
    const copy = new Object3D();
    writeObjectTransform(copy, read);

    expect(readObjectTransform(copy)).toEqual(read);
  });

  it('emits a transform the delta validator accepts', () => {
    const object = new Object3D();
    // Roughly what a long drag leaves behind: a chain of small rotations that has drifted
    // off unit length, which `isLocalTransform` rejects at 1e-4.
    object.quaternion.set(0.7, 0.7, 0.02, 0.71);
    expect(object.quaternion.length()).toBeGreaterThan(1.0001);

    const transform = readObjectTransform(object);

    expect(isLocalTransform(transform)).toBe(true);
    const { x, y, z, w } = transform.rotation;
    expect(new Quaternion(x, y, z, w).length()).toBeCloseTo(1, 10);
  });

  it('freezes what it reads, so a later drag frame cannot rewrite an undo record', () => {
    const transform = readObjectTransform(new Object3D());
    expect(Object.isFrozen(transform)).toBe(true);
    expect(Object.isFrozen(transform.position)).toBe(true);
  });

  it('answers identity for an object nobody has moved', () => {
    expect(readObjectTransform(new Object3D())).toEqual({
      position: { x: 0, y: 0, z: 0 },
      rotation: IDENTITY_QUATERNION,
      scale: { x: 1, y: 1, z: 1 },
    });
  });

  it('updates the world matrix on write, so the handles draw where the object now is', () => {
    const object = new Object3D();
    writeObjectTransform(object, {
      position: { x: 5, y: 0, z: 0 },
      rotation: IDENTITY_QUATERNION,
      scale: { x: 1, y: 1, z: 1 },
    });
    expect(new Vector3().setFromMatrixPosition(object.matrixWorld).x).toBe(5);
  });
});

describe('clamping a scale drag', () => {
  const base = {
    position: { x: 0, y: 0, z: 0 },
    rotation: IDENTITY_QUATERNION,
  };

  it('leaves a usable scale alone, reference and all', () => {
    const transform = { ...base, scale: { x: 1, y: 2, z: 0.5 } };
    expect(withUsableScale(transform)).toBe(transform);
  });

  it('drops the sign of a drag that crossed the pivot', () => {
    // A negative scale mirrors the geometry: winding inverts and the lit faces go black.
    const clamped = withUsableScale({ ...base, scale: { x: -3, y: 1, z: 1 } });
    expect(clamped.scale.x).toBe(3);
  });

  it('never commits a zero scale', () => {
    const clamped = withUsableScale({ ...base, scale: { x: 0, y: 0, z: 0 } });
    expect(clamped.scale).toEqual({ x: MIN_SCALE, y: MIN_SCALE, z: MIN_SCALE });
    expect(isLocalTransform(clamped)).toBe(true);
  });

  it('normalises the rotation it carries through a clamp', () => {
    const clamped = withUsableScale({
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 2, z: 0, w: 0 },
      scale: { x: 0, y: 1, z: 1 },
    });
    expect(clamped.rotation.y).toBe(1);
  });
});

describe('the mode the gizmo is in', () => {
  it('is one of exactly three', () => {
    expect(TRANSFORM_MODES).toEqual(['translate', 'rotate', 'scale']);
    expect(Object.isFrozen(TRANSFORM_MODES)).toBe(true);
  });

  it('is guarded, because it arrives as text from a keybinding or a chat command', () => {
    for (const mode of TRANSFORM_MODES) {
      expect(isTransformMode(mode)).toBe(true);
    }
    expect(isTransformMode('move')).toBe(false);
    expect(isTransformMode(null)).toBe(false);
    expect(isTransformMode(0)).toBe(false);
  });
});

describe('the rotation snap', () => {
  it('is stated in degrees and handed to three in radians', () => {
    expect(yawStepRad(90)).toBeCloseTo(Math.PI / 2, 12);
    expect(yawStepRad(15)).toBeCloseTo(Math.PI / 12, 12);
    expect(yawStepRad(0)).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { IDENTITY_QUATERNION, isLocalTransform } from '@grandfun/shared';
import {
  normaliseOptionalTransform,
  normaliseQuaternion,
  normaliseTransform,
  transformsEqual,
} from './transform.js';

describe('normaliseQuaternion', () => {
  it('rescales a drifted quaternion to unit length', () => {
    const drifted = { x: 0.2, y: 0.4, z: 0.1, w: 0.9 };
    const unit = normaliseQuaternion(drifted);
    expect(Math.hypot(unit.x, unit.y, unit.z, unit.w)).toBeCloseTo(1, 12);
  });

  it('falls back to identity for a degenerate quaternion', () => {
    expect(normaliseQuaternion({ x: 0, y: 0, z: 0, w: 0 })).toBe(IDENTITY_QUATERNION);
  });

  it('produces something isLocalTransform accepts from a transform it would reject', () => {
    // 1.001 is well past the 1e-4 tolerance in `isQuaternion`, and is the order of drift a
    // few hundred gizmo frames of incremental rotation produce.
    const drifted = {
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0, y: 0, z: 0, w: 1.001 },
      scale: { x: 1, y: 1, z: 1 },
    };
    expect(isLocalTransform(drifted)).toBe(false);
    expect(isLocalTransform(normaliseTransform(drifted))).toBe(true);
  });
});

describe('normaliseTransform', () => {
  it('freezes the result and its nested vectors', () => {
    const transform = normaliseTransform({
      position: { x: 1, y: 2, z: 3 },
      rotation: IDENTITY_QUATERNION,
      scale: { x: 1, y: 1, z: 1 },
    });
    expect(Object.isFrozen(transform)).toBe(true);
    expect(Object.isFrozen(transform.position)).toBe(true);
    expect(Object.isFrozen(transform.rotation)).toBe(true);
    expect(Object.isFrozen(transform.scale)).toBe(true);
  });

  it('copies rather than aliases its input', () => {
    const position = { x: 1, y: 2, z: 3 };
    const transform = normaliseTransform({
      position,
      rotation: IDENTITY_QUATERNION,
      scale: { x: 1, y: 1, z: 1 },
    });
    position.x = 99;
    expect(transform.position.x).toBe(1);
  });
});

describe('normaliseOptionalTransform', () => {
  it('passes null through, because ReplaceDelta uses it to mean "keep the placement"', () => {
    expect(normaliseOptionalTransform(null)).toBeNull();
  });
});

describe('transformsEqual', () => {
  const base = {
    position: { x: 1, y: 2, z: 3 },
    rotation: IDENTITY_QUATERNION,
    scale: { x: 1, y: 1, z: 1 },
  };

  it('compares by value', () => {
    expect(transformsEqual(base, { ...base, position: { x: 1, y: 2, z: 3 } })).toBe(true);
    expect(transformsEqual(base, { ...base, position: { x: 1, y: 2, z: 4 } })).toBe(false);
  });
});

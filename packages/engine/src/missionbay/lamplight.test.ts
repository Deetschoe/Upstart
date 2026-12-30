import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { underLamps } from './lamplight.js';

function twoCorners(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 1, 0, 0]), 3));
  geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array([0.5, 0.5, 0.5, 0.5, 0.5, 0.5]), 3),
  );
  return geometry;
}

describe('underLamps', () => {
  it('warms what lies flat most, and gives the day back in the morning', () => {
    const geometry = twoCorners();
    const colour = geometry.getAttribute('color');
    const warm = underLamps(geometry);
    expect(warm(false)).toBe(false);
    expect(warm(true)).toBe(true);
    expect(colour.getX(0)).toBeGreaterThan(colour.getZ(0));
    expect(colour.getX(0)).toBeGreaterThan(colour.getX(1));
    expect(warm(true)).toBe(false);
    warm(false);
    expect(colour.getX(0)).toBe(0.5);
    expect(colour.getZ(1)).toBe(0.5);
  });
});

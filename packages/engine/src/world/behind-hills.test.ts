import { describe, expect, it } from 'vitest';

import { isBehindHills } from './behind-hills.js';

/** A ridge along `z` that is a hundred metres high, with a way through it. */
const ridge = (x: number, z: number): number =>
  Math.abs(z) > 20 && Math.abs(z) < 60 ? 0 : Math.max(0, 100 - Math.abs(x - 700) / 2);
const square = { minX: 1500, maxX: 2000, minZ: 300, maxZ: 800, maxY: 30 };

describe('what is behind a hill', () => {
  it('is not seen from the street', () => {
    expect(isBehindHills(ridge, { x: 0, y: 2, z: 500 }, square)).toBe(true);
    expect(isBehindHills(() => 0, { x: 0, y: 2, z: 500 }, square)).toBe(false);
  });

  it('is seen from above, and where a tower stands higher than the hill', () => {
    expect(isBehindHills(ridge, { x: 0, y: 200, z: 500 }, square)).toBe(false);
    expect(isBehindHills(ridge, { x: 0, y: 2, z: 500 }, { ...square, maxY: 260 })).toBe(false);
  });

  it('is seen when only a corner of it is', () => {
    const half = (x: number, z: number): number => (z > 500 ? ridge(x, z) : 0);
    expect(isBehindHills(half, { x: 0, y: 2, z: 550 }, square)).toBe(false);
  });
});

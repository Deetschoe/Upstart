import { describe, expect, it } from 'vitest';

import type { HeightGrid } from './land.js';
import { Shape, SKIN } from './shape.js';

const flat: HeightGrid = { x0: -40, z0: -40, dx: 40, dz: 40, cols: 3, rows: 3, node: () => 0 };
const along = { x: 0, z: 0, dx: 0, dz: 1, half: 5 };

function across(shape: Shape): readonly number[] {
  const surface = shape.geometry().getAttribute('surfaceA');
  return Array.from({ length: surface.count }, (_, n) => surface.getX(n));
}

describe('a surface laid on the ground', () => {
  it('is measured across a road from one edge to the other', () => {
    const shape = new Shape(0, 0, 0);
    // prettier-ignore
    shape.drape(flat, [[-5, -10], [-5, 10], [5, 10], [5, -10]], () => 0, 0x333333, SKIN.road, along);
    const values = across(shape);
    // Unsigned, both edges read +5 and so does everything drawn between them: all kerb, no road.
    expect(Math.min(...values)).toBeCloseTo(-5, 5);
    expect(Math.max(...values)).toBeCloseTo(5, 5);
  });

  it('is measured across a pavement from its kerb, on either side', () => {
    for (const side of [1, -1]) {
      const shape = new Shape(0, 0, 0);
      const inner = 5 * side;
      const outer = 8 * side;
      // prettier-ignore
      shape.drape(flat, [[inner, -10], [inner, 10], [outer, 10], [outer, -10]], () => 0, 0x999999, SKIN.pavement, { ...along, kerb: 5 });
      const values = across(shape);
      expect(values.length).toBeGreaterThan(0);
      expect(Math.min(...values)).toBeCloseTo(0, 5);
      expect(Math.max(...values)).toBeCloseTo(3, 5);
    }
  });
});

describe('a shape that takes over another', () => {
  it('holds the corners of both, in order, however many blocks they fill', () => {
    const far = new Shape(100, 0, 0);
    const near = new Shape(100, 0, 0);
    for (let n = 0; n < 5000; n += 1) far.corner(100 + n, 1, 2, 0xffffff, SKIN.road, n);
    for (let n = 0; n < 3000; n += 1) near.corner(100 - n, 3, 4, 0x000000, SKIN.sign, -n);
    far.append(near);
    near.corner(0, 0, 0, 0xffffff, SKIN.plain);
    far.corner(107, 5, 6, 0xffffff, SKIN.plain, 7);
    expect([far.vertices, near.vertices]).toEqual([8001, 1]);
    const geometry = far.geometry();
    const position = geometry.getAttribute('position');
    const surface = geometry.getAttribute('surfaceA');
    expect(position.count).toBe(8001);
    for (const n of [0, 2047, 2048, 4999])
      expect([position.getX(n), surface.getX(n)]).toEqual([n, n]);
    for (const n of [1, 2999]) {
      expect([position.getX(5000 + n), surface.getX(5000 + n)]).toEqual([-n, -n]);
    }
    expect([position.getX(8000), position.getY(8000), surface.getX(8000)]).toEqual([7, 5, 7]);
  });
});

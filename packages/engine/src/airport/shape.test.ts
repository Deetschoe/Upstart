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

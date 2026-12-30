import { describe, expect, it } from 'vitest';

import { YARDS_MARK } from '../../render/sf-ground-shader.js';
import { SF_SURFACE } from '../../render/sf-shader.js';
import type { DrawnCity } from '../../world/sf-furniture-plan.js';
import { plantYards } from './yard-trees.js';

/** Flat squares seen from above, each of a kind and with a mark. */
function town(
  squares: readonly {
    readonly at: readonly [number, number, number, number];
    readonly kind: number;
    readonly mark: number;
  }[],
): DrawnCity {
  const corners: number[] = [];
  const marks: number[] = [];
  const kinds: number[] = [];
  for (const { at, kind, mark } of squares) {
    const [x0, z0, x1, z1] = at;
    corners.push(x0, 5, z0, x1, 5, z0, x1, 5, z1, x0, 5, z0, x1, 5, z1, x0, 5, z1);
    for (let n = 0; n < 6; n += 1) marks.push(0, 0, mark, 0);
    kinds.push(kind, kind);
  }
  return {
    count: kinds.length,
    corners: new Float32Array(corners),
    marks: new Uint16Array(marks),
    kinds: new Uint8Array(kinds),
  };
}

describe('plantYards', () => {
  it('plants gardens and nothing else, away from the walls', () => {
    const trees = plantYards(
      town([
        { at: [0, 0, 200, 60], kind: SF_SURFACE.ground, mark: YARDS_MARK + 70 },
        { at: [0, 60, 200, 120], kind: SF_SURFACE.ground, mark: 0 },
        { at: [80, 20, 120, 40], kind: SF_SURFACE.shop, mark: 0 },
      ]),
    );
    expect(trees.length).toBeGreaterThan(15);
    for (const { x, y, z } of trees) {
      expect(y).toBeCloseTo(5);
      expect(z).toBeLessThan(60);
      expect(x > 78 && x < 122 && z > 18 && z < 42).toBe(false);
    }
  });
});

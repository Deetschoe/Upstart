import { describe, expect, it } from 'vitest';

import type { Survey } from '../../world/sf-land.js';
import type { Street } from '../../world/sf-streets.js';
import { buildStairs } from './stairs.js';

/** A hill that climbs `slope` metres in each metre to the east. */
const hill = (slope: number): Survey => ({
  cols: 11,
  rows: 11,
  minX: 0,
  minY: 0,
  stepX: 10,
  stepY: 10,
  heights: Float64Array.from({ length: 121 }, (_, at) => (at % 11) * 10 * slope),
});
const stairs: Street = {
  points: [
    { x: 20, y: 50 },
    { x: 50, y: 50 },
  ],
  halfM: 1.5,
  pavementM: 0,
  footpath: true,
  stairs: true,
  oneWay: false,
  traffic: null,
  start: null,
  end: null,
};

describe('buildStairs', () => {
  it('climbs a hill in level treads that never leave the ground by more than a step', () => {
    const slope = 0.4;
    const geometry = buildStairs([stairs], hill(slope), 1)!;
    const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
    const levels = new Set<number>();
    for (let at = 0; at < position.count; at += 1) {
      const isTread = normal.getZ(at) > 0.999 && Math.abs(position.getY(at) - 50) < 1.4;
      if (!isTread) continue;
      const over = position.getZ(at) - position.getX(at) * slope;
      expect(over).toBeGreaterThan(-0.05);
      expect(over).toBeLessThan(0.45);
      levels.add(Math.round(position.getZ(at) * 1000));
    }
    // 12 m up.
    expect(levels.size).toBeGreaterThan(65);
    expect(levels.size).toBeLessThan(80);
  });

  it('builds nothing on level ground, nor on a path that is no stairs', () => {
    expect(buildStairs([stairs], hill(0.01), 1)).toBeNull();
    expect(buildStairs([{ ...stairs, stairs: false }], hill(0.4), 1)).toBeNull();
  });
});

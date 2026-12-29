import { describe, expect, it } from 'vitest';

import { placeAt } from '../../bridge/bridge-plan.js';
import type { Way } from '../../world/sf-ways.js';
import { withAreas, type OpenData } from './index.js';

/** A way along the road of the bridge, whose tar is laid by the bridge itself. */
function wayAlong(from: number, to: number): Way {
  const points = Array.from({ length: 30 }, (_, n) => {
    const [x, z] = placeAt(from + ((to - from) * n) / 29, 0);
    return { x, y: -z };
  });
  return { points } as unknown as Way;
}

const waysLeftOf = (way: Way): readonly Way[] =>
  withAreas({
    survey: { cols: 1, minX: 0, minY: 0, stepX: 1, stepY: 1, heights: new Float32Array(1) },
    houses: [],
    shapes: [],
    ways: [way],
    placement: { offsetX: 0, offsetZ: 0, horizontalScale: 1 },
  } as unknown as OpenData).ways;

describe('a street that comes to a place built by hand', () => {
  it('ends at the line, whichever way round it is drawn', () => {
    for (const [from, to] of [
      [-1000, -700],
      [-700, -1000],
    ] as const) {
      const [left, ...more] = waysLeftOf(wayAlong(from, to));
      expect(more).toEqual([]);
      const [x, z] = placeAt(-700, 0);
      for (const end of [left?.points[0], left?.points.at(-1)]) {
        expect(Math.hypot((end?.x ?? x) - x, -(end?.y ?? -z) - z)).toBeGreaterThan(100);
      }
    }
  });

  it('is gone where all of it lies inside, and whole where none of it does', () => {
    expect(waysLeftOf(wayAlong(-800, -500))).toEqual([]);
    const outside = wayAlong(-1000, -900);
    expect(waysLeftOf(outside)[0]).toBe(outside);
  });
});

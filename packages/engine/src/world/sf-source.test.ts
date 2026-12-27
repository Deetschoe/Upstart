import { describe, expect, it } from 'vitest';

import { openWater } from './sf-source.js';
import type { Way } from './sf-ways.js';

const bridge = (toX: number, kind: Way['kind'] = 'avenue', level = 1): Way => ({
  kind,
  level,
  oneWay: false,
  lanes: 2,
  points: [
    { x: -2, y: 0 },
    { x: toX, y: 0 },
  ],
});
/** A creek from x = 0 to 100. */
const isCreek = (x: number): boolean => x > 0 && x < 100;

describe('openWater', () => {
  it('does not count what is under a bridge from shore to shore', () => {
    const isOpen = openWater([bridge(102)], isCreek);
    expect(isOpen(50, 5)).toBe(false);
    expect(isOpen(50, 60)).toBe(true);
    expect(isOpen(-10, 60)).toBe(false);
  });

  it.each([
    ['a bridge that ends out in the water', bridge(50)],
    ['a footbridge', bridge(102, 'path')],
    ['a street that is not a bridge', bridge(102, 'avenue', 0)],
  ])('counts what is under %s', (_, way) => {
    expect(openWater([way], isCreek)(50, 5)).toBe(true);
  });
});

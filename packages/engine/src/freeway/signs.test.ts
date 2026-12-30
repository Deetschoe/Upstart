import { describe, expect, it } from 'vitest';

import { pointOn } from './deck.js';
import { ceilingAt, decksAt, roadOf } from './plan.js';
import { ENTRIES, FREE_M, GANTRIES, WANTED_SIGNS } from './signs.js';

describe('the signs over the freeways', () => {
  it('all hang somewhere, on a parapet, over their own lanes', () => {
    expect(GANTRIES).toHaveLength(WANTED_SIGNS);
    for (const { road, at, signs, posts } of GANTRIES) {
      expect(posts.length, road).toBeGreaterThan(0);
      for (const { u } of signs) {
        expect(u, road).toBeGreaterThan(-at.left - 1);
        expect(u, road).toBeLessThan(at.right);
      }
    }
  });

  it('are high enough for a truck, and under no other deck', () => {
    expect(FREE_M).toBeGreaterThan(5);
    for (const { road, at } of GANTRIES) {
      const [x, y, z] = pointOn(at, 0);
      expect(ceilingAt(x, z, y + 1), road).toBeGreaterThan(y + FREE_M + 3);
    }
  });

  it('say at the foot of every ramp up where it goes, beside its lanes', () => {
    expect(ENTRIES).toHaveLength(8);
    for (const { road, at, u } of ENTRIES) {
      expect(Math.abs(u), road).toBeGreaterThan(at.half);
      const [x, , z] = pointOn(at, u);
      let isOnAnother = false;
      decksAt(x, z, (other) => (isOnAnother ||= other.road !== roadOf(road)));
      expect(isOnAnother, road).toBe(false);
    }
  });
});

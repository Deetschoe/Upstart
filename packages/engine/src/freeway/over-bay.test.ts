import { describe, expect, it } from 'vitest';

import { OVER_BAY, lowerAt, upperAt } from './over-bay.js';
import { depthOf, placeOn } from './plan.js';

const { leaves, out, back, arrives } = OVER_BAY;

describe('the road over the bay', () => {
  it('goes on from the decks without a step or a turn', () => {
    for (const [road, s, next, at] of [
      [leaves, leaves.longM, out, 0],
      [back, back.longM, arrives, 0],
    ] as const) {
      const [a, b] = [placeOn(road, s), placeOn(next, at)];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.1);
      expect(Math.abs(a.y - b.y)).toBeLessThan(0.05);
      expect(a.hx * b.hx + a.hz * b.hz).toBeGreaterThan(0.9995);
      expect(a.lanes).toBe(b.lanes);
    }
  });

  it('meets the backdrop where the skyway ends, and nowhere climbs like a hill', () => {
    expect(Math.abs(placeOn(leaves, leaves.longM).y - lowerAt(-716.5))).toBeLessThan(0.1);
    expect(Math.abs(placeOn(arrives, 0).y - upperAt(-761.5))).toBeLessThan(0.15);
    for (const road of [out, back]) {
      for (let s = 10; s < road.longM; s += 10) {
        expect(Math.abs(placeOn(road, s).y - placeOn(road, s - 10).y)).toBeLessThan(0.6);
      }
    }
  });

  it('leaves air for a lorry between the two', () => {
    for (let x = -716.5; x < 2400; x += 10) {
      expect(upperAt(x) - lowerAt(x) - 1.8).toBeGreaterThan(4.6);
    }
    expect(depthOf(placeOn(leaves, leaves.longM))).toBeLessThan(2);
  });
});

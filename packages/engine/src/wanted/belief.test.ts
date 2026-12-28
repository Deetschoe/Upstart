import { describe, expect, it } from 'vitest';

import { TIP_EVERY_S, TIP_FAR_M, TIP_NEAR_M, createBelief } from './belief.js';
import { WANTED } from './rules.js';

const HERE = { x: 100, z: -40, vx: 8, vz: 0 };
const FAR = { x: 2000, z: 900, vx: 8, vz: 0 };

describe('where the police think the player is', () => {
  it('is where they saw them last, however far they get', () => {
    const belief = createBelief(() => 0.5);
    belief.step(0.1, true, HERE, 40);
    expect(belief.known).toEqual(HERE);
    for (let s = 0; s < TIP_EVERY_S - 1; s += 1) {
      expect(belief.step(1, false, FAR, 41 + s)).toBe(false);
      expect(belief.known).toEqual({ x: 100, z: -40, vx: 0, vz: 0 });
    }
  });

  it('is somewhere round about after a call, and never the place itself', () => {
    let seed = 7;
    const belief = createBelief(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i += 1) {
      belief.step(0, true, HERE, 40);
      expect(belief.step(TIP_EVERY_S, false, FAR, 70)).toBe(true);
      const offM = Math.hypot(belief.known.x - FAR.x, belief.known.z - FAR.z);
      expect(offM).toBeGreaterThanOrEqual(TIP_NEAR_M - 1e-6);
      expect(offM).toBeLessThanOrEqual(TIP_FAR_M + 1e-6);
    }
  });

  it('gets no more calls once two minutes are over', () => {
    const belief = createBelief(() => 0.5);
    belief.step(0, true, HERE, 100);
    expect(belief.step(TIP_EVERY_S * 3, false, FAR, WANTED.leastS + 1)).toBe(false);
    expect(belief.known.x).toBe(HERE.x);
  });
});

import { describe, expect, it } from 'vitest';

import { nudged } from './nudge.js';

const state = { x: 10, z: 20, headingRad: 1, speedMps: 0, steerRad: 0.2 };

describe('nudged', () => {
  it('moves and turns, and keeps the rest', () => {
    expect(nudged(state, 1, -2, 0.1)).toEqual({ ...state, x: 11, z: 18, headingRad: 1.1 });
  });

  it('goes no further than the walls let it', () => {
    const wall = nudged(state, 5, 0, 0, (pose) => ({
      ...pose,
      x: Math.min(pose.x, 11),
      speedMps: 3,
    }));
    expect(wall.x).toBe(11);
    expect(wall.speedMps).toBe(0);
  });
});

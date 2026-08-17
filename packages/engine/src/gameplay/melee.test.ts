import { describe, expect, it } from 'vitest';

import { PUNCH_REACH_M, nearestInArc, withinPunchArc } from './melee.js';

const ORIGIN = { x: 0, z: 0 };
/** Heading 0 faces +z, the way the controller builds directions: (sin, cos). */
const FACING_PLUS_Z = 0;

describe('withinPunchArc', () => {
  it('accepts a target just inside reach and rejects one just past it', () => {
    expect(withinPunchArc(ORIGIN, FACING_PLUS_Z, { x: 0, z: 1.89 })).toBe(true);
    expect(withinPunchArc(ORIGIN, FACING_PLUS_Z, { x: 0, z: 1.91 })).toBe(false);
  });

  it('rejects a target behind you at any range', () => {
    expect(withinPunchArc(ORIGIN, FACING_PLUS_Z, { x: 0, z: -1 })).toBe(false);
    expect(withinPunchArc(ORIGIN, FACING_PLUS_Z, { x: 0, z: -0.5 })).toBe(false);
  });

  it('skips the arc test for a target you are standing inside', () => {
    // No meaningful direction to it; floating-point noise must not decide the hit.
    expect(withinPunchArc(ORIGIN, FACING_PLUS_Z, { x: 0, z: 0 })).toBe(true);
  });

  it('respects the heading, not the axes', () => {
    const west = Math.PI / 2; // sin=1, cos=0 → facing +x
    expect(withinPunchArc(ORIGIN, west, { x: 1.5, z: 0 })).toBe(true);
    expect(withinPunchArc(ORIGIN, west, { x: -1.5, z: 0 })).toBe(false);
  });
});

describe('nearestInArc', () => {
  it('chooses the player at 1.0 m over the bag at 1.5 m — one swing, one victim', () => {
    const candidates: readonly [string, { x: number; z: number }][] = [
      ['bag', { x: 0, z: 1.5 }],
      ['player', { x: 0, z: 1.0 }],
    ];
    const hit = nearestInArc(ORIGIN, FACING_PLUS_Z, candidates);
    expect(hit?.target).toBe('player');
    expect(hit?.distanceM).toBeCloseTo(1.0);
  });

  it('ignores candidates outside the arc or reach entirely', () => {
    const candidates: readonly [string, { x: number; z: number }][] = [
      ['behind', { x: 0, z: -0.5 }],
      ['tooFar', { x: 0, z: PUNCH_REACH_M + 0.1 }],
    ];
    expect(nearestInArc(ORIGIN, FACING_PLUS_Z, candidates)).toBeNull();
  });
});

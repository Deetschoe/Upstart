import { describe, expect, it } from 'vitest';

import { PUNCH_REACH_M, headingToTarget, nearestInArc, withinPunchArc } from './melee.js';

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

  it('does not reach through the ceiling to the street above a shop', () => {
    const inTheShop = { x: 0, y: -120, z: 0 };
    const overhead = { x: 0, y: 14, z: 1 };
    const besideThem = { x: 0, y: -120, z: 1 };
    expect(withinPunchArc(inTheShop, FACING_PLUS_Z, overhead)).toBe(false);
    expect(withinPunchArc(inTheShop, FACING_PLUS_Z, besideThem)).toBe(true);
    expect(headingToTarget(inTheShop, 1, [overhead], Math.PI)).toBeNull();
    expect(headingToTarget(inTheShop, 1, [besideThem], Math.PI)).toBeCloseTo(0);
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

describe('headingToTarget', () => {
  const behind = { x: 0, z: -1 };
  const beside = { x: 1, z: 0 };

  it('turns a standing player to what is beside or behind them', () => {
    expect(headingToTarget(ORIGIN, FACING_PLUS_Z, [beside], Math.PI)).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(headingToTarget(ORIGIN, FACING_PLUS_Z, [behind], Math.PI) ?? 0)).toBeCloseTo(
      Math.PI,
    );
  });

  it('does not spin a moving player round, and leaves an empty street alone', () => {
    expect(headingToTarget(ORIGIN, FACING_PLUS_Z, [behind], Math.PI / 2)).toBeNull();
    expect(headingToTarget(ORIGIN, FACING_PLUS_Z, [{ x: 0, z: 3 }], Math.PI)).toBeNull();
  });

  it('prefers what is in front over something slightly nearer behind', () => {
    const ahead = { x: 0, z: 1.4 };
    expect(headingToTarget(ORIGIN, FACING_PLUS_Z, [behind, ahead], Math.PI)).toBeCloseTo(0);
  });
});

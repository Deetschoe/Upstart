import { describe, expect, it } from 'vitest';

import { createStance } from './stance.js';

const CAR = { halfBaseM: 1.35, halfTrackM: 0.79 };

describe('how a car stands on the road', () => {
  it('is level on the flat', () => {
    const stance = createStance(CAR, () => 4);
    stance.settle(10, 20, 1, 0);
    expect(stance.y).toBeCloseTo(4);
    expect(stance.pitchRad).toBeCloseTo(0);
    expect(stance.rollRad).toBeCloseTo(0);
  });

  it('points its nose up the hill, and down it the other way', () => {
    const uphill = createStance(CAR, (_x, z) => z * 0.2);
    uphill.settle(0, 0, 0, 0);
    expect(uphill.pitchRad).toBeCloseTo(Math.atan(0.2));
    const downhill = createStance(CAR, (_x, z) => z * 0.2);
    downhill.settle(0, 0, Math.PI, 0);
    expect(downhill.pitchRad).toBeCloseTo(-Math.atan(0.2));
  });

  it('lifts its left side across a slope that rises to the left', () => {
    // Heading 0 looks along +z, and the left of that is +x.
    const stance = createStance(CAR, (x) => x * 0.1);
    stance.settle(0, 0, 0, 0);
    expect(stance.rollRad).toBeCloseTo(Math.atan(0.1));
    expect(stance.pitchRad).toBeCloseTo(0);
  });

  it('does not trail behind a hill it is driving up', () => {
    const stance = createStance(CAR, (_x, z) => z * 0.3);
    stance.settle(0, 0, 0, 0);
    for (let z = 0; z < 60; z += 0.4) stance.settle(0, z, 0, 1 / 60);
    stance.settle(0, 60, 0, 1 / 60);
    expect(Math.abs(stance.y - 18)).toBeLessThan(0.03);
  });

  it('takes a new place at once', () => {
    const stance = createStance(CAR, (x) => (x > 100 ? 50 : 0));
    stance.settle(0, 0, 0, 1 / 60);
    stance.settle(200, 0, 0, 1 / 60);
    expect(stance.y).toBeCloseTo(50);
  });

  it('never stands a car on its nose at a wall', () => {
    const stance = createStance(CAR, (_x, z) => (z > 1 ? 9 : 0));
    stance.settle(0, 0, 0, 0);
    expect(stance.pitchRad).toBeLessThan(0.5);
  });

  it('stays in the street with a wheel under a roof', () => {
    for (const edge of [0.7, 0.3]) {
      const stance = createStance(CAR, (x, z) => (x > edge ? 14 : 3 + z * 0.2));
      stance.settle(0, 0, 0, 0);
      expect(stance.y).toBeCloseTo(3);
      expect(stance.pitchRad).toBeCloseTo(Math.atan(0.2));
      expect(stance.rollRad).toBeCloseTo(0);
      stance.settle(0, 0, 0.6, 0);
      expect(stance.y).toBeCloseTo(3);
    }
  });

  it('leans a bike neither way', () => {
    const stance = createStance({ halfBaseM: 0.53, halfTrackM: 0 }, (x, z) => x + z * 0.1);
    stance.settle(0, 0, 0, 0);
    expect(stance.rollRad).toBe(0);
    expect(stance.pitchRad).toBeCloseTo(Math.atan(0.1));
  });
});

import { describe, expect, it } from 'vitest';
import { dodgeSide, isStruck, type Ride } from './danger.js';
import { startTumble, stepTumble } from './tumble.js';

const ride = (changes: Partial<Ride> = {}): Ride => ({
  kind: 'car',
  x: 0,
  z: 0,
  headingRad: 0,
  speedMps: 10,
  ...changes,
});

describe('being run over', () => {
  it('goes the way of the car, comes down, and stops', () => {
    const body = startTumble({ x: 0, y: 2, z: 0 }, 0, 1, 14, 0);
    let highest = 0;
    let thumps = 0;
    let seconds = 0;
    while (!body.resting && seconds < 10) {
      thumps += stepTumble(body, 1 / 60, 2) > 1.5 ? 1 : 0;
      highest = Math.max(highest, body.y - 2);
      seconds += 1 / 60;
    }
    expect(seconds).toBeLessThan(4);
    expect(highest).toBeGreaterThan(0.6);
    expect(highest).toBeLessThan(3);
    expect(thumps).toBeGreaterThan(0);
    expect(body.z).toBeGreaterThan(3);
    expect(body.z).toBeLessThan(16);
    expect(body.y).toBe(2);
    // Whole turns, or they would lie there on their head.
    expect(Math.abs(Math.cos(body.pitch) - 1)).toBeLessThan(1e-6);
  });

  it('lands further down a hill, and not inside one', () => {
    const body = startTumble({ x: 0, y: 0, z: 0 }, 1, 0, 10, 0);
    for (let step = 0; step < 600; step += 1) {
      stepTumble(body, 1 / 60, body.x * -0.2);
      expect(body.y).toBeGreaterThanOrEqual(body.x * -0.2 - 0.05);
    }
    expect(body.resting).toBe(true);
  });
});

describe('danger', () => {
  it('is in front of the bumper, and only when it moves', () => {
    expect(isStruck(ride(), 0, 2, 1 / 60)).toBe(true);
    expect(isStruck(ride({ speedMps: 1 }), 0, 2, 1 / 60)).toBe(false);
    expect(isStruck(ride(), 3, 2, 1 / 60)).toBe(false);
    expect(isStruck(ride(), 0, 12, 1 / 60)).toBe(false);
  });

  it('is jumped away from on the near side', () => {
    expect(dodgeSide(ride(), 0.5, 8)).toBe(1);
    expect(dodgeSide(ride(), -0.5, 8)).toBe(-1);
    expect(dodgeSide(ride(), 0.5, -8)).toBe(0);
    expect(dodgeSide(ride({ speedMps: 3 }), 0.5, 2.5)).toBe(0);
    expect(dodgeSide(ride(), 9, 8)).toBe(0);
    // Reversing is driving the other way.
    expect(dodgeSide(ride({ speedMps: -10 }), 0.5, -7)).not.toBe(0);
  });
});

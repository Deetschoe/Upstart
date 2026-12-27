import { describe, expect, it, vi } from 'vitest';
import type { WorldHost } from '../runtime/world-layer.js';
import { createStanding, MOST_AWAY_M, type StandingHooks } from './standing.js';

/** A street without walls, where whatever is pushed goes where it is pushed. */
function street(mayPush = true) {
  const at = { x: 0, z: 0, headingRad: 0 };
  const push = vi.fn<NonNullable<WorldHost['push']>>((_what, dx, dz, turnRad) => {
    if (!mayPush) return null;
    at.x += dx;
    at.z += dz;
    at.headingRad += turnRad;
    return { x: at.x, z: at.z, headingRad: at.headingRad };
  });
  const crash = vi.fn();
  const clang = vi.fn();
  const hooks: StandingHooks = {
    host: {
      push,
      footprintsNear: () => [],
      isRoad: () => true,
      streetAt: () => 0,
    },
    haptics: { crash },
    clang,
    others: () => [],
  };
  return { it: createStanding(0.95, 2.2, hooks), at, push, crash, clang };
}

describe('a vehicle that is pushed out of the road', () => {
  it('goes no further than a short walk from where it was left', () => {
    const { it: car, at } = street();
    car.see(0, 0, 0, 0, 'car');
    let pushes = 0;
    while (car.push(0.1, 0, 0) && pushes < 1000) {
      pushes += 1;
      car.see(at.x, at.z, at.headingRad, 0, 'car');
    }
    expect(at.x).toBeGreaterThan(MOST_AWAY_M - 0.5);
    expect(at.x).toBeLessThanOrEqual(MOST_AWAY_M);
    // Back the way it came is always allowed.
    expect(car.push(-0.1, 0, 0)).toBe(true);
  });

  it('counts from the new place once somebody has driven it', () => {
    const { it: car, at } = street();
    car.see(0, 0, 0, 0, 'car');
    at.x = 40;
    car.see(40, 0, 0, 0, 'car');
    expect(car.push(0.1, 0, 0)).toBe(true);
  });

  it('stays put where the game does not lend it out, as in a shared mission', () => {
    const { it: car, at } = street(false);
    car.see(0, 0, 0, 0, 'car');
    expect(car.push(0.1, 0, 0)).toBe(false);
    expect(at.x).toBe(0);
  });

  it('is felt in the hands only by whoever sits in it, and harder from a bus', () => {
    const { it: car, crash, clang } = street();
    car.see(0, 0, 0, 0, 'car');
    car.hit('sedan', 0, 0, 2.5);
    expect(clang).toHaveBeenCalledTimes(1);
    expect(crash).not.toHaveBeenCalled();
    car.see(0, 0, 0, 0, 'ride');
    car.hit('sedan', 0, 0, 2.5);
    car.hit('bus', 0, 0, 2.5);
    expect(crash.mock.calls[1]?.[0]).toBeGreaterThan(Number(crash.mock.calls[0]?.[0]));
  });
});

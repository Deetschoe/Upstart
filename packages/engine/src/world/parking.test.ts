import { describe, expect, it } from 'vitest';

import { KERB_SPOTS, carSpotNear, isClearOfPosts } from './parking.js';

describe('carSpotNear', () => {
  it('puts the car at the kerb of the street the session starts on', () => {
    expect(carSpotNear(-119, 1625)).toBe(KERB_SPOTS[0]);
    expect(carSpotNear(-213.6, 1701.6)).toBe(KERB_SPOTS[1]);
  });

  it('leaves it a step away where no kerb is known', () => {
    expect(carSpotNear(0, 0)).toEqual({ startX: 6, startZ: 4, startHeadingRad: 0 });
  });

  it('never parks on whoever is starting the story', () => {
    // Chapter one's own start, and half a car's length with room to walk round it.
    for (const spot of KERB_SPOTS) {
      expect(Math.hypot(spot.startX + 111, spot.startZ - 1625)).toBeGreaterThan(4);
    }
  });
});

describe('isClearOfPosts', () => {
  const car = { x: 10, z: 20, headingRad: 0.6 };
  const fromCar = (across: number, along: number): { x: number; z: number } => ({
    x: car.x + Math.cos(car.headingRad) * across + Math.sin(car.headingRad) * along,
    z: car.z - Math.sin(car.headingRad) * across + Math.cos(car.headingRad) * along,
  });

  it('refuses a spot with a trunk through the bonnet', () => {
    expect(isClearOfPosts(car, [fromCar(0, 1.8)])).toBe(false);
    expect(isClearOfPosts(car, [fromCar(-1, -2)])).toBe(false);
  });

  it('parks beside a tree and nose to tail with one', () => {
    expect(isClearOfPosts(car, [fromCar(1.6, 0), fromCar(0, 3), fromCar(-1.6, 2)])).toBe(true);
  });
});

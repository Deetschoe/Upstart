import { describe, expect, it } from 'vitest';

import { findStepOut } from './step-out.js';

const FROM = { x: 0, z: 0, headingRad: 0 };
const REACH = { sideM: 1.6, endM: 3, door: 1 } as const;

describe('getting out', () => {
  it('uses the left door, which is +x when the car looks along +z', () => {
    const spot = findStepOut(FROM, REACH, () => true);
    expect(spot.x).toBeCloseTo(1.6);
    expect(spot.z).toBeCloseTo(0);
  });

  it('comes out at the front of a bus, on either side', () => {
    const bus = { ...REACH, endM: 5.8, doorM: 4.2 };
    expect(findStepOut(FROM, bus, () => true).z).toBeCloseTo(4.2);
    expect(findStepOut(FROM, bus, (x) => x < 1)).toEqual({ x: -1.6, z: 4.2 });
    expect(findStepOut(FROM, bus, () => false).z).toBeCloseTo(4.2);
  });

  it('uses the other door beside a wall', () => {
    expect(findStepOut(FROM, REACH, (x) => x < 1).x).toBeCloseTo(-1.6);
  });

  it('turns with the car', () => {
    const spot = findStepOut({ ...FROM, headingRad: Math.PI / 2 }, REACH, () => true);
    expect(spot.x).toBeCloseTo(0);
    expect(spot.z).toBeCloseTo(-1.6);
  });

  it('goes out over the boot in an alley', () => {
    const spot = findStepOut(FROM, REACH, (x) => Math.abs(x) < 1);
    expect(spot.x).toBeCloseTo(0);
    expect(spot.z).toBeCloseTo(-3);
  });

  it('looks further out before it gives up, and then opens its own door', () => {
    expect(findStepOut(FROM, REACH, (x) => x > 2).x).toBeCloseTo(2.3);
    expect(findStepOut(FROM, REACH, () => false).x).toBeCloseTo(1.6);
  });
});

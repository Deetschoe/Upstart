import { describe, expect, it } from 'vitest';

import { resolveCarCollision, type Blocker, type CarExtents, type CarPose } from './collision.js';

/** Roof height. The car never reads it — it cannot leave the ground — but it is part of
 * a `Blocker`, and a fixture that omitted it would only prove the type was optional. */
const ROOF_M = 20;

/** The runtime's car, so these tests fail if the shell is ever resized out from under them. */
const CAR: CarExtents = { halfWidthM: 0.95, halfLengthM: 2.2 };

/** A 20 m building with its south face at z = 0, sitting astride the origin in x. */
const BUILDING: Blocker = { minX: -10, maxX: 10, minZ: 0, maxZ: 20, maxY: ROOF_M };

function pose(overrides: Partial<CarPose> = {}): CarPose {
  // Heading 0 faces +z (South), so a car at negative z is driving at the building's face.
  return { x: 0, z: -10, headingRad: 0, speedMps: 10, ...overrides };
}

/** Distance from the car's centre to the nearest point of the building footprint. */
function gap(result: CarPose, blocker: Blocker = BUILDING): number {
  const nearestX = Math.min(Math.max(result.x, blocker.minX), blocker.maxX);
  const nearestZ = Math.min(Math.max(result.z, blocker.minZ), blocker.maxZ);
  return Math.hypot(result.x - nearestX, result.z - nearestZ);
}

describe('resolveCarCollision', () => {
  it('leaves a car in open street exactly as it found it', () => {
    const clear = pose();
    expect(resolveCarCollision(clear, CAR, [BUILDING])).toBe(clear);
  });

  it('does no work when nothing is built nearby', () => {
    const clear = pose({ z: 5 });
    expect(resolveCarCollision(clear, CAR, [])).toBe(clear);
  });

  it('pushes a car that ended the step inside a building back out of it', () => {
    // Two metres past the face — a step the integrator would happily produce at 30 m/s.
    const result = resolveCarCollision(pose({ z: 2 }), CAR, [BUILDING]);

    expect(result.z).toBeLessThan(0);
    expect(gap(result)).toBeGreaterThan(0);
  });

  it('stops a head-on impact dead', () => {
    const result = resolveCarCollision(pose({ z: 1 }), CAR, [BUILDING]);

    expect(result.speedMps).toBeCloseTo(0, 6);
  });

  it('costs a sideswipe almost nothing, so a narrow street stays driveable', () => {
    // Driving South along the building's east face: the push is East, the travel is South,
    // and the two are perpendicular.
    const alongside: Blocker = { minX: 0, maxX: 20, minZ: -50, maxZ: 50, maxY: ROOF_M };
    const result = resolveCarCollision({ x: 0.5, z: 0, headingRad: 0, speedMps: 10 }, CAR, [
      alongside,
    ]);

    expect(result.speedMps).toBeCloseTo(10, 6);
    expect(result.x).toBeLessThan(0);
  });

  it('keeps the whole car out, not just its centre', () => {
    // Centre 1.5 m clear of the face, which is inside the 2.2 m nose. A centre-only test
    // passes this and draws the bonnet through the wall.
    const result = resolveCarCollision(pose({ z: -1.5 }), CAR, [BUILDING]);

    expect(result.z).toBeLessThan(-1.5);
  });

  it('resolves an inside corner without leaving the car in the other wall', () => {
    // An L: the car is tucked into the notch where the two arms meet.
    const north: Blocker = { minX: -20, maxX: 20, minZ: 0, maxZ: 20, maxY: ROOF_M };
    const east: Blocker = { minX: 0, maxX: 20, minZ: -20, maxZ: 20, maxY: ROOF_M };
    const result = resolveCarCollision({ x: -0.2, z: -0.2, headingRad: 0, speedMps: 6 }, CAR, [
      north,
      east,
    ]);

    expect(gap(result, north)).toBeGreaterThan(0);
    expect(gap(result, east)).toBeGreaterThan(0);
  });

  it('escapes a car buried past the centre of a building', () => {
    // Deep enough that the closest-point direction is degenerate and the nearest-face
    // branch has to carry it. Without that branch this divides by zero and returns NaN,
    // which propagates into the camera and black-screens the game.
    const result = resolveCarCollision(pose({ z: 4 }), CAR, [BUILDING]);

    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
    expect(gap(result)).toBeGreaterThan(0);
  });

  it('reverses out of a wall it backed into', () => {
    // Backing North into a building that is South of the car: heading still faces South,
    // speed is negative, so the impact is just as square as driving forwards.
    const behind: Blocker = { minX: -10, maxX: 10, minZ: -20, maxZ: 0, maxY: ROOF_M };
    const result = resolveCarCollision({ x: 0, z: 0.5, headingRad: 0, speedMps: -8 }, CAR, [
      behind,
    ]);

    expect(result.speedMps).toBeCloseTo(0, 6);
    expect(result.z).toBeGreaterThan(0.5);
  });

  it('never turns the car', () => {
    const result = resolveCarCollision(pose({ z: 2, headingRad: 0.7 }), CAR, [BUILDING]);

    expect(result.headingRad).toBe(0.7);
  });

  it('holds the car clear across a sweep into the face', () => {
    // The property that actually matters: for every approach the integrator could produce,
    // the resolved pose is outside the building. One failing z here is one place the car
    // ends up inside a wall.
    for (let z = -3; z <= 6; z += 0.25) {
      const result = resolveCarCollision(pose({ z }), CAR, [BUILDING]);
      expect(gap(result)).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(result.z)).toBe(true);
    }
  });
});

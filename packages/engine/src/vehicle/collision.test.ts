import { describe, expect, it } from 'vitest';

import {
  bounceFraction,
  resolveCarCollision,
  type Blocker,
  type CarExtents,
  type CarPose,
} from './collision.js';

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

  it('only bumps into what drives the same way, and stops at what comes towards it', () => {
    const at = pose({ z: -2, speedMps: 24 });
    const hit = (z: number): number =>
      resolveCarCollision(at, CAR, [{ ...BUILDING, goes: { x: 0, z } }]).speedMps;
    expect(hit(20)).toBeCloseTo(20, 1);
    expect(hit(26)).toBeCloseTo(24, 6);
    expect(hit(-20)).toBe(resolveCarCollision(at, CAR, [BUILDING]).speedMps);
    // Between it and a wall there is the wall.
    expect(resolveCarCollision(at, CAR, [{ ...BUILDING, goes: { x: 0, z: 20 } }, BUILDING]).speedMps).toBeLessThan(1); // prettier-ignore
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

  it('throws a head-on impact back off the wall', () => {
    const result = resolveCarCollision(pose({ z: 1 }), CAR, [BUILDING]);

    // Reversed, and only a fraction of what went in — a crash, not a trampoline.
    expect(result.speedMps).toBeLessThan(0);
    expect(Math.abs(result.speedMps)).toBeLessThan(1);
  });

  it('bounces harder the faster the car was going', () => {
    const slow = resolveCarCollision(pose({ z: 1, speedMps: 12 }), CAR, [BUILDING]);
    const fast = resolveCarCollision(pose({ z: 1, speedMps: 45 }), CAR, [BUILDING]);

    expect(Math.abs(fast.speedMps)).toBeGreaterThan(4 * Math.abs(slow.speedMps));
  });

  it('caps the rebound above the game speed the curve is scaled to', () => {
    // Drunk driving raises the top speed past 45. The bounce holds rather than growing
    // without bound, so an off-tuning car cannot be flung across the block.
    const full = resolveCarCollision(pose({ z: 1, speedMps: 45 }), CAR, [BUILDING]);
    const beyond = resolveCarCollision(pose({ z: 1, speedMps: 60 }), CAR, [BUILDING]);

    expect(Math.abs(beyond.speedMps) / 60).toBeCloseTo(Math.abs(full.speedMps) / 45, 6);
  });

  it('stops a parking-speed nudge dead instead of buzzing against the wall', () => {
    // A car held on the throttle re-collides every frame. Any rebound down here is a car
    // that vibrates against the building at 60 Hz, so below the floor it simply stops.
    const result = resolveCarCollision(pose({ z: 1, speedMps: 3 }), CAR, [BUILDING]);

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

    // Rebounding from a reverse impact means driving forwards again: the sign flips.
    expect(result.speedMps).toBeGreaterThan(0);
    expect(result.speedMps).toBeLessThan(1);
    expect(result.z).toBeGreaterThan(0.5);
  });

  it('turns the nose along the wall, and only while it is moving into it', () => {
    const heading = (speedMps: number, headingRad: number): number =>
      resolveCarCollision(pose({ z: 2.5, headingRad, speedMps }), CAR, [BUILDING]).headingRad;

    // The building is ahead, so lying along its face is a quarter turn either way.
    expect(heading(10, 1)).toBeGreaterThan(1);
    expect(heading(10, -1)).toBeLessThan(-1);
    expect(heading(10, 1) - 1).toBeLessThan(0.09);
    expect(heading(0, 1)).toBe(1);
    // Square on there is no side to turn to.
    expect(heading(10, 0.1)).toBe(0.1);
  });

  it('gets along a wall it is steered and driven into', () => {
    // On the throttle with the wheel held over: what crawled at 0.2 m/s and read as stuck.
    let car = pose({ x: -9, z: -1.2, headingRad: Math.PI / 2 - 0.4, speedMps: 8 });
    const wall = { minX: -1000, maxX: 1000, minZ: 0, maxZ: 10, maxY: 10 };
    const from = car.x;
    for (let frame = 0; frame < 180; frame += 1) {
      const headingRad = car.headingRad - 0.012;
      const speedMps = car.speedMps + 6 / 60;
      const ahead = {
        x: car.x + (Math.sin(headingRad) * speedMps) / 60,
        z: car.z + (Math.cos(headingRad) * speedMps) / 60,
        headingRad,
        speedMps,
      };
      car = { ...ahead, ...resolveCarCollision(ahead, CAR, [wall]) };
      expect(car.z).toBeLessThan(-0.9);
    }
    expect(car.speedMps).toBeGreaterThan(2);
    expect(car.x - from).toBeGreaterThan(8);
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

describe('a car sliding along a tilted street', () => {
  const TILT_RAD = 0.078;
  const sin = Math.sin(TILT_RAD);
  const cos = Math.cos(TILT_RAD);
  /** Three shops in a row whose fronts face +x and run 90 m, flush but for a 10 cm step. */
  const shops: Blocker[] = [0, 1, 2].map((shop) => {
    const face = shop === 1 ? 0.1 : 0;
    const corners = [
      [face, shop * 30],
      [face, shop * 30 + 30],
      [-20, shop * 30 + 30],
      [-20, shop * 30],
    ].map(([out = 0, along = 0]) => [out * cos + along * sin, -out * sin + along * cos]);
    const xs = corners.map((corner) => corner[0] ?? 0);
    const zs = corners.map((corner) => corner[1] ?? 0);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
      maxY: ROOF_M,
      outline: Float64Array.from(
        corners.flatMap((corner, index) => [
          ...corner,
          ...(corners[(index + 1) % corners.length] ?? []),
        ]),
      ),
    };
  });

  it('neither sticks nor shakes against the fronts', () => {
    // Nosed six degrees into the wall and held on the throttle at 10 m/s for eight seconds.
    const headingRad = TILT_RAD - 0.1;
    let x = 1.2 * cos + 4 * sin;
    let z = -1.2 * sin + 4 * cos;
    let previous = 4;
    const outs: number[] = [];
    for (let frame = 0; frame < 480 && previous < 84; frame += 1) {
      const step = 10 / 60;
      const result = resolveCarCollision(
        {
          x: x + Math.sin(headingRad) * step,
          z: z + Math.cos(headingRad) * step,
          headingRad,
          speedMps: 10,
        },
        CAR,
        shops,
      );
      ({ x, z } = result);
      const along = x * sin + z * cos;
      expect(along - previous).toBeGreaterThan(step * 0.8);
      // A flat front costs next to nothing. The step clips a corner, which costs speed, once,
      // but never stops the car.
      const atStep = along > 25 && along < 32;
      expect(result.speedMps).toBeGreaterThan(atStep ? 5.5 : 9);
      previous = along;
      outs.push(x * cos - z * sin);
    }
    expect(previous).toBeGreaterThan(80);
    const settled = outs.slice(60);
    // The 10 cm step is the only thing that moves it sideways, and never by a jolt.
    expect(Math.max(...settled) - Math.min(...settled)).toBeLessThan(0.12);
    settled.forEach((out, index) => {
      expect(Math.abs(out - (settled[index - 1] ?? out))).toBeLessThan(0.06);
    });
  });
});

describe('bounceFraction', () => {
  it('returns nothing at or below the parking floor', () => {
    expect(bounceFraction(0)).toBe(0);
    expect(bounceFraction(5)).toBe(0);
  });

  it('refuses a NaN closing speed rather than passing it on', () => {
    // A degenerate blocker can produce one, and a NaN speed reaches the camera and
    // black-screens the game a frame later.
    expect(bounceFraction(Number.NaN)).toBe(0);
  });

  it('rises monotonically from the floor to full speed', () => {
    let previous = 0;
    for (let speed = 5; speed <= 45; speed += 1) {
      const bounce = bounceFraction(speed);
      expect(bounce).toBeGreaterThanOrEqual(previous);
      previous = bounce;
    }
    expect(previous).toBeCloseTo(0.28, 6);
  });

  it('keeps street-speed bumps closer to a nudge than to a crash', () => {
    // The point of squaring the ramp: half the speed range should not buy half the drama.
    expect(bounceFraction(25)).toBeLessThan(bounceFraction(45) / 2);
  });

  it('stops growing past the speed the curve is scaled to', () => {
    expect(bounceFraction(200)).toBe(bounceFraction(45));
  });
});

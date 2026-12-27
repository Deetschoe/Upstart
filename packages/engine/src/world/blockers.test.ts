import { describe, expect, it } from 'vitest';

import {
  pushOut,
  pushOutOfBox,
  resolveWalkerCollision,
  wallAhead,
  type Blocker,
  type WalkerPose,
} from './blockers.js';

/** Pavement height in the Mission, so the numbers here are the ones the game actually sees. */
const STREET_Y = 12;
const ROOF_Y = 32;

/** A 20 m building with its south face at z = 0, sitting astride the origin in x. */
const BUILDING: Blocker = { minX: -10, maxX: 10, minZ: 0, maxZ: 20, maxY: ROOF_Y };

/** The runtime's character radius. */
const WALKER_M = 0.35;

/** Distance from the walker's centre to the nearest point of the footprint. */
function gap(pose: WalkerPose, blocker: Blocker = BUILDING): number {
  const nearestX = Math.min(Math.max(pose.x, blocker.minX), blocker.maxX);
  const nearestZ = Math.min(Math.max(pose.z, blocker.minZ), blocker.maxZ);
  return Math.hypot(pose.x - nearestX, pose.z - nearestZ);
}

describe('pushOutOfBox', () => {
  it('leaves a point outside the radius alone', () => {
    expect(pushOutOfBox(0, -5, WALKER_M, BUILDING)).toBeNull();
  });

  it('pushes out along the shortest axis from just inside a face', () => {
    const push = pushOutOfBox(0, -0.1, WALKER_M, BUILDING);

    expect(push?.x).toBeCloseTo(0, 6);
    expect(push?.z).toBeCloseTo(-0.25, 6);
  });

  it('leaves by the nearest face when the centre is buried', () => {
    // The closest point is the centre itself, so there is no direction to normalise. A
    // division by zero here returns NaN, and NaN in a position black-screens the game.
    const push = pushOutOfBox(0, 2, WALKER_M, BUILDING);

    expect(Number.isFinite(push?.x)).toBe(true);
    expect(Number.isFinite(push?.z)).toBe(true);
    expect(2 + (push?.z ?? 0)).toBeLessThan(0);
  });
});

describe('resolveWalkerCollision', () => {
  it('returns the same pose in an empty world, so a clear step costs nothing', () => {
    const clear = { x: 0, z: -5 };

    expect(resolveWalkerCollision(clear, STREET_Y, WALKER_M, [])).toBe(clear);
  });

  it('returns the same pose when nothing is touched', () => {
    const clear = { x: 0, z: -5 };

    expect(resolveWalkerCollision(clear, STREET_Y, WALKER_M, [BUILDING])).toBe(clear);
  });

  it('pushes a walker who stepped into a wall back out of it', () => {
    // This is the bug it exists for: without it the character keeps its x/z, the ground
    // probe finds the roof above, and the step snaps them 20 m up the side of the building.
    const result = resolveWalkerCollision({ x: 0, z: 0.2 }, STREET_Y, WALKER_M, [BUILDING]);

    expect(result.z).toBeLessThan(0);
    expect(gap(result)).toBeGreaterThan(0);
  });

  it('keeps the whole walker out, not just their centre', () => {
    const result = resolveWalkerCollision({ x: 0, z: -0.2 }, STREET_Y, WALKER_M, [BUILDING]);

    expect(result.z).toBeLessThanOrEqual(-WALKER_M);
  });

  it('slides along a wall instead of stopping against it', () => {
    // Walking South down the east face. The push is East and the travel is South, so the
    // z the caller arrived with survives untouched — that is what makes a wall slideable.
    const face: Blocker = { minX: 0, maxX: 20, minZ: -50, maxZ: 50, maxY: ROOF_Y };
    const result = resolveWalkerCollision({ x: -0.2, z: 4 }, STREET_Y, WALKER_M, [face]);

    expect(result.z).toBe(4);
    expect(result.x).toBeLessThan(-0.2);
  });

  it('resolves an inside corner without leaving the walker in the other wall', () => {
    const north: Blocker = { minX: -20, maxX: 20, minZ: 0, maxZ: 20, maxY: ROOF_Y };
    const east: Blocker = { minX: 0, maxX: 20, minZ: -20, maxZ: 20, maxY: ROOF_Y };
    const result = resolveWalkerCollision({ x: -0.1, z: -0.1 }, STREET_Y, WALKER_M, [north, east]);

    expect(gap(result, north)).toBeGreaterThan(0);
    expect(gap(result, east)).toBeGreaterThan(0);
  });

  it('lets a flyer above the roof straight through', () => {
    // Without the height test a 2D footprint is an infinitely tall column, and crossing a
    // building in creative mode throws you sideways out of clear sky.
    const overhead = { x: 0, z: 5 };

    expect(resolveWalkerCollision(overhead, ROOF_Y + 40, WALKER_M, [BUILDING])).toBe(overhead);
  });

  it('lets someone standing exactly on a roof stay on it', () => {
    // The landing case. `feetY === maxY` is where a walker who has just touched down sits,
    // and treating that as "inside the wall" ejects them off the side of the roof.
    const landed = { x: 0, z: 5 };

    expect(resolveWalkerCollision(landed, ROOF_Y, WALKER_M, [BUILDING])).toBe(landed);
  });

  it('still walls off a building taller than the one being stood on', () => {
    // On a low roof, next to a tower. The low blocker is below the feet and ignored; the
    // tall one is not, so the tower is still a wall rather than a step.
    const low: Blocker = { minX: -10, maxX: 10, minZ: 0, maxZ: 20, maxY: STREET_Y };
    const tower: Blocker = { minX: -10, maxX: 10, minZ: 20, maxZ: 40, maxY: 80 };
    const result = resolveWalkerCollision({ x: 0, z: 20.1 }, STREET_Y, WALKER_M, [low, tower]);

    expect(result.z).toBeLessThan(20);
    expect(gap(result, tower)).toBeGreaterThan(0);
  });

  it('never produces NaN for a walker buried in the middle of a block', () => {
    const result = resolveWalkerCollision({ x: 0, z: 10 }, STREET_Y, WALKER_M, [BUILDING]);

    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
    expect(gap(result)).toBeGreaterThan(0);
  });
});

/** A building walked round corner by corner, clockwise on the map with +z up, as they are easiest to write. */
function outlined(corners: readonly (readonly [number, number])[], turnRad = 0): Blocker {
  const turned = [...corners]
    .reverse()
    .map(([x, z]) => [
      x * Math.cos(turnRad) + z * Math.sin(turnRad),
      -x * Math.sin(turnRad) + z * Math.cos(turnRad),
    ]);
  const xs = turned.map((corner) => corner[0] ?? 0);
  const zs = turned.map((corner) => corner[1] ?? 0);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY: ROOF_Y,
    outline: Float64Array.from(
      turned.flatMap((corner, index) => [
        ...corner,
        ...(turned[(index + 1) % turned.length] ?? []),
      ]),
    ),
  };
}

const TILT_RAD = 0.078;
/** A thirty-metre front like the ones on Valencia, facing -z before it is turned. */
const TILTED = outlined(
  [
    [-15, 20],
    [15, 20],
    [15, 0],
    [-15, 0],
  ],
  TILT_RAD,
);
/** Along the turned front, and straight out of it. */
const onFront = (along: number, out: number): WalkerPose => ({
  x: along * Math.cos(TILT_RAD) - out * Math.sin(TILT_RAD),
  z: -along * Math.sin(TILT_RAD) - out * Math.cos(TILT_RAD),
});
const outOfFront = (pose: WalkerPose): number =>
  -pose.x * Math.sin(TILT_RAD) - pose.z * Math.cos(TILT_RAD);

describe('a building that is not square to the axes', () => {
  it('stops a walker the same distance from the wall all along it', () => {
    for (let along = -14.5; along <= 14.5; along += 0.5) {
      for (const out of [0.3, 0, -0.3]) {
        const result = resolveWalkerCollision(onFront(along, out), STREET_Y, WALKER_M, [TILTED]);
        expect(outOfFront(result)).toBeCloseTo(WALKER_M, 6);
      }
    }
  });

  it('has no invisible wall where its bounding box sticks out', () => {
    for (let along = -15; along <= 15; along += 0.5) {
      const beside = onFront(along, WALKER_M + 0.01);
      expect(resolveWalkerCollision(beside, STREET_Y, WALKER_M, [TILTED])).toBe(beside);
    }
  });

  it('lets a walker slide without moving them along it', () => {
    const result = resolveWalkerCollision(onFront(3, 0.2), STREET_Y, WALKER_M, [TILTED]);
    const expected = onFront(3, WALKER_M);
    expect(result.x).toBeCloseTo(expected.x, 6);
    expect(result.z).toBeCloseTo(expected.z, 6);
  });

  it('still has a roof', () => {
    const landed = onFront(0, -8);
    expect(resolveWalkerCollision(landed, ROOF_Y, WALKER_M, [TILTED])).toBe(landed);
    expect(resolveWalkerCollision(landed, STREET_Y, WALKER_M, [TILTED])).not.toBe(landed);
  });
});

describe('a building with a corner cut out of it', () => {
  // An L. The notch is x > 0, z < 10; its two walls meet at (0, 10).
  const ell = outlined([
    [-10, 20],
    [10, 20],
    [10, 10],
    [0, 10],
    [0, 0],
    [-10, 0],
  ]);

  it('lets a walker into the notch, which a box would not', () => {
    const inNotch = { x: 5, z: 5 };
    expect(resolveWalkerCollision(inNotch, STREET_Y, WALKER_M, [ell])).toBe(inNotch);
  });

  it('holds them off both walls in the inside corner', () => {
    const result = resolveWalkerCollision({ x: 0.1, z: 9.8 }, STREET_Y, WALKER_M, [ell]);
    expect(result.x).toBeCloseTo(WALKER_M, 6);
    expect(result.z).toBeCloseTo(10 - WALKER_M, 6);
  });

  it('settles, so standing in the corner does not shake', () => {
    const settled = resolveWalkerCollision({ x: 0.1, z: 9.8 }, STREET_Y, WALKER_M, [ell]);
    const again = resolveWalkerCollision(settled, STREET_Y, WALKER_M, [ell]);
    expect(Math.hypot(again.x - settled.x, again.z - settled.z)).toBeLessThan(1e-6);
  });

  it('gives a finite way out from exactly on a wall', () => {
    expect(pushOut(0, 5, WALKER_M, ell)).toEqual({ x: WALKER_M, z: expect.closeTo(0, 9) });
  });
});

describe('wallAhead', () => {
  it('finds a box by its face, less the margin', () => {
    expect(wallAhead({ x: 0, z: -10 }, { x: 0, z: 10 }, 0.5, BUILDING)).toBeCloseTo(9.5 / 20, 6);
  });

  it('finds a tilted wall where it is drawn', () => {
    for (const along of [-13, 0, 13]) {
      const t = wallAhead(onFront(along, 5), onFront(along, -5), 0.5, TILTED);
      expect(t).toBeCloseTo(4.5 / 10, 6);
    }
  });

  it('sees past the end of a building, and along the front of one', () => {
    expect(wallAhead(onFront(-14, 1), onFront(14, 1), 0.5, TILTED)).toBe(Infinity);
    expect(wallAhead(onFront(17, 5), onFront(17, -5), 0.5, TILTED)).toBe(Infinity);
  });

  it('ignores a building the line starts against', () => {
    expect(wallAhead(onFront(0, 0.35), onFront(0, -5), 0.5, TILTED)).toBe(Infinity);
    expect(wallAhead({ x: 0, z: -0.35 }, { x: 0, z: 5 }, 0.5, BUILDING)).toBe(Infinity);
  });
});

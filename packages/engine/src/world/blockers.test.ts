import { describe, expect, it } from 'vitest';

import { pushOutOfBox, resolveWalkerCollision, type Blocker, type WalkerPose } from './blockers.js';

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

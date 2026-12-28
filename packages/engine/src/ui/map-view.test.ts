import { describe, expect, it } from 'vitest';

import {
  glide,
  isInRing,
  keepInside,
  wideEnough,
  windowOf,
  zoomAbout,
  type MapLimits,
  type MapLook,
} from './map-view.js';

const LIMITS: MapLimits = {
  bounds: { minX: -3000, maxX: 3000, minZ: -2000, maxZ: 2000 },
  minSpanM: 300,
  maxSpanM: 9000,
};
const LOOK: MapLook = { x: 100, z: -200, spanM: 2000 };

/** How far across the map a place is, `0` at the left edge and `1` at the right. */
const across = (look: MapLook, x: number): number => (x - look.x) / look.spanM + 0.5;

describe('moving the map', () => {
  it('zooms towards the pointer', () => {
    const at = { x: 700, z: 150 };
    const near = zoomAbout(LOOK, 1.8, at, LIMITS);
    expect(near.spanM).toBeCloseTo(2000 / 1.8);
    expect(across(near, at.x)).toBeCloseTo(across(LOOK, at.x));
    expect((at.z - near.z) / near.spanM).toBeCloseTo((at.z - LOOK.z) / LOOK.spanM);
  });

  it('stays put when it can zoom no further', () => {
    const at = { x: 900, z: 0 };
    const nearest = zoomAbout(LOOK, 1000, at, LIMITS);
    expect(nearest.spanM).toBe(300);
    expect(zoomAbout(nearest, 2, at, LIMITS)).toEqual(nearest);
  });

  it('holds the pointer still on every frame of a zoom, not only on the last', () => {
    const at = { x: -400, z: 500 };
    const goal = zoomAbout(LOOK, 0.5, at, LIMITS);
    let look = LOOK;
    for (let frame = 0; frame < 6; frame += 1) {
      look = glide(look, goal, 0.3);
      expect(across(look, at.x)).toBeCloseTo(across(LOOK, at.x));
    }
    for (let frame = 0; frame < 60; frame += 1) look = glide(look, goal, 0.3);
    expect(look).toBe(goal);
  });

  it('does not show what is beyond the edge of the world', () => {
    const kept = keepInside({ x: 9000, z: -9000, spanM: 2000 }, LIMITS, 2);
    expect(windowOf(kept, 2)).toEqual({ minX: 1000, maxX: 3000, minZ: -2000, maxZ: -1000 });
    // More map than world: the world goes in the middle.
    expect(keepInside({ x: 500, z: 500, spanM: 9000 }, LIMITS, 1)).toMatchObject({ x: 0, z: 0 });
  });

  it('goes far enough out to show the nearest of what was asked for, and no farther', () => {
    const [near, far] = [
      { x: 100, z: 800 },
      { x: 2900, z: -200 },
    ];
    const wide = wideEnough(LOOK, [far, near], 2);
    const { minZ, maxZ } = windowOf(wide, 2);
    expect([wide.x, wide.z]).toEqual([LOOK.x, LOOK.z]);
    expect((near.z - minZ) / (maxZ - minZ)).toBeCloseTo(0.9);
    expect(wideEnough(LOOK, [far, { x: 0, z: 0 }], 2)).toBe(LOOK);
    expect(wideEnough(LOOK, [], 2)).toBe(LOOK);
  });

  it('lets keys and a pad aim at a place on the edge of the world, and no farther', () => {
    const edge = keepInside({ x: 9000, z: -1990, spanM: 2000 }, LIMITS, 2, true);
    expect(edge).toMatchObject({ x: 3000, z: -1990 });
  });

  it('knows a lawn from the street beside it', () => {
    const lawn = [0, 0, 10, 0, 10, 10, 0, 10];
    expect(isInRing(lawn, 5, 5)).toBe(true);
    expect(isInRing(lawn, 15, 5)).toBe(false);
  });
});

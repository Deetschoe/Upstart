import { describe, expect, it } from 'vitest';

import {
  clampToEdge,
  mapHeightColour,
  mapScreenX,
  mapScreenY,
  mapViewFor,
  mapWindowFor,
  mapWorldX,
  mapWorldZ,
  type MapBounds,
} from './map.js';

/** A wide, short world: the letterbox lands on the vertical axis. */
const WIDE: MapBounds = { minX: -200, maxX: 200, minZ: -50, maxZ: 50 };
const SQUARE: MapBounds = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };

describe('mapViewFor', () => {
  it('fits the wide axis and keeps the scale uniform', () => {
    const view = mapViewFor(WIDE, 400, 400);

    // 400 m across 400 px. The 100 m of depth uses a quarter of the height rather than
    // stretching to fill it, which is the whole reason the scale is a single number.
    expect(view.scale).toBe(1);
    expect(mapScreenX(view, -200)).toBeCloseTo(0);
    expect(mapScreenX(view, 200)).toBeCloseTo(400);
    expect(mapScreenY(view, -50)).toBeCloseTo(150);
    expect(mapScreenY(view, 50)).toBeCloseTo(250);
  });

  it('puts the centre of the world in the centre of the canvas', () => {
    const view = mapViewFor(WIDE, 400, 400);

    expect(mapScreenX(view, 0)).toBeCloseTo(200);
    expect(mapScreenY(view, 0)).toBeCloseTo(200);
  });

  it('is north-up: bigger z is further down the screen', () => {
    const view = mapViewFor(SQUARE, 200, 200);

    // `+z` is South in the engine frame and screen-down is South, so this must not flip.
    expect(mapScreenY(view, 90)).toBeGreaterThan(mapScreenY(view, 10));
    expect(mapScreenX(view, 90)).toBeGreaterThan(mapScreenX(view, 10));
  });

  it('round-trips through the inverse', () => {
    const view = mapViewFor(WIDE, 360, 360);

    expect(mapWorldX(view, mapScreenX(view, 137))).toBeCloseTo(137);
    expect(mapWorldZ(view, mapScreenY(view, -21))).toBeCloseTo(-21);
  });

  it('keeps a goal that is off the map on its edge', () => {
    expect(clampToEdge(200, 400, 12)).toBe(200);
    expect(clampToEdge(-5000, 400, 12)).toBe(12);
    expect(clampToEdge(5000, 400, 12)).toBe(388);
  });

  it('survives a world with no extent', () => {
    // A bake with one tile resident, or a heightfield before anything is loaded. A zero span
    // would make the scale infinite and every marker NaN.
    const view = mapViewFor({ minX: 5, maxX: 5, minZ: 5, maxZ: 5 }, 100, 100);

    expect(Number.isFinite(view.scale)).toBe(true);
    expect(mapScreenX(view, 5)).toBeCloseTo(50);
  });
});

describe('mapWindowFor', () => {
  it('centres a square of the requested span', () => {
    expect(mapWindowFor(10, -20, 600)).toEqual({
      minX: -290,
      maxX: 310,
      minZ: -320,
      maxZ: 280,
    });
  });

  it('projects its centre to the middle of the canvas', () => {
    const view = mapViewFor(mapWindowFor(1234, -567, 600), 360, 360);

    expect(mapScreenX(view, 1234)).toBeCloseTo(180);
    expect(mapScreenY(view, -567)).toBeCloseTo(180);
    // 600 m across 360 px.
    expect(view.scale).toBeCloseTo(0.6);
  });
});

describe('mapHeightColour', () => {
  it('clamps both ends of the ramp', () => {
    expect(mapHeightColour(-40, 100)).toBe(mapHeightColour(0, 100));
    expect(mapHeightColour(400, 100)).toBe(mapHeightColour(100, 100));
  });

  it('gets lighter as it climbs', () => {
    const brightness = (packed: number): number =>
      (packed >> 16) + ((packed >> 8) & 0xff) + (packed & 0xff);

    let previous = brightness(mapHeightColour(0, 120));
    for (let height = 12; height <= 120; height += 12) {
      const next = brightness(mapHeightColour(height, 120));
      expect(next).toBeGreaterThan(previous);
      previous = next;
    }
  });

  it('stays inside 24-bit range at every step', () => {
    for (let height = 0; height <= 120; height += 1) {
      const packed = mapHeightColour(height, 120);
      expect(packed).toBeGreaterThanOrEqual(0);
      expect(packed).toBeLessThanOrEqual(0xffffff);
    }
  });

  it('does not divide by a zero ramp', () => {
    expect(Number.isInteger(mapHeightColour(10, 0))).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';

import {
  SURFACE,
  buildingSurface,
  groundSurface,
  surfaceSeed,
  type StreetPlan,
  type SurfaceSource,
} from './city-surface.js';

type P = readonly [number, number, number];

/** Un-welded triangles in the pipeline's order, all one colour unless told otherwise. */
function source(points: readonly P[], colourOf: (vertex: number) => P): SurfaceSource {
  return {
    position: new Float32Array(points.flat()),
    index: new Uint16Array(points.map((_, vertex) => vertex)),
    colourAt: (vertex, component) => colourOf(vertex)[component] ?? 0,
  };
}

const WALL: P = [0.8, 0.7, 0.6];
/** Blue over green 1.06 and red over green 1: the ratios the bake gives a roadway. */
const ROAD: P = [0.4, 0.4, 0.424];

/** A roof, then one quad per edge, for a 6 by 10 m box 9 m tall. */
function box(): readonly P[] {
  const ring = [
    [0, 0],
    [0, 10],
    [6, 10],
    [6, 0],
  ] as const;
  const at = (i: number, y: number): P => {
    const [x, z] = ring[i % 4] ?? [0, 0];
    return [x, y, z];
  };
  const points: P[] = [at(0, 9), at(1, 9), at(2, 9), at(0, 9), at(2, 9), at(3, 9)];
  for (let i = 0; i < 4; i += 1) {
    points.push(at(i, 9), at(i, 0), at(i + 1, 0), at(i, 9), at(i + 1, 0), at(i + 1, 9));
  }
  return points;
}

/** A street out to +x of the box and nowhere else, on flat ground a metre up. */
const STREET: StreetPlan = {
  facing: (_x, _z, nx) => (nx > 0.9 ? 5 : 0),
  groundAt: () => 1,
};

const kinds = (surfaceB: Float32Array): Set<number> =>
  new Set(Array.from(surfaceB).filter((_, i) => i % 4 === 0));

describe('buildingSurface', () => {
  it('labels the roof, and gives a front only to the wall that faces a street', () => {
    const { surfaceB } = buildingSurface(
      source(box(), () => WALL),
      STREET,
    );

    const fronts = new Set<number>();
    for (let vertex = 6; vertex < 30; vertex += 1) {
      const kind = surfaceB[vertex * 4] ?? 0;
      if (kind !== SURFACE.wallSide) {
        fronts.add(Math.floor((vertex - 6) / 6));
      }
    }
    expect(surfaceB[0]).toBe(SURFACE.roof);
    // Edge 2 runs from (6, 10) to (6, 0), which is the +x side.
    expect([...fronts]).toEqual([2]);
  });

  it('measures along the wall in metres and up from the pavement, not from the foundation', () => {
    const { surfaceA } = buildingSurface(
      source(box(), () => WALL),
      STREET,
    );
    const along: number[] = [];
    const up: number[] = [];
    for (let vertex = 6; vertex < 12; vertex += 1) {
      along.push(surfaceA[vertex * 4] ?? NaN);
      up.push(surfaceA[vertex * 4 + 1] ?? NaN);
      expect(surfaceA[vertex * 4 + 2]).toBeCloseTo(10, 4);
      expect(surfaceA[vertex * 4 + 3]).toBeCloseTo(8, 4);
    }
    expect(Math.min(...along)).toBeCloseTo(0, 4);
    expect(Math.max(...along)).toBeCloseTo(10, 4);
    expect(Math.min(...up)).toBeCloseTo(-1, 4);
    expect(Math.max(...up)).toBeCloseTo(8, 4);
  });

  it('still paints a building with no streets to ask about', () => {
    const { surfaceB } = buildingSurface(
      source(box(), () => WALL),
      null,
    );
    expect(kinds(surfaceB)).toEqual(new Set([SURFACE.roof, SURFACE.wallSide]));
  });
});

describe('groundSurface', () => {
  /** One ribbon quad along +z, in the pipeline's corner order: p0 p3 p2, p0 p2 p1. */
  const ribbon = (width: number): readonly P[] => {
    const p0: P = [0, 0, 0];
    const p1: P = [width, 0, 0];
    const p2: P = [width, 0, 20];
    const p3: P = [0, 0, 20];
    return [p0, p3, p2, p0, p2, p1];
  };

  it('tells a street from a footpath by its width', () => {
    const wide = groundSurface(source(ribbon(9), () => ROAD)).attributes;
    const narrow = groundSurface(source(ribbon(2), () => ROAD)).attributes;

    expect(kinds(wide.surfaceB)).toEqual(new Set([SURFACE.street]));
    expect(kinds(narrow.surfaceB)).toEqual(new Set([SURFACE.footpath]));
    // Signed across, half a width either side of the middle, and metres along.
    expect(wide.surfaceA[0]).toBeCloseTo(-4.5, 4);
    expect(wide.surfaceA[2 * 4]).toBeCloseTo(4.5, 4);
    expect(wide.surfaceA[2 * 4 + 1]).toBeCloseTo(20, 4);
  });
});

describe('surfaceSeed', () => {
  it('is stable, in range, and differs next door', () => {
    expect(surfaceSeed(12.5, -80)).toBe(surfaceSeed(12.5, -80));
    expect(surfaceSeed(12.5, -80)).not.toBe(surfaceSeed(20.1, -80));
    expect(surfaceSeed(-900, 1700)).toBeGreaterThanOrEqual(0);
    expect(surfaceSeed(-900, 1700)).toBeLessThan(1);
  });
});

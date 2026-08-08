import { describe, expect, it } from 'vitest';
import { doubleSignedArea, ringArea } from '../geo/polygon.js';
import { triangulateRing } from './triangulate.js';
import type { Point2 } from '../geo/polygon.js';
import type { IndexTriangle } from './triangulate.js';

/** Total unsigned area of a triangulation, for comparing against the ring it came from. */
function triangleArea(ring: readonly Point2[], triangles: readonly IndexTriangle[]): number {
  let total = 0;
  for (const [ia, ib, ic] of triangles) {
    const a = ring[ia] as Point2;
    const b = ring[ib] as Point2;
    const c = ring[ic] as Point2;
    total += Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
  }
  return total;
}

/** True when every triangle is wound the same way as the ring. */
function windingMatches(ring: readonly Point2[], triangles: readonly IndexTriangle[]): boolean {
  const ringSign = Math.sign(doubleSignedArea(ring));
  return triangles.every(([ia, ib, ic]) => {
    const a = ring[ia] as Point2;
    const b = ring[ib] as Point2;
    const c = ring[ic] as Point2;
    return Math.sign((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) === ringSign;
  });
}

const UPWARD_SQUARE: Point2[] = [
  { x: 0, z: 0 },
  { x: 0, z: 10 },
  { x: 10, z: 10 },
  { x: 10, z: 0 },
];

/** An L, so the ear clipper has a reflex vertex to route around. */
const L_SHAPE: Point2[] = [
  { x: 0, z: 0 },
  { x: 0, z: 20 },
  { x: 8, z: 20 },
  { x: 8, z: 8 },
  { x: 20, z: 8 },
  { x: 20, z: 0 },
];

describe('triangulateRing', () => {
  it('emits n − 2 triangles that tile the ring exactly', () => {
    for (const ring of [UPWARD_SQUARE, L_SHAPE]) {
      const { triangles, fallback } = triangulateRing(ring);
      expect(fallback).toBe(false);
      expect(triangles).toHaveLength(ring.length - 2);
      expect(triangleArea(ring, triangles)).toBeCloseTo(ringArea(ring), 9);
    }
  });

  it('winds every triangle the same way as the ring', () => {
    // The roof of a building is the one surface the player looks straight down on; a flipped
    // triangle there is a hole through the whole model.
    expect(windingMatches(UPWARD_SQUARE, triangulateRing(UPWARD_SQUARE).triangles)).toBe(true);
    expect(windingMatches(L_SHAPE, triangulateRing(L_SHAPE).triangles)).toBe(true);

    const downward = [...L_SHAPE].reverse();
    expect(windingMatches(downward, triangulateRing(downward).triangles)).toBe(true);
  });

  it('returns indices into the caller ring, not a re-ordered copy', () => {
    const { triangles } = triangulateRing(L_SHAPE);
    const used = new Set(triangles.flat());
    expect([...used].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('handles a triangle without doing any work', () => {
    expect(triangulateRing(UPWARD_SQUARE.slice(0, 3))).toEqual({
      triangles: [[0, 1, 2]],
      fallback: false,
    });
  });

  it('refuses rings that enclose nothing', () => {
    expect(triangulateRing([]).triangles).toEqual([]);
    expect(
      triangulateRing([
        { x: 0, z: 0 },
        { x: 1, z: 1 },
      ]).triangles,
    ).toEqual([]);
    // Collinear: a footprint that has degenerated to a line is a data problem worth
    // reporting, not something to paper over with a zero-area roof.
    expect(
      triangulateRing([
        { x: 0, z: 0 },
        { x: 5, z: 0 },
        { x: 10, z: 0 },
        { x: 3, z: 0 },
      ]).triangles,
    ).toEqual([]);
  });

  it('tiles a concave comb', () => {
    const comb: Point2[] = [{ x: 0, z: 0 }];
    for (let tooth = 0; tooth < 4; tooth += 1) {
      const x = tooth * 10;
      comb.push({ x, z: 20 }, { x: x + 4, z: 20 }, { x: x + 4, z: 6 }, { x: x + 10, z: 6 });
    }
    comb.push({ x: 40, z: 0 });
    const { triangles, fallback } = triangulateRing(comb);
    expect(fallback).toBe(false);
    expect(triangles).toHaveLength(comb.length - 2);
    expect(triangleArea(comb, triangles)).toBeCloseTo(ringArea(comb), 6);
  });

  it('falls back to a fan on a self-intersecting ring and says so', () => {
    // Real footprint data contains rings that cross themselves, and ear clipping has no
    // answer for them: every candidate ear contains another vertex, so the loop stalls with
    // more than three vertices left. A fan covers area outside the footprint, which is
    // wrong — but it is bounded, deterministic, and produces a building rather than a hole
    // in the street. The flag is what lets the bake report count them.
    //
    // A four-vertex bow tie is not the case to test with: either its signed area is zero and
    // the ring is rejected outright, or an ear exists and clipping succeeds. The stall needs
    // both lobes to have interior vertices, so this is a figure eight.
    const figureEight: Point2[] = [
      { x: 0, z: 0 },
      { x: 10, z: 12 },
      { x: 20, z: 0 },
      { x: 20, z: 10 },
      { x: 10, z: -2 },
      { x: 0, z: 10 },
    ];
    const result = triangulateRing(figureEight);
    expect(result.fallback).toBe(true);
    // Still a closed surface over every vertex, so the extruder's side walls have a roof to
    // meet even though that roof is the wrong shape.
    expect(result.triangles).toHaveLength(figureEight.length - 2);
    expect([...new Set(result.triangles.flat())].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('is deterministic', () => {
    // Ties always resolve to the lowest index; no randomised restart, no hash iteration.
    expect(triangulateRing(L_SHAPE)).toEqual(triangulateRing(L_SHAPE));
    expect(triangulateRing(UPWARD_SQUARE).triangles).toEqual([
      [2, 3, 0],
      [0, 1, 2],
    ]);
  });
});

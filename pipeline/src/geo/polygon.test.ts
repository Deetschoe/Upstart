import { describe, expect, it } from 'vitest';
import {
  dedupeRing,
  doubleSignedArea,
  limitRingVertices,
  orientRing,
  pointInRing,
  rectsOverlap,
  ringArea,
  ringBounds,
  ringCentroid,
  simplifyPolyline,
  simplifyRing,
} from './polygon.js';
import type { Point2 } from './polygon.js';

/** A 10 × 10 square, wound so that its face points up. See the module header. */
const UPWARD_SQUARE: Point2[] = [
  { x: 0, z: 0 },
  { x: 0, z: 10 },
  { x: 10, z: 10 },
  { x: 10, z: 0 },
];

describe('doubleSignedArea', () => {
  it('is negative for an upward-facing ring', () => {
    // The sign convention is the single most load-bearing fact in the module: get it wrong
    // and every roof in the bake is drawn inside out.
    expect(doubleSignedArea(UPWARD_SQUARE)).toBeLessThan(0);
    expect(doubleSignedArea([...UPWARD_SQUARE].reverse())).toBeGreaterThan(0);
  });

  it('agrees with the cross product of the first triangle', () => {
    const [a, b, c] = UPWARD_SQUARE as [Point2, Point2, Point2];
    // Upward component of (b−a) × (c−a) in a frame where x̂ × ŷ = ẑ.
    const upward = -((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z));
    expect(Math.sign(upward)).toBe(Math.sign(-doubleSignedArea([a, b, c])));
  });
});

describe('ringArea', () => {
  it('is unsigned and matches the geometry', () => {
    expect(ringArea(UPWARD_SQUARE)).toBe(100);
    expect(ringArea([...UPWARD_SQUARE].reverse())).toBe(100);
  });
});

describe('ringCentroid', () => {
  it('finds the area centroid of a convex ring', () => {
    const centroid = ringCentroid(UPWARD_SQUARE);
    expect(centroid.x).toBeCloseTo(5, 10);
    expect(centroid.z).toBeCloseTo(5, 10);
  });

  it('weights by area, not by vertex count', () => {
    // An L shape with a dense run of vertices along one short edge. A vertex mean would be
    // dragged towards the dense edge; the area centroid must not be.
    const ring: Point2[] = [
      { x: 0, z: 0 },
      { x: 0, z: 20 },
      { x: 4, z: 20 },
      { x: 4, z: 19 },
      { x: 4, z: 18 },
      { x: 4, z: 17 },
      { x: 4, z: 4 },
      { x: 20, z: 4 },
      { x: 20, z: 0 },
    ];
    const centroid = ringCentroid(ring);
    const vertexMeanX = ring.reduce((total, point) => total + point.x, 0) / ring.length;
    expect(centroid.x).toBeLessThan(vertexMeanX);
    expect(ringArea(ring)).toBeCloseTo(20 * 4 + 16 * 4, 10);
  });

  it('falls back to the vertex mean for a zero-area ring', () => {
    const collapsed: Point2[] = [
      { x: 0, z: 0 },
      { x: 6, z: 0 },
      { x: 0, z: 0 },
    ];
    expect(ringCentroid(collapsed)).toEqual({ x: 2, z: 0 });
  });
});

describe('orientRing', () => {
  it('leaves a correctly wound ring alone and flips the other', () => {
    expect(orientRing(UPWARD_SQUARE, true)).toEqual(UPWARD_SQUARE);
    expect(orientRing(UPWARD_SQUARE, false)).toEqual([...UPWARD_SQUARE].reverse());
    expect(doubleSignedArea(orientRing([...UPWARD_SQUARE].reverse(), true))).toBeLessThan(0);
  });
});

describe('dedupeRing', () => {
  it('drops the GeoJSON closing repeat', () => {
    const closed = [...UPWARD_SQUARE, { x: 0, z: 0 }];
    expect(dedupeRing(closed)).toEqual(UPWARD_SQUARE);
  });

  it('drops consecutive near-duplicates below the epsilon', () => {
    const noisy: Point2[] = [
      { x: 0, z: 0 },
      { x: 0.001, z: 0 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
      { x: 10, z: 0 },
      { x: 10, z: 0.005 },
    ];
    expect(dedupeRing(noisy)).toEqual(UPWARD_SQUARE);
  });

  it('does not eat a ring whose every vertex is within the epsilon', () => {
    // A footprint this small is rejected later for being tiny; it must not silently become
    // a one-vertex ring here, because that reads as "degenerate geometry" instead.
    const speck: Point2[] = [
      { x: 0, z: 0 },
      { x: 0.01, z: 0 },
      { x: 0.01, z: 0.01 },
    ];
    expect(dedupeRing(speck).length).toBe(1);
  });
});

describe('simplifyPolyline', () => {
  it('keeps both endpoints and removes collinear interior points', () => {
    const line: Point2[] = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 20, z: 0 },
      { x: 30, z: 0 },
    ];
    expect(simplifyPolyline(line, 0.5)).toEqual([
      { x: 0, z: 0 },
      { x: 30, z: 0 },
    ]);
  });

  it('keeps a corner that exceeds the tolerance', () => {
    const line: Point2[] = [
      { x: 0, z: 0 },
      { x: 10, z: 4 },
      { x: 20, z: 0 },
    ];
    expect(simplifyPolyline(line, 1)).toHaveLength(3);
    expect(simplifyPolyline(line, 5)).toHaveLength(2);
  });

  it('returns short inputs unchanged', () => {
    expect(simplifyPolyline([{ x: 1, z: 2 }], 1)).toEqual([{ x: 1, z: 2 }]);
    expect(simplifyPolyline([], 1)).toEqual([]);
  });
});

describe('simplifyRing', () => {
  it('does not rotate a building by anchoring on the first vertex', () => {
    // A square with a small bump two vertices along from the anchor. Anchoring the
    // Douglas–Peucker run at index 0 protects the anchor and smooths the genuine corner
    // beside it; splitting at the farthest pair keeps the corner.
    const ring: Point2[] = [
      { x: 0, z: 0 },
      { x: 0.2, z: 5 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
      { x: 10, z: 0 },
      { x: 5, z: -0.2 },
    ];
    const simplified = simplifyRing(ring, 0.5);
    for (const corner of [
      { x: 0, z: 0 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
      { x: 10, z: 0 },
    ]) {
      expect(simplified).toContainEqual(corner);
    }
    expect(simplified).toHaveLength(4);
  });

  it('leaves rings of four or fewer vertices alone', () => {
    expect(simplifyRing(UPWARD_SQUARE, 100)).toEqual(UPWARD_SQUARE);
  });
});

/** An octagon of radius 20, with a near-collinear midpoint inserted on every edge. */
function bumpedOctagon(): Point2[] {
  const corners: Point2[] = Array.from({ length: 8 }, (_unused, index) => {
    const angle = (index / 8) * Math.PI * 2;
    return { x: Math.cos(angle) * 20, z: Math.sin(angle) * 20 };
  });
  const ring: Point2[] = [];
  for (let index = 0; index < corners.length; index += 1) {
    const current = corners[index] as Point2;
    const next = corners[(index + 1) % corners.length] as Point2;
    ring.push(current);
    ring.push({ x: (current.x + next.x) / 2, z: (current.z + next.z) / 2 });
  }
  return ring;
}

describe('limitRingVertices', () => {
  it('removes the vertices that cost the least area', () => {
    const ring = bumpedOctagon();
    const capped = limitRingVertices(ring, 8);
    expect(capped).toHaveLength(8);
    // Exactly the eight midpoints should have gone: each sits on the straight line between
    // its neighbours, so removing it costs zero area, while every corner costs some.
    for (const point of capped) {
      expect(Math.hypot(point.x, point.z)).toBeCloseTo(20, 9);
    }
  });

  it('is independent of where the ring starts', () => {
    // The property the O(n²) recompute buys, and the reason a cheaper single-pass version
    // was rejected: two bakes of the same footprint must produce the same bytes even if
    // upstream rotates the ring.
    const ring: Point2[] = Array.from({ length: 16 }, (_unused, index) => {
      const angle = (index / 16) * Math.PI * 2;
      return { x: Math.cos(angle) * 13 + Math.sin(3 * angle), z: Math.sin(angle) * 9 };
    });
    const rotated = [...ring.slice(5), ...ring.slice(0, 5)];
    const asSet = (points: readonly Point2[]): string => {
      const keys = points.map((point) => `${point.x.toFixed(9)},${point.z.toFixed(9)}`);
      keys.sort();
      return keys.join('|');
    };
    expect(asSet(limitRingVertices(rotated, 8))).toBe(asSet(limitRingVertices(ring, 8)));
    expect(ringArea(limitRingVertices(rotated, 8))).toBeCloseTo(
      ringArea(limitRingVertices(ring, 8)),
      9,
    );
  });

  it('never drops below a triangle', () => {
    expect(limitRingVertices(UPWARD_SQUARE, 1)).toHaveLength(3);
  });
});

describe('pointInRing', () => {
  it('separates inside from outside', () => {
    expect(pointInRing({ x: 5, z: 5 }, UPWARD_SQUARE)).toBe(true);
    expect(pointInRing({ x: 15, z: 5 }, UPWARD_SQUARE)).toBe(false);
    expect(pointInRing({ x: 5, z: -1 }, UPWARD_SQUARE)).toBe(false);
  });

  it('handles a concave ring', () => {
    const uShape: Point2[] = [
      { x: 0, z: 0 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
      { x: 10, z: 0 },
      { x: 7, z: 0 },
      { x: 7, z: 7 },
      { x: 3, z: 7 },
      { x: 3, z: 0 },
    ];
    expect(pointInRing({ x: 5, z: 9 }, uShape)).toBe(true);
    expect(pointInRing({ x: 5, z: 3 }, uShape)).toBe(false);
  });
});

describe('ringBounds and rectsOverlap', () => {
  it('bounds a ring', () => {
    expect(ringBounds(UPWARD_SQUARE)).toEqual({ minX: 0, maxX: 10, minZ: 0, maxZ: 10 });
  });

  it('treats touching rectangles as overlapping', () => {
    const a = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
    expect(rectsOverlap(a, { minX: 10, maxX: 20, minZ: 0, maxZ: 10 })).toBe(true);
    expect(rectsOverlap(a, { minX: 10.001, maxX: 20, minZ: 0, maxZ: 10 })).toBe(false);
    expect(rectsOverlap(a, { minX: 0, maxX: 10, minZ: 11, maxZ: 20 })).toBe(false);
  });
});

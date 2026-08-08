/**
 * Ear clipping for simple polygons in the ground plane.
 *
 * Roofs and road-junction caps are the only things that need it. Building footprints from
 * DataSF are simple polygons — interior rings are dropped upstream in `geo/geojson.ts`,
 * because a courtyard you cannot see into is not worth a hole in the roof — so a plain
 * O(n²) ear clipper is the right tool. n is at most 12 after simplification.
 *
 * Everything here works on indices into the caller's ring so the caller keeps control of
 * vertex identity, and everything is deterministic: no randomised restart, no hash order,
 * ties always resolved to the lowest index.
 */

import { doubleSignedArea } from '../geo/polygon.js';
import type { Point2 } from '../geo/polygon.js';

/** A triangle as three indices into the input ring. */
export type IndexTriangle = readonly [number, number, number];

export interface Triangulation {
  readonly triangles: readonly IndexTriangle[];
  /**
   * True when ear clipping stalled and a fan was substituted — i.e. the ring
   * self-intersects and the roof is approximate. Reported, never hidden.
   */
  readonly fallback: boolean;
}

function cross(o: Point2, a: Point2, b: Point2): number {
  return (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
}

/** Strict containment test, with points on an edge counted as outside. */
function pointInTriangle(p: Point2, a: Point2, b: Point2, c: Point2): boolean {
  const d1 = cross(a, b, p);
  const d2 = cross(b, c, p);
  const d3 = cross(c, a, p);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
}

/**
 * Triangulates a simple ring, returning index triples wound the same way as the input.
 *
 * Returns an empty array for a ring that cannot be triangulated — fewer than three
 * vertices, or zero area. The caller counts those; a footprint that degenerates to a line
 * is a data problem worth reporting, not something to paper over.
 */
export function triangulateRing(ring: readonly Point2[]): Triangulation {
  if (ring.length < 3) return { triangles: [], fallback: false };
  const doubleArea = doubleSignedArea(ring);
  if (Math.abs(doubleArea) < 1e-9) return { triangles: [], fallback: false };
  if (ring.length === 3) return { triangles: [[0, 1, 2]], fallback: false };

  // Work on a copy oriented positively so the ear test has a fixed sign convention, then
  // map indices back to the caller's ordering at the end.
  const positive = doubleArea > 0;
  const order: number[] = [];
  for (let index = 0; index < ring.length; index += 1) {
    order.push(positive ? index : ring.length - 1 - index);
  }

  const at = (slot: number): Point2 => {
    const sourceIndex = order[slot];
    const point = sourceIndex === undefined ? undefined : ring[sourceIndex];
    // Unreachable: `order` is a permutation of the ring's own indices.
    return point ?? { x: 0, z: 0 };
  };

  const remaining: number[] = order.map((_, slot) => slot);
  const triangles: IndexTriangle[] = [];
  // Each successful clip removes one vertex; the guard bounds the pathological case where
  // no ear is found and the fan fallback below takes over.
  let guard = remaining.length * remaining.length + 8;

  while (remaining.length > 3 && guard > 0) {
    guard -= 1;
    let clipped = false;

    for (let position = 0; position < remaining.length; position += 1) {
      const previousSlot = remaining[(position - 1 + remaining.length) % remaining.length];
      const currentSlot = remaining[position];
      const nextSlot = remaining[(position + 1) % remaining.length];
      if (previousSlot === undefined || currentSlot === undefined || nextSlot === undefined) {
        continue;
      }
      const a = at(previousSlot);
      const b = at(currentSlot);
      const c = at(nextSlot);

      // Reflex vertices cannot be ears. `<= 0` also rejects collinear triples, which would
      // otherwise clip into zero-area triangles.
      if (cross(a, b, c) <= 0) continue;

      let contains = false;
      for (const otherSlot of remaining) {
        if (otherSlot === previousSlot || otherSlot === currentSlot || otherSlot === nextSlot) {
          continue;
        }
        if (pointInTriangle(at(otherSlot), a, b, c)) {
          contains = true;
          break;
        }
      }
      if (contains) continue;

      const ia = order[previousSlot];
      const ib = order[currentSlot];
      const ic = order[nextSlot];
      if (ia !== undefined && ib !== undefined && ic !== undefined) {
        triangles.push(positive ? [ia, ib, ic] : [ic, ib, ia]);
      }
      remaining.splice(position, 1);
      clipped = true;
      break;
    }

    if (!clipped) break;
  }

  if (remaining.length === 3) {
    const [s0, s1, s2] = remaining;
    if (s0 !== undefined && s1 !== undefined && s2 !== undefined) {
      const ia = order[s0];
      const ib = order[s1];
      const ic = order[s2];
      if (ia !== undefined && ib !== undefined && ic !== undefined) {
        triangles.push(positive ? [ia, ib, ic] : [ic, ib, ia]);
      }
    }
    return { triangles, fallback: false };
  }

  // No ear was found with vertices still outstanding: the ring self-intersects, which
  // happens in real footprint data. A fan from vertex 0 is wrong for a concave polygon —
  // it will cover area outside the footprint — but it is bounded, it is deterministic, and
  // it produces a building rather than a hole in the street. Callers count these.
  return { triangles: fanTriangulate(ring.length, positive), fallback: true };
}

function fanTriangulate(count: number, positive: boolean): IndexTriangle[] {
  const triangles: IndexTriangle[] = [];
  for (let index = 1; index + 1 < count; index += 1) {
    triangles.push(positive ? [0, index, index + 1] : [index + 1, index, 0]);
  }
  return triangles;
}

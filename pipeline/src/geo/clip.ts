/**
 * Clipping a polyline to a tile.
 *
 * Roads are the one feature class that genuinely has to be cut at the tile boundary.
 * Buildings are assigned whole to the tile containing their centroid — a building is one
 * delta target and splitting it would make its stable id ambiguous — but Valencia Street
 * runs the full height of the block and assigning it to a single tile would leave two
 * thirds of the bake without a road.
 *
 * Liang–Barsky, per segment, re-stitched into runs. Clipping segment by segment and then
 * joining consecutive survivors is what makes a way that leaves the tile and comes back
 * produce two ribbons rather than one with a chord across the corner.
 */

import type { Point2, Rect } from './polygon.js';

/** Millimetre tolerance for treating two clipped endpoints as the same point. */
const JOIN_EPSILON_M = 0.002;

interface ClippedSegment {
  readonly a: Point2;
  readonly b: Point2;
}

/**
 * Liang–Barsky. Returns the portion of `a`→`b` inside `rect`, or `null`.
 *
 * Chosen over Cohen–Sutherland because it computes the surviving parameter interval
 * directly: the clipped endpoints land exactly on the rectangle edge, which is what makes
 * the ribbon in one tile meet the ribbon in the next with no seam.
 */
export function clipSegment(a: Point2, b: Point2, rect: Rect): ClippedSegment | null {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let enter = 0;
  let exit = 1;

  const edges: readonly [number, number][] = [
    [-dx, a.x - rect.minX],
    [dx, rect.maxX - a.x],
    [-dz, a.z - rect.minZ],
    [dz, rect.maxZ - a.z],
  ];

  for (const [p, q] of edges) {
    if (p === 0) {
      // Parallel to this edge: inside if it starts inside, otherwise wholly rejected.
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > exit) return null;
      if (t > enter) enter = t;
    } else {
      if (t < enter) return null;
      if (t < exit) exit = t;
    }
  }

  if (exit - enter <= 0) return null;
  return {
    a: { x: a.x + dx * enter, z: a.z + dz * enter },
    b: { x: a.x + dx * exit, z: a.z + dz * exit },
  };
}

/**
 * Clips a polyline, returning every run of at least two points that survives.
 *
 * Runs shorter than `minLengthM` are dropped: a way that clips a tile corner produces a
 * 30 cm stub whose ribbon is two triangles of nothing, and a thousand of those across a
 * bake is real bytes for no pixels.
 */
export function clipPolyline(points: readonly Point2[], rect: Rect, minLengthM = 0.25): Point2[][] {
  const runs: Point2[][] = [];
  let current: Point2[] = [];

  const flush = (): void => {
    if (current.length >= 2) {
      let length = 0;
      for (let index = 1; index < current.length; index += 1) {
        const previous = current[index - 1];
        const point = current[index];
        if (previous === undefined || point === undefined) continue;
        length += Math.hypot(point.x - previous.x, point.z - previous.z);
      }
      if (length >= minLengthM) runs.push(current);
    }
    current = [];
  };

  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1];
    const b = points[index];
    if (a === undefined || b === undefined) continue;
    const clipped = clipSegment(a, b, rect);
    if (clipped === null) {
      flush();
      continue;
    }
    const tail = current[current.length - 1];
    if (
      tail !== undefined &&
      Math.hypot(tail.x - clipped.a.x, tail.z - clipped.a.z) > JOIN_EPSILON_M
    ) {
      // The previous segment left the rectangle and this one re-enters somewhere else.
      flush();
    }
    if (current.length === 0) current.push(clipped.a);
    current.push(clipped.b);
  }
  flush();

  return runs;
}

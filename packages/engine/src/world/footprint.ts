/**
 * Reads what a building stands on out of the building that is drawn.
 *
 * Every wall in the city is a quad standing on one flat base, so the triangles with an edge down
 * there are the footprint, already in order and already facing out. Taking it from the geometry
 * rather than from the bake's metadata is what keeps the wall that stops you and the wall you can
 * see the same wall: the modelled shops are not where the footprints they replace were.
 */

import type { Blocker } from './blockers.js';

/** A corner this close to the lowest one is standing on the ground. */
const BASE_TOLERANCE_M = 0.01;
/** The sine of the steepest lean that is still a wall. */
const WALL_MAX_LEAN = 0.2;
/** Going round a closed outline ends where it began, give or take 32-bit rounding. */
const CLOSED_TOLERANCE_M = 0.05;

/**
 * The blocker for one building.
 *
 * `matrix` is a column-major 4 × 4, the layout of three's `Matrix4.elements`, and takes the
 * geometry to world metres. It may move, scale and turn a building but not tip it over. Geometry
 * whose walls do not close, such as a distant stand-in, gets its bounding box and no outline.
 */
export function footprintBlocker(
  position: ArrayLike<number>,
  index: ArrayLike<number> | null,
  matrix: ArrayLike<number>,
): Blocker {
  const at = (cell: number): number => matrix[cell] ?? 0;
  const count = position.length / 3;
  const points = new Float64Array(position.length);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let vertex = 0; vertex < count; vertex += 1) {
    const from = vertex * 3;
    const x = position[from] ?? 0;
    const y = position[from + 1] ?? 0;
    const z = position[from + 2] ?? 0;
    points[from] = at(0) * x + at(8) * z + at(12);
    points[from + 1] = at(5) * y + at(13);
    points[from + 2] = at(2) * x + at(10) * z + at(14);
    minY = Math.min(minY, points[from + 1] ?? 0);
    maxY = Math.max(maxY, points[from + 1] ?? 0);
  }

  const outline: number[] = [];
  let driftX = 0;
  let driftZ = 0;
  const p = (offset: number): number => points[offset] ?? 0;
  const vertexAt = (corner: number): number => (index === null ? corner : (index[corner] ?? 0));
  const corners = index === null ? count : index.length;
  for (let corner = 0; corner + 2 < corners; corner += 3) {
    const a = vertexAt(corner) * 3;
    const b = vertexAt(corner + 1) * 3;
    const c = vertexAt(corner + 2) * 3;
    const ux = p(b) - p(a);
    const uy = p(b + 1) - p(a + 1);
    const uz = p(b + 2) - p(a + 2);
    const vx = p(c) - p(a);
    const vy = p(c + 1) - p(a + 1);
    const vz = p(c + 2) - p(a + 2);
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const area = Math.hypot(nx, ny, nz);
    if (area < 1e-6 || Math.abs(ny) > area * WALL_MAX_LEAN) {
      continue;
    }
    const base = [a, b, c].filter((offset) => p(offset + 1) - minY < BASE_TOLERANCE_M);
    const [from, to] = base;
    if (base.length !== 2 || from === undefined || to === undefined) {
      // The other half of the wall's quad, or something hung on it like a sign.
      continue;
    }
    const dx = p(to) - p(from);
    const dz = p(to + 2) - p(from + 2);
    // Wound so that outside is always on the same hand, whichever way the triangle was cut.
    const forwards = dz * nx - dx * nz > 0;
    const [start, end] = forwards ? [from, to] : [to, from];
    outline.push(p(start), p(start + 2), p(end), p(end + 2));
    driftX += forwards ? dx : -dx;
    driftZ += forwards ? dz : -dz;
  }

  const closed = outline.length >= 12 && Math.hypot(driftX, driftZ) < CLOSED_TOLERANCE_M;
  // From the walls when there are any, so a sign hanging over the pavement does not widen it.
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const source = closed ? outline : points;
  const stride = closed ? 2 : 3;
  for (let from = 0; from < source.length; from += stride) {
    const x = source[from] ?? 0;
    const z = source[from + stride - 1] ?? 0;
    bounds.minX = Math.min(bounds.minX, x);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.minZ = Math.min(bounds.minZ, z);
    bounds.maxZ = Math.max(bounds.maxZ, z);
  }
  return closed ? { ...bounds, maxY, outline: Float64Array.from(outline) } : { ...bounds, maxY };
}

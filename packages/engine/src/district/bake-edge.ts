/**
 * How high the baked blocks are along the two edges the district is laid against.
 *
 * Read off the bake's own ground every ten metres. The district needs them before any tile has
 * streamed in, and a seam somebody can stand in is the first thing seen of a whole quarter.
 */

/** The baked blocks, in the city's metres like everything else about the district. */
export const BAKE = Object.freeze({ minX: -511, maxX: 239, minZ: 1208, maxZ: 1958 });

const STEP_M = 10;

/** Along the south edge, from its west end. */
const SOUTH: readonly number[] = Object.freeze([
  14.79, 14.84, 14.55, 13.85, 13.77, 13.87, 14.23, 14.22, 14.13, 14.11, 14.22, 14.31, 14.45, 14.49,
  14.36, 14.25, 14.09, 13.9, 14.04, 13.96, 13.76, 13.63, 13.52, 13.47, 13.21, 13.15, 13.09, 12.98,
  12.81, 12.89, 13.04, 13.06, 12.5, 11.88, 11.35, 11.73, 12.54, 12.4, 11.87, 11.14, 11.13, 11.26,
  11.48, 11.56, 11.34, 11.02, 10.97, 11.01, 10.99, 11.1, 10.94, 11.32, 11.84, 12.57, 13.08, 13.32,
  13.03, 12.72, 12.32, 11.66, 12.28, 13.43, 12.91, 13.06, 13.73, 13.12, 12.48, 11.88, 10.92, 10.38,
  10.31, 10.43, 10.52, 10.45, 10.29, 10.13,
]);

/** Down the west edge to its south end, which is all of it the district lies against. */
const WEST: readonly number[] = Object.freeze([
  19.97, 19.93, 20.36, 20.93, 21.33, 21.08, 20.58, 19.7, 18.67, 17.62, 17.69, 17.92, 17.95, 16.28,
  14.7, 14.52, 14.53, 14.75, 14.74, 14.66, 14.79,
]);
const WEST_MIN_Z = BAKE.maxZ - (WEST.length - 1) * STEP_M;

function along(heights: readonly number[], metres: number): number {
  const at = Math.min(heights.length - 1, Math.max(0, metres / STEP_M));
  const n = Math.min(heights.length - 2, Math.floor(at));
  const from = heights[n] ?? 0;
  return from + ((heights[n + 1] ?? from) - from) * (at - n);
}

/** The bake's height at the nearest place on its south or west edge. */
export function bakeEdgeHeight(x: number, z: number): number {
  const toSouth = Math.abs(BAKE.maxZ - z);
  const toWest = Math.abs(x - BAKE.minX);
  const west = z < BAKE.maxZ && (x <= BAKE.minX || toWest < toSouth);
  return west ? along(WEST, z - WEST_MIN_Z) : along(SOUTH, x - BAKE.minX);
}

/** Whether a place in the city's metres is ground of the district's and not of the bake's. */
export function isBeside(x: number, z: number): boolean {
  return !(x > BAKE.minX && z < BAKE.maxZ);
}

/** The one baked house that stands out over a pavement of the district's. */
const JUTTING = Object.freeze({ minX: -509, maxX: -496, minZ: 1942, maxZ: 1974 });

/** Whether somebody can walk there: ground of the district's with no baked house on it. */
export function isOpenBeside(x: number, z: number): boolean {
  const inHouse = x > JUTTING.minX && x < JUTTING.maxX && z > JUTTING.minZ && z < JUTTING.maxZ;
  return isBeside(x, z) && !inHouse;
}

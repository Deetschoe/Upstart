/** The hills at both ends, read out of `./land-data.ts`. */

import { LAND_BYTES, LAND_GRID } from './land-data.js';

let heights: Uint8Array | null = null;

function corner(col: number, row: number): number {
  heights ??= Uint8Array.from(atob(LAND_BYTES), (letter) => letter.charCodeAt(0));
  const { across, down } = LAND_GRID;
  if (col < 0 || row < 0 || col >= across || row >= down) return 0;
  return heights[row * across + col] ?? 0;
}

/** Under water by this much where the map has sea, so that the shore is a slope and no wall. */
const SEA_BED = -7;

/** Metres over the water, below nought in it. */
export function landHeight(x: number, z: number): number {
  const u = (x - LAND_GRID.minX) / LAND_GRID.stepM;
  const v = (z - LAND_GRID.minZ) / LAND_GRID.stepM;
  const [col, row] = [Math.floor(u), Math.floor(v)];
  const [fu, fv] = [u - col, v - row];
  const at = (c: number, r: number): number => corner(c, r) || SEA_BED;
  return (
    (at(col, row) * (1 - fu) + at(col + 1, row) * fu) * (1 - fv) +
    (at(col, row + 1) * (1 - fu) + at(col + 1, row + 1) * fu) * fv
  );
}

/**
 * How high the south Mission lies: a height for every corner of its streets, and slopes between.
 *
 * The corners are the real hill read off a map and rounded: flat at Valencia, up to the top of the
 * park at 20th and Church, over it and down to 24th. Between two corners the ground eases in and out,
 * so a junction is level the way the city builds them and the steep part is in the middle of a block.
 *
 * `airport/land.ts` mixes this into the ground south of the model, and so knows nothing but this.
 */

import { CROSS_V, DOLORES_U, REGION, toPlan, CHURCH_U } from './plan.js';

const COLUMNS: readonly number[] = Object.freeze([-800, CHURCH_U, DOLORES_U, -195, 0, 196]);
const ROWS: readonly number[] = Object.freeze([...CROSS_V, 1120]);
/** One line for each cross street from 18th on, west to east. */
const CORNERS: readonly (readonly number[])[] = Object.freeze([
  [31, 25, 20.5, 15, 12.8, 11],
  [52, 41, 27, 20, 16, 13],
  [68, 57, 38, 28, 20, 16],
  [82, 63, 49, 34, 25, 19],
  [76, 58, 43, 33, 27, 21],
  [63, 49, 38, 31, 28, 22],
  [48, 41, 35, 30, 27, 22],
]);
/** Past the edge of the quarter it takes this long to become somebody else's hill. */
const FADE_M = 260;

function ease(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  // Halfway between a straight ramp and an S: a full S makes the middle of a block half as steep again.
  return 0.5 * c + 0.5 * c * c * (3 - 2 * c);
}

function between(line: readonly number[], at: number): readonly [number, number] {
  let n = 0;
  while (n + 2 < line.length && at > (line[n + 1] ?? 0)) n += 1;
  const a = line[n] ?? 0;
  const b = line[n + 1] ?? a + 1;
  return [n, ease((at - a) / (b - a))];
}

/** Metres above the sea at a place in the city. Runs on level past the last corners. */
export function reliefAt(x: number, z: number): number {
  const [u, v] = toPlan(x, z);
  const [i, fu] = between(COLUMNS, u);
  const [j, fv] = between(ROWS, v);
  const at = (di: number, dj: number): number => CORNERS[j + dj]?.[i + di] ?? 0;
  const north = at(0, 0) + (at(1, 0) - at(0, 0)) * fu;
  const south = at(0, 1) + (at(1, 1) - at(0, 1)) * fu;
  return north + (south - north) * fv;
}

/** How much of the ground at a place is ours: all of it at home, none a few blocks away. */
export function reliefShare(x: number, z: number): number {
  const off = Math.hypot(
    Math.max(REGION.minX - x, 0, x - REGION.maxX),
    Math.max(0, z - REGION.maxZ),
  );
  const t = Math.min(1, off / FADE_M);
  return 1 - t * t * (3 - 2 * t);
}

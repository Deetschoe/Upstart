/**
 * The way up to a front door: how many steps, how steep, and where on them somebody stands.
 *
 * Shared by what is drawn (`parts.ts`) and by what is walked on (`stoops.ts`), so that the two
 * cannot disagree.
 */

import { groundOf, type Plot } from './plots.js';

/** How far behind the front of its plot a house's flat wall is. The bays fill the rest. */
export const SETBACK_M = 0.9;
/** The porch goes this much further in, up to the door. */
export const PORCH_M = 1.15;
const TREAD_M = 0.27;
const RISER_M = 0.2;
/** What the stairs leave free for people to walk past them. */
const PAVEMENT_M = 2.3;
/** The low walls either side of the stairs: how thick, and how high over the steps. */
export const CHEEK_M = 0.2;
export const CHEEK_UP_M = 0.62;

export interface Entry {
  /** Between the walls of the stairs, along the front. */
  readonly u0: number;
  readonly u1: number;
  readonly floorY: number;
  /** Where the door is, where the landing ends and where the pavement begins again. */
  readonly doorW: number;
  readonly headW: number;
  readonly footW: number;
  readonly steps: number;
}

export interface Wanted {
  readonly u0: number;
  readonly u1: number;
  /** How far the first floor is over the highest ground at the wall. */
  readonly riseM: number;
  /** Where the landing ends. */
  readonly headW: number;
}

export function planEntry(plot: Plot, { u0, u1, riseM, headW }: Wanted): Entry {
  const high = Math.max(plot.ground[0], plot.ground[1]);
  const middle = (u0 + u1) / 2;
  const reach = Math.max(headW + TREAD_M, plot.roadM - PAVEMENT_M);
  const most = Math.floor((reach - headW) / TREAD_M);
  const foot = groundOf(plot, middle, reach);
  // On a steep street the door only has to clear the ground beside itself.
  const beside = Math.max(groundOf(plot, u0 - CHEEK_M, 0), groundOf(plot, u1 + CHEEK_M, 0));
  const floorY = Math.max(beside + 0.16, Math.min(high + riseM, foot + (most + 1) * RISER_M));
  const steps = Math.min(most, Math.max(1, Math.ceil((floorY - foot) / RISER_M) - 1));
  return {
    u0,
    u1,
    floorY,
    doorW: -SETBACK_M - PORCH_M,
    headW,
    footW: headW + steps * TREAD_M,
    steps,
  };
}

/** How high the stairs are there, or null where they are not. Each step is as wide as the next. */
export function stairsAt(plot: Plot, entry: Entry, u: number, w: number): number | null {
  const { u0, u1, doorW, headW, footW, floorY, steps } = entry;
  if (u < u0 || u > u1 || w < doorW || w > footW) return null;
  if (w <= headW) return floorY;
  const foot = groundOf(plot, (u0 + u1) / 2, footW);
  const down = Math.floor(((w - headW) / (footW - headW)) * steps) + 1;
  return Math.max(groundOf(plot, u, w), floorY - ((floorY - foot) * down) / (steps + 1));
}

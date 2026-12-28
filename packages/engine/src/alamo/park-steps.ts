/**
 * The steps up into the park, one number each. `park.ts` draws them and a layer has people walk on
 * them, so both ask here how high each one is.
 */

import type { HeightAt } from './park-ground.js';
import { beside, type Flight, type Place } from './park-plan.js';

const RISER_M = 0.13;
/** How far over the lawn a step is, so that grass never grows through it. */
const OVER_M = 0.04;

export interface Steps {
  /** The foot of them, and which way somebody faces who comes down. */
  readonly foot: Place;
  readonly turn: number;
  readonly longM: number;
  readonly halfM: number;
  /** From the lowest up. */
  readonly levels: readonly number[];
}

export function stepsOf(flight: Flight, groundAt: HeightAt): Steps {
  const { from, to, widthM } = flight;
  const longM = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const isUp = groundAt(...to) >= groundAt(...from);
  const [low, high] = isUp ? [from, to] : [to, from];
  const turn = Math.atan2(low[0] - high[0], low[1] - high[1]);
  const rise = groundAt(...high) - groundAt(...low);
  const count = Math.max(2, Math.min(flight.steps, Math.round(rise / RISER_M)));
  const halfM = widthM / 2;
  const over = (u: number, step: number): number =>
    groundAt(...beside(low, turn, u, (-longM * step) / count));
  const levels = Array.from(
    { length: count },
    (_, i) => Math.max(...[-halfM, 0, halfM].flatMap((u) => [over(u, i), over(u, i + 1)])) + OVER_M,
  );
  return { foot: low, turn, longM, halfM, levels };
}

/** How high the step under a place is, or null beside them. */
export function stepAt(
  { foot, turn, longM, halfM, levels }: Steps,
  x: number,
  z: number,
): number | null {
  const [dx, dz] = [x - foot[0], z - foot[1]];
  const [nx, nz] = [Math.sin(turn), Math.cos(turn)];
  const up = -(dx * nx + dz * nz);
  if (up < 0 || up >= longM || Math.abs(dx * nz - dz * nx) > halfM) return null;
  return levels[Math.floor((up / longM) * levels.length)] ?? null;
}

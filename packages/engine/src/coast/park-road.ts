/** The road along the ocean south of Lincoln Way: closed to cars, and a park along the dunes. */

import { mix } from './part.js';

/** The grass between its two carriageways, from the map. */
const ROAD: readonly (readonly [z: number, x: number])[] = Object.freeze([
  [1640, -8025], [1680, -8021], [1800, -8008.5], [2000, -7988], [2200, -7967.5], [2486, -7938.5],
  [2900, -7896], [3728, -7811], [4142, -7768.5], [4554, -7726.5], [4720, -7709],
] as const); // prettier-ignore

/** From the middle to each carriageway. */
export const LANE_M = 5.5;

/** Of the middle. */
export function roadX(z: number): number {
  for (let n = 1; n < ROAD.length; n += 1) {
    const [z1, x1] = ROAD[n]!;
    const [z0, x0] = ROAD[n - 1]!;
    if (z <= z1) return mix(x0, x1, Math.max(0, (z - z0) / (z1 - z0)));
  }
  return ROAD.at(-1)![1];
}

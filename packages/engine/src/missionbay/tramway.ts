/** The strip of street that belongs to the T, for whoever puts things down on pavements. */

import { PLATFORMS } from './bay-plan.js';
import { LOOP, NORTHBOUND, SOUTHBOUND } from './rails.js';

type Spot = readonly [number, number];

/** From the middle of a track: the train, and a little air. */
const CLEAR_M = 2.7;

const LINES: readonly (readonly [Spot, Spot, number])[] = Object.freeze([
  ...[SOUTHBOUND, NORTHBOUND, LOOP].flatMap((line) =>
    line.slice(1).map((to, i) => [line[i]!, to, CLEAR_M] as const),
  ),
  ...PLATFORMS.map(({ from, to, wideM }) => [from, to, wideM / 2 + 0.3] as const),
]);
const [MIN_X, MAX_X, MIN_Z, MAX_Z] = LINES.reduce(
  ([x0, x1, z0, z1], [[ax, az], [bx, bz]]) => [
    Math.min(x0, ax - CLEAR_M, bx - CLEAR_M),
    Math.max(x1, ax + CLEAR_M, bx + CLEAR_M),
    Math.min(z0, az - CLEAR_M, bz - CLEAR_M),
    Math.max(z1, az + CLEAR_M, bz + CLEAR_M),
  ],
  [Infinity, -Infinity, Infinity, -Infinity],
);

/** On the rails or a platform, where no tree, lamp or litter bin has any business. */
export function isOnTramway(x: number, z: number): boolean {
  if (x < MIN_X || x > MAX_X || z < MIN_Z || z > MAX_Z) return false;
  return LINES.some(([[ax, az], [bx, bz], clearM]) => {
    const [dx, dz] = [bx - ax, bz - az];
    const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    const at = Math.min(1, Math.max(0, t));
    return Math.hypot(x - ax - dx * at, z - az - dz * at) < clearM;
  });
}

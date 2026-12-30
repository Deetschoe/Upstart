/** Who is up on a deck. For the traffic of the streets below, which goes by `x` and `z` alone. */

import { decksAt } from './plan.js';

/** With so much air below them a car passes underneath, metres. */
const OVERHEAD_M = 3;
const ON_IT_M = 1.6;

let carY: number | null = null;

/** Said by `layers/freeway-layer.ts`, which remembers where the player has left it. */
export function reportCarHeight(y: number | null): void {
  carY = y;
}
export const carHeight = (): number | null => carY;

export function isAloft(x: number, y: number | null, z: number): boolean {
  if (y === null || y === -Infinity) return false;
  let is = false;
  decksAt(x, z, (at) => (is ||= Math.abs(at.y - y) < ON_IT_M && at.y - at.ground > OVERHEAD_M));
  return is;
}

/** Whether a deck passes over a place high enough for the street to go on below it. */
export function isUnderDeck(x: number, z: number): boolean {
  let is = false;
  decksAt(x, z, (at) => (is ||= at.y - at.ground > OVERHEAD_M));
  return is;
}

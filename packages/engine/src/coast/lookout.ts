/** What stands where the view is best: something to look through, and a bench. */

import type { Point, Steel } from '../bridge/steel.js';
import type { Blocker } from '../world/blockers.js';
import { rod } from './masonry.js';
import { shade } from './part.js';

const STEEL = 0x9a9d9a;

/** On two legs, with two eyes. */
export function eyepiece(
  steel: Steel,
  x: number,
  y: number,
  z: number,
  headingRad: number,
  metal = STEEL,
): void {
  const [ux, uz] = [Math.sin(headingRad), Math.cos(headingRad)];
  steel.bar([x, y - 0.3, z], [x, y + 1.24, z], 0.16, metal, 6);
  rod(steel, [x, y + 0.02, z], [x, y + 0.1, z], 0.6, shade(metal, 0.8), 7);
  rod(steel, [x - ux * 0.3, y + 1.42, z - uz * 0.3], [x + ux * 0.3, y + 1.4, z + uz * 0.3], 0.46, metal === STEEL ? 0x3d6a86 : metal, 7, shade(metal, 0.75)); // prettier-ignore
  for (const s of [-1, 1]) {
    const [ox, oz] = [uz * 0.1 * s, -ux * 0.1 * s];
    rod(steel, [x + ox + ux * 0.28, y + 1.42, z + oz + uz * 0.28], [x + ox + ux * 0.42, y + 1.41, z + oz + uz * 0.42], 0.17, 0x20262c, 6, 0x6f8c9a); // prettier-ignore
    rod(steel, [x + ox - ux * 0.42, y + 1.43, z + oz - uz * 0.42], [x + ox - ux * 0.28, y + 1.43, z + oz - uz * 0.28], 0.11, 0x20262c, 5); // prettier-ignore
  }
}

/** With its back to where one has come from. */
export function bench(steel: Steel, x: number, y: number, z: number, headingRad: number): Blocker {
  const [ux, uz] = [Math.sin(headingRad), Math.cos(headingRad)];
  const at = (along: number, off: number, up: number): Point => [x + uz * along + ux * off, y + up, z - ux * along + uz * off]; // prettier-ignore
  for (const s of [-1, 1]) {
    steel.bar(at(s * 0.75, 0.15, -0.2), at(s * 0.75, 0.15, 0.44), 0.12, 0x6b5a46, 4);
    steel.bar(at(s * 0.75, -0.2, -0.2), at(s * 0.75, -0.32, 0.95), 0.1, 0x6b5a46, 4);
  }
  for (const off of [-0.1, 0.06, 0.22]) steel.bar(at(-1, off, 0.45), at(1, off, 0.45), 0.13, 0xa88c66, 4, 0.05); // prettier-ignore
  for (const up of [0.66, 0.85]) steel.bar(at(-1, -0.27, up), at(1, -0.29, up), 0.05, 0xa88c66, 4, 0.14); // prettier-ignore
  return { minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.7, maxZ: z + 0.7, maxY: y + 0.8 };
}

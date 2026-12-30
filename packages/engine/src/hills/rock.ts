/** What grows and what sticks out of a bare hill in this city: red chert and dry bunch grass. */

import { paint } from '../park/parts.js';
import { boulder } from '../park/rocks.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { solid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';

export type GroundAt = (x: number, z: number) => number;
export type IsTaken = (x: number, z: number, wideM: number) => boolean;

/** Chert: baked red, with paler beds in it. */
const CHERT = [paint(0x9a5b45), paint(0x7d4a3c)] as const;
const PALE_CHERT = [paint(0xb58566), paint(0x8f5f4b)] as const;
const GRASS = [paint(0xc9b06a), paint(0xb59b58), paint(0x9f9a58), paint(0xd6c284)] as const;
const BLADES = 5;
/** Lower than this one walks over it. */
const IN_THE_WAY_M = 0.9;

/** Rocks round the biggest of them, fewer and smaller the farther out. */
export function crag(
  b: PlaceBuilder,
  groundAt: GroundAt,
  isTaken: IsTaken,
  roll: () => number,
  solids: Blocker[],
  [cx, cz, wide]: readonly [x: number, z: number, wide: number],
  sizeOf: (n: number) => number,
  count = 9,
): void {
  for (let n = 0; n < count; n += 1) {
    const [turn, off] = [roll() * Math.PI * 2, n === 0 ? 0 : roll() ** 0.7 * wide];
    const [x, z] = [cx + Math.sin(turn) * off, cz + Math.cos(turn) * off * 0.6];
    const size = sizeOf(n);
    if (isTaken(x, z, size > IN_THE_WAY_M ? size : 0)) continue;
    const y = groundAt(x, z);
    boulder(b, x, y + size * 0.12, z, [size * 1.25, size * 0.8, size], n % 3 === 1 ? PALE_CHERT : CHERT, roll); // prettier-ignore
    if (size > IN_THE_WAY_M)
      solids.push(solid({ x, y, z }, 0, 0, size * 1.7, size * 1.4, size * 0.75));
  }
}

/** Bunch grass: a sheaf of blades that lean out all round, each to be seen from both sides. */
export function tussock(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  roll: () => number,
): void {
  const wears = GRASS[Math.floor(roll() * GRASS.length)] ?? GRASS[0];
  const first = roll() * Math.PI * 2;
  for (let blade = 0; blade < BLADES; blade += 1) {
    const turn = first + ((blade + roll() * 0.6) / BLADES) * Math.PI * 2;
    const [ox, oz] = [Math.sin(turn), Math.cos(turn)];
    const [long, lean] = [0.42 + roll() * 0.34, 0.16 + roll() * 0.3];
    const left: Point = [x + ox * 0.05 - oz * 0.06, y - 0.05, z + oz * 0.05 + ox * 0.06];
    const right: Point = [x + ox * 0.05 + oz * 0.06, y - 0.05, z + oz * 0.05 - ox * 0.06];
    const tip: Point = [x + ox * lean, y + long, z + oz * lean];
    b.triangle(left, right, tip, wears);
    b.triangle(right, left, tip, wears);
  }
}

/** A pavement is this wide, and has no more grass on it than the road has. */
const KERB_M = 4;

/** Whether a place is on a road or the pavement beside it. */
export const isStreet =
  (isRoad: (x: number, z: number) => boolean | null) =>
  (x: number, z: number): boolean =>
    [[0, 0], [KERB_M, 0], [-KERB_M, 0], [0, KERB_M], [0, -KERB_M]].some(
      ([dx, dz]) => isRoad(x + dx!, z + dz!) === true,
    ); // prettier-ignore

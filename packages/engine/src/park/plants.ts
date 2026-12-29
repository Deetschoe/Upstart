/** What grows in the beds and the glass house, and the trees that are cut to a shape by hand. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';
import { paint } from './parts.js';

export const LEAF = paint(0x4f7a3a);
export const DARK_LEAF = paint(0x2f5a34);
export const FRESH_LEAF = paint(0x7aa348);
const BARK = paint(0x6e5f50);
const SOIL = paint(0x5a4433);

/** A palm: a bent stem and a head of long leaves that hang. */
export function palm(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  high: number,
  leaves: number,
  long: number,
  roll: () => number,
  wears: Paint = LEAF,
): void {
  const [bx, bz] = [(roll() - 0.5) * high * 0.12, (roll() - 0.5) * high * 0.12];
  const middle: Point = [x + bx * 0.4, y + high * 0.5, z + bz * 0.4];
  const top: Point = [x + bx, y + high, z + bz];
  strut(b, [x, y, z], middle, 0.16 + high * 0.022, BARK, 4);
  strut(b, middle, top, 0.11 + high * 0.016, BARK, 4);
  for (let i = 0; i < leaves; i += 1) {
    const a = ((i + roll() * 0.5) / leaves) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const reach = long * (0.8 + roll() * 0.4);
    const rise = 0.35 + roll() * 0.5;
    const wide = long * 0.13;
    const knee: Point = [top[0] + s * reach * 0.5, top[1] + reach * 0.3 * rise, top[2] + c * reach * 0.5]; // prettier-ignore
    const tip: Point = [
      top[0] + s * reach,
      top[1] - reach * 0.35 * (1.3 - rise),
      top[2] + c * reach,
    ];
    const left: Point = [knee[0] + c * wide, knee[1] - wide * 0.6, knee[2] - s * wide];
    const right: Point = [knee[0] - c * wide, knee[1] - wide * 0.6, knee[2] + s * wide];
    // Folded along its rib, and to be seen from above and below.
    b.triangle(top, left, knee, wears);
    b.triangle(top, knee, right, wears);
    b.triangle(left, tip, knee, wears);
    b.triangle(knee, tip, right, wears);
    b.triangle(top, knee, left, DARK_LEAF);
    b.triangle(top, right, knee, DARK_LEAF);
    b.triangle(left, knee, tip, DARK_LEAF);
    b.triangle(knee, right, tip, DARK_LEAF);
  }
}

/** Something broad-leaved, as a heap of blades from one foot. */
export function shrub(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  high: number,
  blades: number,
  roll: () => number,
  wears: Paint = FRESH_LEAF,
): void {
  for (let i = 0; i < blades; i += 1) {
    const a = ((i + roll() * 0.6) / blades) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const up = high * (0.6 + roll() * 0.4);
    const out = high * (0.35 + roll() * 0.45);
    const wide = high * 0.17;
    const root: Point = [x, y, z];
    const tip: Point = [x + s * out, y + up, z + c * out];
    const one: Point = [
      x + s * out * 0.55 + c * wide,
      y + up * 0.62,
      z + c * out * 0.55 - s * wide,
    ];
    const two: Point = [
      x + s * out * 0.55 - c * wide,
      y + up * 0.62,
      z + c * out * 0.55 + s * wide,
    ];
    b.quad(root, one, tip, two, wears);
    b.quad(root, two, tip, one, DARK_LEAF);
  }
}

/**
 * A tree of the Concourse. Every winter all of the year's wood is cut off at the same knuckles,
 * so it is a short thick stem, a few crooked arms, and a round dense head.
 */
export function pollard(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  roll: () => number,
): void {
  const high = 2.3 + roll() * 0.4;
  const lean = (roll() - 0.5) * 0.3;
  const top: Point = [x + lean, y + high, z + (roll() - 0.5) * 0.3];
  strut(b, [x, y, z], top, 0.42, BARK, 4);
  const arms = 4 + Math.floor(roll() * 2);
  const wears = [LEAF, paint(0x5b8540), paint(0x456f38)][Math.floor(roll() * 3)] ?? LEAF;
  for (let i = 0; i < arms; i += 1) {
    const a = ((i + roll() * 0.4) / arms) * Math.PI * 2;
    const out = 1.15 + roll() * 0.5;
    const end: Point = [top[0] + Math.sin(a) * out, top[1] + 0.75 + roll() * 0.4, top[2] + Math.cos(a) * out]; // prettier-ignore
    strut(b, top, end, 0.2, BARK, 3);
    const r = 0.95 + roll() * 0.3;
    ball(b, end[0], end[1] + 0.35, end[2], [r, r * 0.8, r], wears, 6, 4);
  }
  ball(b, top[0], top[1] + 1.5, top[2], [1.25, 0.95, 1.25], wears, 7, 4);
}

/** Beds of flowers that lie on ground which is not flat: `groundY` is asked for every plant. */
export function flowerBed(
  b: PlaceBuilder,
  groundY: (x: number, z: number) => number,
  inBed: (x: number, z: number) => Paint | null,
  box: readonly [x0: number, z0: number, x1: number, z1: number],
  everyM: number,
  roll: () => number,
): void {
  const [x0, z0, x1, z1] = box;
  const half = everyM / 2;
  for (let x = x0 + half; x < x1; x += everyM) {
    for (let z = z0 + half; z < z1; z += everyM) {
      const wears = inBed(x, z);
      if (wears === null) continue;
      const at = (dx: number, dz: number): Point => [
        x + dx * half,
        groundY(x + dx * half, z + dz * half) + 0.05,
        z + dz * half,
      ];
      b.quad(at(-1, 1), at(1, 1), at(1, -1), at(-1, -1), SOIL);
      const [px, pz] = [x + (roll() - 0.5) * half, z + (roll() - 0.5) * half];
      const y = groundY(px, pz) + 0.05;
      const r = everyM * 0.46;
      b.tin(px, y, pz, r, r * 0.8, 0.16 + roll() * 0.08, LEAF, { sides: 4, top: null });
      b.tin(px, y + 0.17, pz, r * 0.95, 0.03, 0.14 + roll() * 0.08, wears, { sides: 5, top: null });
    }
  }
}

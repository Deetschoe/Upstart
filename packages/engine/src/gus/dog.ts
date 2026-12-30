/**
 * The dog outside. A doodle, of course. He has been told ten minutes, he has seen the prices, and
 * his head follows whoever comes past.
 */

import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { toned } from '../places/eateries/food.js';
import { ball, strut } from '../sights/shapes.js';
import { pavementAt } from './site.js';

const CURLS = 0xd9ac6c;
const DARK = 0x2a211d;
const COLLAR = 0xc8372d;

/** Where he sits, along the front and out from it, and which way his body faces. */
export const DOG = Object.freeze({ along: 1.95, out: 1.12, turn: -0.5 });
/** The top of his neck, over the paws. */
const NECK: Point = [0, 0.56, 0.1];

/** Body and lead. The head is a mesh of its own, because it moves. */
export function dogsBody(b: PlaceBuilder): void {
  const y = pavementAt(DOG.along);
  b.at(DOG.along, y, DOG.out, DOG.turn, () => {
    ball(b, 0, 0.2, -0.14, [0.17, 0.2, 0.19], { hex: toned(CURLS, 0.9) }, 6, 4);
    ball(b, 0, 0.38, 0.03, [0.145, 0.22, 0.15], { hex: CURLS }, 6, 4);
    for (const side of [-1, 1]) {
      ball(b, side * 0.14, 0.11, -0.08, [0.075, 0.11, 0.15], { hex: toned(CURLS, 0.82) }, 5, 3);
      strut(b, [side * 0.075, 0.34, 0.1], [side * 0.08, 0.02, 0.15], 0.07, { hex: CURLS });
      b.box(side * 0.08, 0, 0.18, 0.08, 0.05, 0.12, { hex: toned(CURLS, 1.08) });
    }
    strut(b, [0, 0.07, -0.28], [0.19, 0.06, -0.42], 0.075, { hex: toned(CURLS, 1.08) });
    b.tin(0, 0.5, 0.08, 0.098, 0.092, 0.045, { hex: COLLAR }, { sides: 7, top: null });
  });
  // From the collar down to the ground, and up to a hook in the wall.
  const ground: Point = [DOG.along + 0.34, y + 0.02, 0.72];
  strut(b, [DOG.along, y + 0.5, DOG.out], ground, 0.016, { hex: COLLAR }, 3);
  strut(b, ground, [DOG.along + 0.42, y + 0.98, 0.34], 0.016, { hex: COLLAR }, 3);
  b.box(DOG.along + 0.42, y + 0.96, 0.32, 0.05, 0.07, 0.05, { hex: DARK });
}

export const DOGS_HEAD_AT: Point = (() => {
  const [sin, cos] = [Math.sin(DOG.turn), Math.cos(DOG.turn)];
  return [DOG.along + NECK[2] * sin, pavementAt(DOG.along) + NECK[1], DOG.out + NECK[2] * cos];
})();

/** Looking along local +z, hung by the neck. */
export function dogsHead(b: PlaceBuilder): void {
  strut(b, [0, -0.07, -0.02], [0, 0.06, 0], 0.15, { hex: CURLS });
  ball(b, 0, 0.13, 0.02, [0.125, 0.125, 0.125], { hex: CURLS }, 7, 5);
  ball(b, 0, 0.22, 0.03, [0.1, 0.06, 0.09], { hex: toned(CURLS, 1.12) }, 6, 3);
  ball(b, 0, 0.09, 0.14, [0.068, 0.056, 0.09], { hex: toned(CURLS, 1.14) }, 6, 4);
  ball(b, 0, 0.115, 0.228, [0.03, 0.023, 0.02], { hex: DARK }, 6, 3);
  b.box(0, 0.028, 0.185, 0.042, 0.012, 0.075, { hex: 0xe58a92 });
  for (const side of [-1, 1]) {
    ball(b, side * 0.125, 0.09, 0, [0.04, 0.115, 0.07], { hex: toned(CURLS, 0.78) }, 5, 4);
    ball(b, side * 0.052, 0.155, 0.13, [0.018, 0.02, 0.013], { hex: DARK }, 5, 3);
    b.box(side * 0.047, 0.158, 0.1435, 0.008, 0.008, 0.002, { hex: 0xffffff, glow: 1 });
  }
}

const NEAR_M = 7;
const wrap = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

/** Which way he looks, as nod, turn and tilt: at whoever is near, or at nothing in particular. */
export function dogLooks(seconds: number, who: { along: number; out: number }): Point {
  const [dx, dz] = [who.along - DOG.along, who.out - DOG.out];
  const away = Math.hypot(dx, dz);
  const idle = Math.sin(seconds * 0.4) * 0.5 + Math.sin(seconds * 0.93) * 0.2;
  const near = Math.min(1, Math.max(0, NEAR_M - away));
  const toThem = Math.max(-1.35, Math.min(1.35, wrap(Math.atan2(dx, dz) - DOG.turn)));
  const nod = -0.35 * near * Math.min(1, 2.2 / Math.max(0.6, away));
  // One ear up. He has a question, and it is about the ice.
  const tilt = near * 0.26 * Math.sin(seconds * 0.55) ** 3;
  return [nod, DOG.turn + idle * (1 - near) + toThem * near, tilt];
}

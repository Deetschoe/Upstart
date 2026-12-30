/** The people of Mission Bay: visitors as everywhere (`wharf/folk.ts`) and what they carry. */

import { fourLegs } from '../park/critter-bodies.js';
import { paint } from '../park/parts.js';
import type { Body } from '../park/puppets.js';
import type { ExtraClothes } from '../people/extras.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';
import { buildVisitor, JOINTS } from '../wharf/folk.js';
import type { Kind } from './crowd-plan.js';
import { write } from './letters.js';

/** After the six parts of somebody: what he has with him, and what of it moves with an arm. */
export const [GEAR, HELD] = [6, 7] as const;
/** The board of a scooter, and how far a kayak's seat is under the hips of its body. */
export const DECK_M = 0.14;
export const SEAT_M = 0.86;

const BLUE = 0x1d428a;
const GOLD = 0xf5b92e;
const STEEL = paint(0xb9c0c4);
const TYRE = paint(0x24262a);
const [TOP, PACK] = [1, 6] as const;

/**
 * The dice with some of the throws laid down. They fall in the order that a visitor is put
 * together: skin, top, legs, hair, shoes, sleeves, pack, and then hair or hat.
 */
function loaded(roll: () => number, throws: Readonly<Record<number, number>>): () => number {
  let n = 0;
  return () => {
    const own = roll();
    const laid = throws[n];
    n += 1;
    return laid ?? own;
  };
}

function wheel(b: PlaceBuilder, x: number, y: number, z: number, r: number): void {
  const sides = 8;
  for (let i = 0; i < sides; i += 1) {
    const [p, q] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    strut(b, [x, y + Math.sin(p) * r, z + Math.cos(p) * r], [x, y + Math.sin(q) * r, z + Math.cos(q) * r], 0.045, TYRE, 3); // prettier-ignore
  }
}

/** A ribbon round the neck, and the card that opens every door but the one he needs. */
function lanyard(b: PlaceBuilder, hex: number): void {
  const ribbon = paint(hex);
  for (const s of [1, -1]) strut(b, [s * 0.1, 1.43, 0.13], [s * 0.015, 1.13, 0.212], 0.024, ribbon, 3); // prettier-ignore
  b.box(0, 1.0, 0.205, 0.1, 0.13, 0.014, paint(0xf7f5ee));
  b.box(0, 1.1, 0.207, 0.1, 0.028, 0.015, ribbon);
  b.box(-0.02, 1.035, 0.207, 0.036, 0.045, 0.015, paint(0x8a6a55));
}

/** Two boxes of dry ice, a flask, and a sticker that nobody reads. */
function trolley(b: PlaceBuilder): void {
  for (const y of [0.2, 0.62]) b.box(0, y, 0.92, 0.56, 0.03, 0.86, STEEL);
  for (const x of [-0.27, 0.27]) {
    strut(b, [x, 0.12, 0.5], [x, 0.98, 0.48], 0.035, STEEL, 4);
    strut(b, [x, 0.12, 1.34], [x, 0.66, 1.34], 0.035, STEEL, 4);
    for (const z of [0.52, 1.32]) wheel(b, x, 0.07, z, 0.055);
  }
  strut(b, [-0.27, 0.98, 0.48], [0.27, 0.98, 0.48], 0.035, STEEL, 4);
  b.box(0, 0.65, 0.8, 0.44, 0.3, 0.36, paint(0xf4f4ef));
  b.box(0, 0.95, 0.8, 0.46, 0.05, 0.38, paint(0xe8e6de));
  b.box(0, 0.73, 0.985, 0.16, 0.13, 0.012, paint(0xe0702c));
  b.box(0, 0.23, 0.92, 0.42, 0.26, 0.5, paint(0x3f7fb8));
  b.tin(0.02, 0.65, 1.18, 0.12, 0.12, 0.32, STEEL, { sides: 8 });
  b.tin(0.02, 0.97, 1.18, 0.07, 0.05, 0.1, TYRE, { sides: 8 });
}

function pram(b: PlaceBuilder, hex: number): void {
  const [cloth, dark] = [paint(hex), paint(0x2d3138)];
  for (const x of [-0.24, 0.24]) {
    strut(b, [x, 1.02, 0.46], [x, 0.3, 1.18], 0.035, STEEL, 4);
    strut(b, [x, 0.3, 0.66], [x, 0.66, 0.98], 0.03, STEEL, 4);
    wheel(b, x, 0.17, 0.68, 0.15);
    wheel(b, x, 0.12, 1.2, 0.1);
  }
  strut(b, [-0.24, 1.02, 0.46], [0.24, 1.02, 0.46], 0.05, dark, 4);
  b.box(0, 0.56, 0.92, 0.4, 0.2, 0.62, cloth);
  b.box(0, 0.28, 0.92, 0.36, 0.14, 0.4, dark);
  // The hood, and who looks out from under it.
  for (let i = 0; i < 4; i += 1) {
    const [p, q] = [(i / 4) * 1.75, ((i + 1) / 4) * 1.75];
    const at = (turn: number, x: number) => [x, 0.76 + Math.sin(turn) * 0.34, 0.84 - Math.cos(turn) * 0.26] as const; // prettier-ignore
    b.quad(at(p, 0.2), at(p, -0.2), at(q, -0.2), at(q, 0.2), cloth);
    b.quad(at(q, 0.2), at(q, -0.2), at(p, -0.2), at(p, 0.2), dark);
  }
  ball(b, 0, 0.86, 0.9, [0.085, 0.095, 0.085], paint(0xe8bb96), 6, 4);
  ball(b, 0, 0.91, 0.88, [0.09, 0.07, 0.09], paint(0xf2ead8), 6, 3);
}

/** From the hand to the collar of the dog at `DOG_AT`. */
export const DOG_AT = Object.freeze({ x: 0.55, z: 0.75 });
function lead(b: PlaceBuilder): void {
  strut(b, [0.25, 0.8, 0.06], [DOG_AT.x, 0.55, DOG_AT.z + 0.28], 0.016, paint(0xc8372f), 3);
}

function scooter(b: PlaceBuilder): void {
  const frame = paint(0x2b2f33);
  b.box(0, 0.09, 0.02, 0.17, 0.05, 0.86, frame);
  b.box(0, 0.141, 0.0, 0.14, 0.004, 0.6, paint(0x5b6166));
  strut(b, [0, 0.12, 0.44], [0, 1.08, 0.33], 0.05, paint(0x35b07a), 4);
  strut(b, [-0.25, 1.08, 0.33], [0.25, 1.08, 0.33], 0.035, TYRE, 4);
  wheel(b, 0, 0.11, 0.5, 0.095);
  wheel(b, 0, 0.11, -0.46, 0.095);
  b.box(0, 0.98, 0.39, 0.09, 0.07, 0.03, paint(0xf6efd0));
}

/** Of foam, and always right. */
function finger(b: PlaceBuilder, isBlue: boolean): void {
  const foam = paint(isBlue ? BLUE : GOLD);
  b.box(-0.235, 0.42, 0.03, 0.27, 0.34, 0.11, foam);
  b.box(-0.17, 0.12, 0.03, 0.09, 0.32, 0.1, foam);
  b.box(-0.39, 0.52, 0.03, 0.08, 0.19, 0.1, foam);
}

function rod(b: PlaceBuilder): void {
  strut(b, [-0.24, 0.72, 0.02], [-0.24, 0.5, 0.42], 0.035, TYRE, 4);
  strut(b, [-0.24, 0.5, 0.42], [-0.24, -0.42, 2.35], 0.018, paint(0x7a4b2c), 4);
}

const HULLS = [0xe2572b, 0xf0b429, 0x2f8f9d, 0xd23b57] as const;
/** Round the hips of somebody seated: his legs are inside it. */
function kayak(b: PlaceBuilder, hex: number): void {
  const [hull, deck] = [paint(hex), paint(0xf1ead8)];
  const [low, high] = [SEAT_M - 0.12, SEAT_M + 0.14];
  // Half its width at every station along it.
  const at: readonly (readonly [number, number])[] = [[-1.75, 0.02], [-1.1, 0.24], [-0.2, 0.34], [0.7, 0.31], [1.5, 0.15], [2.0, 0.02]]; // prettier-ignore
  for (let i = 0; i + 1 < at.length; i += 1) {
    const [[z0, w0], [z1, w1]] = [at[i]!, at[i + 1]!];
    const isPit = i === 2;
    b.quad([w0, low, z0], [w1, low, z1], [w1, high, z1], [w0, high, z0], hull);
    b.quad([-w1, low, z1], [-w0, low, z0], [-w0, high, z0], [-w1, high, z1], hull);
    b.quad([-w0, high, z0], [w0, high, z0], [w1, high, z1], [-w1, high, z1], isPit ? TYRE : deck);
  }
}
function paddle(b: PlaceBuilder): void {
  strut(b, [-1.05, 1.14, 0.42], [1.05, 1.14, 0.42], 0.035, TYRE, 4);
  for (const s of [-1, 1]) b.box(s * 1.18, 1.05, 0.42, 0.36, 0.18, 0.03, paint(0xf0b429));
}

const LANYARDS = [0x1f7a8c, 0xd8502c, 0x4b3f8f, 0x2f7a5c] as const;
const PRAMS = [0x5b7f95, 0xb5533c, 0x4f6b57] as const;
/** What is on their backs. The last one has not been found. */
const NUMBERS = ['30', '7', '0', '404', '11', '23'] as const;

/** Somebody of a kind, `n` of them having been made before. */
export function bodyOf(
  kind: Kind,
  n: number,
  roll: () => number,
  wears: (clothes: ExtraClothes) => void,
): Body {
  // prettier-ignore
  const isSeated = kind === 'sitter' || kind === 'paddler';
  const isCoat = (kind === 'scientist' && n % 5 < 2) || kind === 'porter';
  const isFoam = kind === 'fan' && n % 3 === 0;
  const throws: Record<number, number> = {};
  if (isCoat) Object.assign(throws, { [TOP]: 0.45, 5: 0.9, [PACK]: 0.9, 7: roll() * 0.6 });
  else if (kind === 'scientist' || kind === 'fan') throws[PACK] = 0.9;
  // Blue with a yellow cap, or yellow with a blue one.
  if (kind === 'fan') Object.assign(throws, { [TOP]: n % 2 ? 0.15 : 0.25, 7: n % 4 === 0 ? 0.5 : 0.7, 8: n % 2 ? 0.25 : 0.15 }); // prettier-ignore
  if (kind === 'jogger') Object.assign(throws, { 5: 0.1, [PACK]: 0.9 });
  const up = kind === 'scooter' ? DECK_M : 0;
  return {
    joints: [
      ...JOINTS.map(([x, y]) => [x, y + up, 0] as const),
      [0, 0, 0],
      // An arm's gear turns where the arm does; a paddle before the chest.
      kind === 'paddler' ? [0, 1.14, 0.42] : [-0.2, 1.4, 0],
    ],
    build(b, mark): void {
      b.at(0, up, 0, 0, () => {
        if (isCoat) b.tin(0, 0.5, 0, 0.2, 0.18, 0.38, paint(0xf4efe4), { sides: 6, top: null });
        if (kind === 'fan')
          b.at(0, 1.08, -0.205, Math.PI, () => {
            write(b, NUMBERS[n % NUMBERS.length]!, 0.2, paint(n % 2 ? GOLD : BLUE));
          });
        wears(buildVisitor(b, loaded(roll, throws), { size: 1, hasPhone: kind === 'walker', isSeated }, mark)); // prettier-ignore
      });
      if (
        kind === 'scientist' ||
        (kind === 'sitter' && n % 2 === 0) ||
        (kind === 'scooter' && n % 2 === 0)
      )
        // prettier-ignore
        b.at(0, up, 0, 0, () => {
          lanyard(b, LANYARDS[n % LANYARDS.length]!);
        });
      if (kind === 'porter') trolley(b);
      if (kind === 'pram') pram(b, PRAMS[n % PRAMS.length]!);
      if (kind === 'dog') lead(b);
      if (kind === 'scooter') scooter(b);
      if (kind === 'paddler') kayak(b, HULLS[n % HULLS.length]!);
      mark();
      if (isFoam) finger(b, n % 2 === 0);
      if (kind === 'angler') rod(b);
      if (kind === 'paddler') paddle(b);
      mark();
    },
  };
}

// prettier-ignore
export const DOGS: readonly Body[] = [
  fourLegs({ back: 0xc99a5b, belly: 0xe7cfa2, legs: 0xd8b27a, high: 0.56, stout: 1.1, ears: 'down', tail: 0.07, collar: 0xc8372f }),
  fourLegs({ back: 0x2c2a2b, belly: 0xf0ece4, legs: 0xf0ece4, high: 0.46, stout: 1, ears: 'up', tail: 0.06, collar: 0xc8372f }),
  fourLegs({ back: 0x8d8a86, belly: 0xd9d5cc, legs: 0x77736e, high: 0.6, stout: 1.05, ears: 'down', tail: 0.05, collar: 0xc8372f }),
  fourLegs({ back: 0x7b4d2d, belly: 0xb9875a, legs: 0x6a4126, high: 0.4, stout: 1.3, ears: 'down', tail: 0.05, collar: 0xc8372f }),
];

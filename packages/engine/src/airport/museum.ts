/**
 * The quiet corners of a terminal, plan and picture: three glass cases with something in them that
 * nobody else would keep, and past security a room to stretch in before eleven hours in a seat.
 */

import {
  board, DARK, FACES_DOOR, FACES_IN, label, put, stand, STEEL, WHITE,
} from './draw.js'; // prettier-ignore
import { SKIN, type Shape } from './shape.js';
import type { TerminalId } from './site.js';
import { box, type Box } from './terminals.js';

const CASE_A = 12;
const CASE_B: readonly number[] = Object.freeze([-26, -21.6, -17.2]);
const MIDDLE_B = -21.6;
const [CASE_HALF_A, CASE_HALF_B] = [0.55, 1.4];
const PLINTH = 0.85;
const LID = 2.25;

export const CASES: readonly Box[] = Object.freeze(
  CASE_B.map((b) =>
    box(CASE_A - CASE_HALF_A, CASE_A + CASE_HALF_A, b - CASE_HALF_B, b + CASE_HALF_B, LID),
  ),
);
/** Where the label can be read. */
export const CASE_SPOT = Object.freeze({ a: CASE_A - 1.5, b: MIDDLE_B });

/** Opposite the bar, which is where it does the most good. */
const YOGA = Object.freeze({ a0: 81, a1: 85.4, b0: 19, b1: 29 });
const [IN_FROM, IN_TO] = [22.7, 25.3];
const PANE = 2.6;
export const YOGA_WALLS: readonly Box[] = Object.freeze([
  box(YOGA.a0, YOGA.a0 + 0.16, YOGA.b0, IN_FROM, PANE),
  box(YOGA.a0, YOGA.a0 + 0.16, IN_TO, YOGA.b1, PANE),
  box(YOGA.a0, YOGA.a1, YOGA.b0, YOGA.b0 + 0.16, PANE),
  box(YOGA.a0, YOGA.a1, YOGA.b1 - 0.16, YOGA.b1, PANE),
]);
const MAT_A = 83.4;
/** The third is always free. */
const MATS: readonly number[] = Object.freeze([20.4, 22.3, 24.6, 27.2]);
export const YOGIS: readonly (readonly [number, number])[] = Object.freeze([
  [MAT_A, MATS[0] ?? 0],
  [MAT_A, MATS[3] ?? 0],
]);
export const YOGA_SPOT = Object.freeze({ a: MAT_A, b: MATS[2] ?? 0 });

type Thing = 'charger' | 'deck' | 'pretzel' | 'jar' | 'scooter';

interface Show {
  readonly name: string;
  readonly thing: Thing;
  /** What the label says, one after the other. */
  readonly says: readonly string[];
}

export const SHOWS: Readonly<Record<TerminalId, Show>> = Object.freeze({
  intlA: {
    name: 'LIVING BREAD',
    thing: 'jar',
    says: ['"Starter, 1849. Has outlived four bakers and a bakery."', '"Please do not feed it. It has had enough."'],
  },
  t1: {
    name: 'LOST CHARGERS',
    thing: 'charger',
    says: ['"Charger, about 2009. Fits nothing."', '"Left in seat 14C. The search was called off after nine minutes."'],
  },
  t2: {
    name: 'THE PITCH DECK',
    thing: 'deck',
    says: ['"Slide 7: the hockey stick. Artist\'s impression."', '"It is like the others, but for dogs." Closed its round in a day.'],
  },
  t3: {
    name: 'PRETZELS OF FLIGHT',
    thing: 'pretzel',
    says: ['"Eleven grams, 1987. They were bigger once."', '"Served in place of dinner. On loan from an airline."'],
  },
  intlG: {
    name: 'OUT OF THE BAY',
    thing: 'scooter',
    says: ['"Scooter, 2018. Found by a sea lion."', '"Still charging for the ride."'],
  },
}); // prettier-ignore

/** What lies in case `n`, by its middle and the top of the plinth. `side` runs along the case. */
function exhibit(s: Shape, thing: Thing, n: number, b: number): void {
  const bit = (
    side: number, up: number, out: number, wide: number, high: number, deep: number, hex: number, turn = 0,
  ): void => put(s, CASE_A + out, PLINTH + up, b + side, deep, high, wide, hex, SKIN.sign, turn, true); // prettier-ignore
  switch (thing) {
    case 'jar': {
      const tall = 0.42 + n * 0.12;
      bit(0, 0.05, 0, 0.56, tall, 0.5, 0xcfe0e6);
      bit(0, 0.06, -0.02, 0.5, tall * 0.62, 0.5, 0xe9d9b0);
      bit(0, tall + 0.02, 0, 0.62, 0.09, 0.56, 0xb9813c);
      bit(0, tall * 0.35, -0.27, 0.3, 0.16, 0.02, WHITE);
      // The oldest of them has got out.
      if (n === 1) for (const [at, up] of [[-0.3, 0.02], [0.32, 0.02], [-0.42, 0.01]] as const) bit(at, up, -0.1, 0.24, 0.1, 0.3, 0xe9d9b0, at);
      break;
    }
    case 'charger':
      for (let k = 0; k < 3; k += 1) {
        const side = (k - 1) * 0.75;
        bit(side, 0.04, 0, 0.3, 0.2, 0.34, k === n ? WHITE : DARK);
        for (let turn = 0; turn < 4; turn += 1) bit(side, 0.26 + turn * 0.05, 0, 0.5 - turn * 0.07, 0.04, 0.5 - turn * 0.07, turn % 2 === 0 ? 0x59606a : 0x3a4148);
        bit(side + 0.28, 0.05, -0.25, 0.06, 0.05, 0.24, STEEL, 0.4);
      }
      break;
    case 'deck':
      bit(0, 0.12, 0.1, 1.7, 1, 0.05, WHITE);
      if (n === 0) {
        // Up and to the right.
        for (let k = 0; k < 6; k += 1) bit(0.6 - k * 0.24, 0.22, 0.06, 0.15, [0.05, 0.06, 0.08, 0.12, 0.34, 0.74][k] ?? 0, 0.04, 0x2f7f86);
      } else if (n === 1) {
        label(s, 'BUT FOR', CASE_A + 0.05, PLINTH + 0.72, b, 0.2, FACES_DOOR, DARK);
        label(s, 'DOGS', CASE_A + 0.05, PLINTH + 0.3, b, 0.3, FACES_DOOR, 0xb8452f);
      } else {
        for (const [side, hex] of [[0.5, 0x2f6fb8], [0, 0xe07b39], [-0.5, 0x4a9d57]] as const) bit(side, 0.45, 0.06, 0.34, 0.34, 0.04, hex, 0);
        label(s, 'THANK YOU', CASE_A + 0.05, PLINTH + 0.2, b, 0.13, FACES_DOOR, DARK);
      }
      break;
    case 'pretzel': {
      const size = [1.5, 0.95, 0.5][n] ?? 1;
      const dough = 0xa9682f;
      for (const side of [-1, 1]) {
        bit(side * 0.36 * size, 0.1, 0, 0.12 * size, 0.55 * size, 0.12 * size, dough);
        bit(side * 0.2 * size, 0.1 + 0.55 * size, 0, 0.4 * size, 0.12 * size, 0.12 * size, dough);
        bit(side * 0.1 * size, 0.1 + 0.12 * size, 0, 0.12 * size, 0.5 * size, 0.1 * size, dough);
      }
      bit(0, 0.1, 0, 0.84 * size, 0.12 * size, 0.12 * size, dough);
      for (let k = 0; k < 5; k += 1) bit((k - 2) * 0.17 * size, 0.13, -0.07 * size, 0.04, 0.04, 0.02, WHITE);
      break;
    }
    case 'scooter': {
      const green = 0x6f8f5a;
      for (const side of [-0.55, 0.55]) bit(side, 0.03, 0, 0.24, 0.24, 0.08, DARK);
      bit(0, 0.18, 0, 1.1, 0.07, 0.2, n === 1 ? 0xe07b39 : 0x3b7fc0);
      bit(0.6, 0.2, 0, 0.06, 0.95, 0.06, STEEL);
      bit(0.6, 1.1, 0, 0.07, 0.06, 0.5, DARK);
      for (let k = 0; k <= n; k += 1) bit(-0.35 + k * 0.36, 0.25, 0, 0.26, 0.12 + k * 0.08, 0.24, green, k);
      break;
    }
  }
} // prettier-ignore

export function drawCases(s: Shape, id: TerminalId, main: number): void {
  const { name, thing } = SHOWS[id];
  CASE_B.forEach((b, n) => {
    put(s, CASE_A, 0, b, CASE_HALF_A * 2, PLINTH, CASE_HALF_B * 2, main);
    put(s, CASE_A, PLINTH, b, CASE_HALF_A * 2 - 0.1, 0.03, CASE_HALF_B * 2 - 0.1, 0xfff6de, SKIN.sign, 0, true);
    put(s, CASE_A, LID - 0.1, b, CASE_HALF_A * 2, 0.1, CASE_HALF_B * 2, DARK, SKIN.sign, 0, true);
    put(s, CASE_A, LID - 0.13, b, CASE_HALF_A * 2 - 0.3, 0.03, CASE_HALF_B * 2 - 0.3, 0xfff6de, SKIN.sign, 0, true);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        put(s, CASE_A + x * (CASE_HALF_A - 0.03), PLINTH, b + z * (CASE_HALF_B - 0.03), 0.05, LID - PLINTH, 0.05, STEEL);
      }
    }
    put(s, CASE_A - CASE_HALF_A - 0.03, 0.42, b, 0.04, 0.26, 0.5, WHITE, SKIN.sign, 0, true);
    for (const y of [0.49, 0.56, 0.61]) put(s, CASE_A - CASE_HALF_A - 0.05, y, b, 0.03, 0.025, 0.36, DARK, SKIN.sign, 0, true);
    exhibit(s, thing, n, b);
  });
  for (const side of [-1, 1]) put(s, CASE_A, LID, MIDDLE_B + side * 1.2, 0.08, 0.5, 0.08, STEEL);
  for (const facing of [FACES_DOOR, FACES_IN]) board(s, [name], CASE_A + (facing === FACES_IN ? 0.1 : -0.1), LID + 0.45, MIDDLE_B, 5.4, 0.8, facing, main);
} // prettier-ignore

export function drawYoga(s: Shape): void {
  const [WOOD, GLASS] = [0xb98a58, 0xbfd9d6];
  const midA = (YOGA.a0 + YOGA.a1) / 2;
  const midB = (YOGA.b0 + YOGA.b1) / 2;
  s.slab(YOGA.a0, YOGA.a1, YOGA.b0, YOGA.b1, 0.05, 0xc79f6e, SKIN.sign);
  for (let a = YOGA.a0 + 0.55; a < YOGA.a1; a += 0.55) s.slab(a, a + 0.02, YOGA.b0, YOGA.b1, 0.06, WOOD, SKIN.sign);
  for (const wall of YOGA_WALLS) {
    // Wood to the waist, so that nobody is watched falling over, and frosted above.
    stand(s, wall, WOOD, SKIN.sign, 0, 1.1);
    stand(s, wall, GLASS, SKIN.sign, 1.1);
  }
  put(s, YOGA.a0 + 0.08, PANE, midB, 0.24, 0.16, YOGA.b1 - YOGA.b0, WOOD, SKIN.sign, 0, true);
  for (const b of [IN_FROM, IN_TO]) put(s, YOGA.a0 + 0.08, 0, b, 0.24, PANE, 0.12, WOOD);
  board(s, ['YOGA ROOM'], YOGA.a0 - 0.08, PANE + 0.16, midB, 5, 0.85, FACES_DOOR, 0x2f7a78);
  label(s, 'NO CALLS', YOGA.a0 - 0.02, 1.7, 21, 0.3, FACES_DOOR, 0x2a3c63);
  // The mirror, with a barre in front of it.
  put(s, YOGA.a1 - 0.1, 0, midB, 0.12, 2.4, YOGA.b1 - YOGA.b0 - 0.4, 0xdcebee);
  for (const b of [21.4, 24, 26.6]) put(s, YOGA.a1 - 0.17, 0, b, 0.02, 2.4, 0.04, STEEL);
  put(s, YOGA.a1 - 0.35, 1, midB, 0.06, 0.06, YOGA.b1 - YOGA.b0 - 0.6, WOOD, SKIN.sign, 0, true);
  MATS.forEach((b, n) => {
    put(s, MAT_A, 0.05, b, 2, 0.03, 0.8, [0x7a4fa8, 0xd9903d, 0x2f7f86, 0xb8452f][n] ?? DARK, SKIN.sign, 0, true);
  });
  // One has left the mat rolled out and the shoes, and has gone to the wrong gate.
  for (const [a, b] of [[81.6, 19.7], [81.6, 20], [81.6, 28], [81.65, 28.3], [81.6, 21.9], [81.65, 22.2]] as const) put(s, a, 0.05, b, 0.3, 0.12, 0.12, 0x3a2a20);
  put(s, midA + 1.4, 0.05, 28.4, 0.2, 0.5, 0.2, 0x7fae6a);
  put(s, midA + 1.4, 0.5, 28.4, 0.5, 0.5, 0.5, 0x5f8f4f, SKIN.sign, 0.6, true);
} // prettier-ignore

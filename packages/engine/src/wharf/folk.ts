/** Visitors, simple enough for sixty of them: how one is put together out of parts that turn. */

import { type Paint, type PlaceBuilder } from '../places/place-builder.js';
import { choose } from '../places/sheet.js';
import { ball, strut } from '../sights/shapes.js';

const SKIN = [0xe8bb96, 0xc98f62, 0xa86e44, 0x74472c, 0xf0cba6] as const;
const TOPS = [
  0xd9502f, 0x2f6fa8, 0xefb23c, 0x2f7a5c, 0xf4efe4, 0x7a4f86, 0x3b4654, 0xe48aa0, 0x5aa6b4,
  0xb23a3f,
] as const;
const LEGS = [0x3f556f, 0x2e3440, 0xb9a684, 0x55606a, 0x6c5a48] as const;
const HAIR = [0x2a1d16, 0x5b3a22, 0xc79a55, 0x17181a, 0x8d8a86, 0x8a3f22] as const;

/** The parts of a visitor that move on their own, in the order they are built. */
export const PART = Object.freeze({ body: 0, head: 1, armL: 2, armR: 3, legL: 4, legR: 5 });
export const PARTS = 6;
/** Where each part turns, over the feet of somebody of full size. */
export const JOINTS: readonly (readonly [x: number, y: number])[] = Object.freeze([
  [0, 0.9],
  [0, 1.46],
  [0.2, 1.4],
  [-0.2, 1.4],
  [0.09, 0.88],
  [-0.09, 0.88],
]);

export interface Looks {
  readonly size: number;
  /** Something in the right hand to take pictures with. */
  readonly hasPhone: boolean;
  readonly isSeated: boolean;
  /** Somebody in particular, and not whoever the dice make. */
  readonly wears?: Readonly<Record<'skin' | 'top' | 'legs' | 'hair' | 'pack', number>>;
}

/** One visitor facing +z with his feet at nought. `mark` hears where each part ends. */
export function buildVisitor(
  b: PlaceBuilder,
  roll: () => number,
  { size, hasPhone, isSeated, wears }: Looks,
  mark: (part: number) => void,
): void {
  const s = size;
  const skin: Paint = { hex: wears?.skin ?? choose(roll, SKIN, SKIN[0]) };
  const top: Paint = { hex: wears?.top ?? choose(roll, TOPS, TOPS[0]) };
  const legs: Paint = { hex: wears?.legs ?? choose(roll, LEGS, LEGS[0]) };
  const hair: Paint = { hex: wears?.hair ?? choose(roll, HAIR, HAIR[0]) };
  const shoe: Paint = { hex: roll() < 0.5 ? 0xf0ede6 : 0x2b2724 };
  const isBare = roll() < 0.45;

  b.tin(0, 0.84 * s, 0, 0.165 * s, 0.215 * s, 0.6 * s, top, { sides: 6 });
  b.tin(0, 0.8 * s, 0, 0.17 * s, 0.17 * s, 0.09 * s, legs, { sides: 6, top: null });
  if (wears || roll() < 0.35)
    b.box(0, 0.98 * s, -0.24 * s, 0.3 * s, 0.4 * s, 0.17 * s, {
      hex: wears?.pack ?? choose(roll, TOPS, TOPS[1]),
    });
  mark(PART.body);

  b.tin(0, 1.42 * s, 0, 0.06 * s, 0.06 * s, 0.1 * s, skin, { sides: 5, top: null });
  ball(b, 0, 1.62 * s, 0.01, [0.105 * s, 0.135 * s, 0.118 * s], skin, 6, 4);
  const style = wears ? 0.5 : roll();
  ball(b, 0, 1.68 * s, -0.025 * s, [0.12 * s, 0.105 * s, 0.125 * s], hair, 5, 3);
  if (style < 0.4)
    b.tin(0, 1.4 * s, -0.075 * s, 0.1 * s, 0.11 * s, 0.26 * s, hair, { sides: 4, top: null });
  if (style > 0.62) {
    // A cap or a sun hat.
    const hat: Paint = { hex: choose(roll, TOPS, TOPS[2]) };
    b.tin(0, 1.7 * s, -0.01 * s, 0.135 * s, 0.1 * s, 0.11 * s, hat, { sides: 6 });
    if (style > 0.82)
      b.tin(0, 1.69 * s, -0.01 * s, 0.24 * s, 0.13 * s, 0.03 * s, hat, { sides: 6, under: hat });
    else b.box(0, 1.7 * s, 0.16 * s, 0.17 * s, 0.02 * s, 0.14 * s, hat);
  }
  mark(PART.head);

  for (const side of [1, -1]) {
    const x = side * 0.235 * s;
    strut(b, [x * 0.92, 1.4 * s, 0], [x, 1.12 * s, 0], 0.11 * s, top, 3);
    strut(b, [x, 1.13 * s, 0], [x * 0.98, 0.84 * s, 0.03 * s], 0.085 * s, isBare ? skin : top, 3);
    b.box(x * 0.98, 0.75 * s, 0.03 * s, 0.08 * s, 0.1 * s, 0.08 * s, skin);
    if (side < 0 && hasPhone)
      b.box(x * 0.98, 0.7 * s, 0.05 * s, 0.09 * s, 0.13 * s, 0.022, { hex: 0x1d2024 });
    mark(side > 0 ? PART.armL : PART.armR);
  }
  for (const side of [1, -1]) {
    const x = side * 0.09 * s;
    if (isSeated) {
      strut(b, [x, 0.88 * s, 0], [x * 3, 0.72 * s, 0.34 * s], 0.14 * s, legs);
      strut(b, [x * 3, 0.74 * s, 0.34 * s], [x * 3.1, 0.34 * s, 0.26 * s], 0.11 * s, legs);
      b.box(x * 3.1, 0.27 * s, 0.31 * s, 0.09 * s, 0.08 * s, 0.24 * s, shoe);
    } else {
      strut(b, [x, 0.88 * s, 0], [x * 1.1, 0.06 * s, 0], 0.135 * s, legs);
      b.box(x * 1.1, 0, 0.05 * s, 0.1 * s, 0.08 * s, 0.26 * s, shoe);
    }
    mark(side > 0 ? PART.legL : PART.legR);
  }
}

/** The few strokes every part of a terminal is drawn with, in metres of its own plan. */

import { Shape, SKIN } from './shape.js';
import { panel, writeOn } from './signs.js';
import type { Box } from './terminals.js';

export const WHITE = 0xf1efe9;
export const WALL = 0xdcd8cd;
export const STEEL = 0x9aa3a8;
export const DARK = 0x23282e;
/** Overhead signs: white on black, and yellow for the gates. */
export const BOARD = 0x15181c;
export const YELLOW = 0xf6c62d;
/** Which way a sign is read from: into the building, out of it, and from either side. */
export const FACES_DOOR = -Math.PI / 2;
export const FACES_IN = Math.PI / 2;
export const FACES_RIGHT = 0;
export const FACES_LEFT = Math.PI;

export const planShape = (): Shape => new Shape(0, 0, 0);

/** A box from the plan, standing on the floor. */
export function stand(
  shape: Shape,
  { a0, a1, b0, b1, high }: Box,
  hex: number,
  skin: number = SKIN.sign,
  y = 0,
  tall = high - y,
): void {
  shape.box((a0 + a1) / 2, y, (b0 + b1) / 2, a1 - a0, tall, b1 - b0, hex, skin);
}

/** A small box anywhere, by its middle and its foot. */
export function put(
  shape: Shape,
  a: number,
  y: number,
  b: number,
  alongA: number,
  high: number,
  alongB: number,
  hex: number,
  skin: number = SKIN.sign,
  turn = 0,
  base = false,
): void {
  shape.box(a, y, b, alongA, high, alongB, hex, skin, turn, base);
}

export function board(
  shape: Shape,
  lines: readonly string[],
  a: number,
  y: number,
  b: number,
  wide: number,
  high: number,
  facing: number,
  back: number = BOARD,
  ink: number = WHITE,
): void {
  panel(shape, lines, a, y, b, wide, high, facing, back, ink, 0.18);
}

export function label(
  shape: Shape,
  text: string,
  a: number,
  y: number,
  b: number,
  size: number,
  facing: number,
  ink: number = WHITE,
): void {
  writeOn(shape, text, a, y, b, size, facing, ink);
}

export const lineLong = (text: string, size: number): number => (text.length * 5.8 * size) / 6;

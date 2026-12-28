/** Letters of bent tube, as they stand on the roofs of piers and theatres. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import { strut } from './shapes.js';

/** Strokes on a field one wide and one high, from the lower left. */
const STROKES: Readonly<Record<string, readonly (readonly [number, number])[]>> = Object.freeze({
  P: [
    [0, 0],
    [0, 1],
    [0.7, 1],
    [0.9, 0.8],
    [0.9, 0.62],
    [0.7, 0.44],
    [0, 0.44],
  ],
  O: [
    [0.25, 0],
    [0, 0.25],
    [0, 0.75],
    [0.25, 1],
    [0.7, 1],
    [0.95, 0.75],
    [0.95, 0.25],
    [0.7, 0],
    [0.25, 0],
  ],
  R: [
    [0, 0],
    [0, 1],
    [0.7, 1],
    [0.9, 0.8],
    [0.9, 0.62],
    [0.7, 0.46],
    [0, 0.46],
    [0.45, 0.46],
    [0.95, 0],
  ],
  T: [
    [0, 1],
    [1, 1],
    [0.5, 1],
    [0.5, 0],
  ],
  F: [
    [0, 0],
    [0, 0.5],
    [0.7, 0.5],
    [0, 0.5],
    [0, 1],
    [0.9, 1],
  ],
  S: [
    [0, 0.12],
    [0.2, 0],
    [0.7, 0],
    [0.9, 0.2],
    [0.85, 0.42],
    [0.1, 0.6],
    [0, 0.82],
    [0.2, 1],
    [0.7, 1],
    [0.9, 0.88],
  ],
  A: [
    [0, 0],
    [0.45, 1],
    [0.7, 0.42],
    [0.2, 0.42],
    [0.7, 0.42],
    [0.95, 0],
  ],
  N: [
    [0, 0],
    [0, 1],
    [0.9, 0],
    [0.9, 1],
  ],
  C: [
    [0.95, 0.2],
    [0.7, 0],
    [0.25, 0],
    [0, 0.25],
    [0, 0.75],
    [0.25, 1],
    [0.7, 1],
    [0.95, 0.8],
  ],
  I: [
    [0.4, 0],
    [0.4, 1],
  ],
  B: [
    [0, 0],
    [0, 1],
    [0.65, 1],
    [0.82, 0.76],
    [0.62, 0.54],
    [0, 0.54],
    [0.68, 0.54],
    [0.92, 0.28],
    [0.7, 0],
    [0, 0],
  ],
  E: [
    [0.85, 0],
    [0, 0],
    [0, 0.5],
    [0.7, 0.5],
    [0, 0.5],
    [0, 1],
    [0.85, 1],
  ],
  '3': [
    [0.02, 0.88],
    [0.3, 1],
    [0.72, 0.96],
    [0.86, 0.76],
    [0.72, 0.56],
    [0.32, 0.53],
    [0.78, 0.48],
    [0.92, 0.26],
    [0.74, 0.04],
    [0.3, 0],
    [0, 0.14],
  ],
  '9': [
    [0.9, 0.62],
    [0.68, 0.42],
    [0.26, 0.42],
    [0.02, 0.6],
    [0.02, 0.82],
    [0.26, 1],
    [0.66, 1],
    [0.9, 0.82],
    [0.9, 0.5],
    [0.72, 0.16],
    [0.3, 0],
  ],
});

const NARROW = Object.freeze({ I: 0.8 }) as Readonly<Record<string, number>>;

/** Writes `text` with its middle at the origin's x, standing on y 0 and facing +z. */
export function writeInTube(
  b: PlaceBuilder,
  text: string,
  high: number,
  thick: number,
  paint: Paint,
): void {
  const wide = high * 0.66;
  const widthOf = (letter: string): number => wide * (letter === ' ' ? 0.7 : (NARROW[letter] ?? 1));
  const gap = high * 0.3;
  const letters = [...text];
  let x = -letters.reduce((sum, letter) => sum + widthOf(letter) + gap, -gap) / 2;
  for (const letter of letters) {
    const strokes = STROKES[letter] ?? [];
    for (let i = 0; i + 1 < strokes.length; i += 1) {
      const [[x0, y0], [x1, y1]] = [strokes[i] ?? [0, 0], strokes[i + 1] ?? [0, 0]];
      strut(b, [x + x0 * wide, y0 * high, 0], [x + x1 * wide, y1 * high, 0], thick, paint);
    }
    x += widthOf(letter) + gap;
  }
}

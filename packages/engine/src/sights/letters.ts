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
  forStrokes(text, high, ([ax, ay], [bx, by]) => {
    strut(b, [ax, ay, 0], [bx, by, 0], thick, paint);
  });
}

type Dot = readonly [x: number, y: number];

/** Every stroke of a text that stands on nought and has nought in its middle. */
function forStrokes(text: string, high: number, each: (from: Dot, to: Dot) => void): void {
  const wide = high * 0.66;
  const widthOf = (letter: string): number => wide * (letter === ' ' ? 0.7 : (NARROW[letter] ?? 1));
  const gap = high * 0.3;
  const letters = [...text];
  let x = -letters.reduce((sum, letter) => sum + widthOf(letter) + gap, -gap) / 2;
  for (const letter of letters) {
    const strokes = STROKES[letter] ?? [];
    for (let i = 0; i + 1 < strokes.length; i += 1) {
      const [[x0, y0], [x1, y1]] = [strokes[i] ?? [0, 0], strokes[i + 1] ?? [0, 0]];
      each([x + x0 * wide, y0 * high], [x + x1 * wide, y1 * high]);
    }
    x += widthOf(letter) + gap;
  }
}

/**
 * The same letters painted flat on a board that faces +z. Every stroke runs on a little into the
 * next, so that a round letter closes.
 */
export function writeFlat(
  b: PlaceBuilder,
  text: string,
  high: number,
  thick: number,
  paint: Paint,
): void {
  const h = thick / 2;
  forStrokes(text, high, ([ax, ay], [bx, by]) => {
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const [ux, uy] = [((bx - ax) / long) * h, ((by - ay) / long) * h];
    const [x0, y0, x1, y1] = [ax - ux * 0.8, ay - uy * 0.8, bx + ux * 0.8, by + uy * 0.8];
    b.quad(
      [x0 + uy, y0 - ux, 0],
      [x1 + uy, y1 - ux, 0],
      [x1 - uy, y1 + ux, 0],
      [x0 - uy, y0 + ux, 0],
      paint,
    );
  });
}

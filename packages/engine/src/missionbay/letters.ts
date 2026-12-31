/** Plain capitals of flat strokes, for the names on walls, platforms and trains. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';

/** Strokes on a field four wide and six high: digits are corners, a blank lifts the brush. */
const STROKES: Readonly<Record<string, string>> = Object.freeze({
  A: '00 26 40 12 32',
  B: '00 06 36 45 44 33 03 33 42 41 30 00',
  C: '45 36 16 05 01 10 30 41',
  D: '00 06 26 44 42 20 00',
  E: '40 00 06 46 03 33',
  F: '00 06 46 03 33',
  G: '45 36 16 05 01 10 30 41 43 23',
  H: '00 06 40 46 03 43',
  I: '20 26',
  J: '01 10 30 41 46',
  K: '00 06 46 03 40',
  L: '06 00 40',
  M: '00 06 23 46 40',
  N: '00 06 40 46',
  O: '10 30 41 45 36 16 05 01 10',
  P: '00 06 36 45 44 33 03',
  Q: '10 30 41 45 36 16 05 01 10 22 40',
  R: '00 06 36 45 44 33 03 23 40',
  S: '01 10 30 41 42 33 13 04 05 16 36 45',
  T: '20 26 06 46',
  U: '06 01 10 30 41 46',
  V: '06 20 46',
  W: '06 10 23 30 46',
  X: '00 46 06 40',
  Y: '20 23 06 23 46',
  Z: '06 46 00 40',
  0: '10 30 41 45 36 16 05 01 10',
  1: '05 26 20 10 30',
  2: '05 16 36 45 44 00 40',
  3: '05 16 36 45 44 33 13 33 42 41 30 10 01',
  4: '30 36 02 42',
  5: '46 06 03 33 42 41 30 10 01',
  6: '45 36 16 05 01 10 30 41 42 33 13 02',
  7: '06 46 10',
  8: '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33',
  9: '01 10 30 41 45 36 16 05 04 13 33 44',
  '&': '40 05 16 25 24 01 10 20 42',
  '/': '00 46',
  "'": '25 26',
  '-': '13 33',
});
/** Where the brush is lifted: these letters are more than one line. */
const LIFTS: Readonly<Record<string, readonly number[]>> = Object.freeze({
  A: [3],
  E: [4],
  F: [3],
  H: [2, 4],
  K: [2],
  Q: [9],
  T: [2],
  X: [2],
  1: [3],
});

const WIDE = 0.6;
const GAP = 0.24;
const widthOf = (letter: string): number => (letter === ' ' ? 0.4 : letter === 'I' || letter === "'" ? 0.2 : WIDE); // prettier-ignore

/** How wide a text comes out that is `high`. */
export const textWide = (text: string, high: number): number =>
  ([...text].reduce((sum, letter) => sum + widthOf(letter) + GAP, 0) - GAP) * high;

/**
 * Writes `text` facing local +z, its middle at the origin and its foot on y 0. Every stroke runs on
 * a little into the next one, so that round letters close.
 */
export function write(
  b: PlaceBuilder,
  text: string,
  high: number,
  paint: Paint,
  thick = high * 0.15,
): void {
  let left = -textWide(text, high) / 2;
  const h = thick / 2;
  for (const letter of text) {
    const wide = widthOf(letter);
    const dots = (STROKES[letter] ?? '').split(' ').filter((dot) => dot !== '');
    // A narrow letter is drawn down the middle of its own field.
    const from = left - (WIDE - wide) * 0.5 * high;
    for (let i = 0; i + 1 < dots.length; i += 1) {
      if (LIFTS[letter]?.includes(i + 1) === true) continue;
      const [p, q] = [dots[i]!, dots[i + 1]!];
      const [ax, ay] = [from + (Number(p[0]) / 4) * WIDE * high, (Number(p[1]) / 6) * high];
      const [bx, by] = [from + (Number(q[0]) / 4) * WIDE * high, (Number(q[1]) / 6) * high];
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
    }
    left += (wide + GAP) * high;
  }
}

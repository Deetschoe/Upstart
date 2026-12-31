/** What the people of Chinatown have with them, and what the lion is given. */

import { ball, strut } from '../sights/shapes.js';
import { figureOf, tube, type Figure } from '../valencia/folk-shapes.js';

import { paint } from './page.js';

/** A stool, the case open before it with what others have thought it worth, and the fiddle itself. */
export const erhuThings = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      b.box(0, 0, 0, 0.36, 0.4, 0.3, paint(0x6b4a2a));
      const wood = paint(0x3a1a12);
      strut(b, [0.12, 0.52, 0.17], [0.12, 1.32, 0.24], 0.016, wood, 4);
      strut(b, [0.12, 0.5, 0.11], [0.12, 0.5, 0.25], 0.055, wood, 4);
      strut(b, [0.12, 0.5, 0.25], [0.12, 0.5, 0.256], 0.053, paint(0xc9b98a), 4);
      for (const y of [1.18, 1.26]) strut(b, [0.12, y, 0.14], [0.12, y, 0.24], 0.011, wood, 4);
      strut(b, [-0.36, 0.55, 0.24], [0.2, 0.53, 0.24], 0.007, paint(0xe8dfc8), 3);
      b.box(-0.1, 0, 0.95, 0.8, 0.07, 0.24, paint(0x23201f), paint(0x23201f));
      b.box(-0.1, 0.06, 0.95, 0.74, 0.015, 0.19, paint(0x8c2a2a));
      for (const [x, z] of [[-0.3, 0.92], [-0.12, 0.99], [0.02, 0.91]] as const) b.box(x, 0.075, z, 0.12, 0.004, 0.055, paint(0x9db58a)); // prettier-ignore
    },
  ]); // prettier-ignore
export const lettuceHead = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      ball(b, 0, 0, 0, [0.12, 0.1, 0.12], paint(0x7fb84e), 7, 5);
      for (const [x, z] of [[-0.07, 0.03], [0.07, -0.02], [0, 0.08], [0.01, -0.08]] as const) ball(b, x, 0.03, z, [0.09, 0.075, 0.09], paint(0x8fcc56), 6, 4); // prettier-ignore
    },
  ]); // prettier-ignore
export const leaf = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      tube(b, 0, [[0, 0.02, 0.05], [0.012, 0.07, 0.09], [0.02, 0.03, 0.05]], paint(0x8fc25a), 6); // prettier-ignore
    },
  ]); // prettier-ignore

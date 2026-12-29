/** Dogs, bicycles, and the few other things that move about with the people of the street. */

import type { PlaceBuilder } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';

import { figureOf, tube, type Figure } from './folk-shapes.js';
import { bicycle } from './goods.js';
import { paint, shaded } from './shopfront.js';

/** Metres of a dog that comes up to the knee. It is built round these, and sized as a whole. */
export const DOG_BONES = Object.freeze({ high: 0.34, half: 0.24, neckUp: 0.09, apart: 0.075 });

export interface Coat {
  readonly hex: number;
  /** Muzzle, belly and socks. */
  readonly pale: number;
  readonly ears: 'up' | 'down';
  readonly collar: number;
  readonly isFluffy?: boolean;
}

const COATS: readonly Coat[] = Object.freeze([
  { hex: 0xb87a42, pale: 0xf0dcb8, ears: 'down', collar: 0xc8372d },
  { hex: 0x2b2a2c, pale: 0xb8875a, ears: 'up', collar: 0xe9b63c },
  { hex: 0xe9dcc4, pale: 0xfaf4e6, ears: 'down', collar: 0x2f6f9c, isFluffy: true },
  { hex: 0x7a6a58, pale: 0xe8e0d0, ears: 'up', collar: 0x3f7d44 },
  { hex: 0xd0a05a, pale: 0xf3e4c4, ears: 'up', collar: 0xd9713a },
] as const);

function dogHead(b: PlaceBuilder, { hex, pale, ears, isFluffy }: Coat): void {
  const [coat, light, dark] = [paint(hex), paint(pale), paint(0x1c1817)];
  strut(b, [0, -0.08, -0.03], [0, 0.07, 0.05], isFluffy === true ? 0.16 : 0.115, coat);
  ball(b, 0, 0.115, 0.075, [0.072, 0.07, 0.082], coat, 8, 5);
  b.box(0, 0.062, 0.17, 0.062, 0.055, 0.12, light);
  b.box(0, 0.098, 0.228, 0.036, 0.026, 0.024, dark);
  // The tongue is out: it has been a nice walk.
  b.box(0.012, 0.042, 0.19, 0.026, 0.02, 0.06, paint(0xd9707a));
  for (const side of [-1, 1]) {
    b.box(side * 0.034, 0.128, 0.142, 0.017, 0.02, 0.012, dark);
    if (ears === 'up') {
      b.triangle([side * 0.055 - 0.028, 0.16, 0.055], [side * 0.055 + 0.028, 0.16, 0.055], [side * 0.064, 0.245, 0.04], coat); // prettier-ignore
      b.triangle([side * 0.055 + 0.028, 0.16, 0.045], [side * 0.055 - 0.028, 0.16, 0.045], [side * 0.064, 0.245, 0.04], paint(shaded(hex, 0.8))); // prettier-ignore
    } else b.box(side * 0.079, 0.045, 0.05, 0.022, 0.12, 0.062, paint(shaded(hex, 0.72)));
  }
}

export function dogOf(n: number, onLead = false): Figure {
  const coat = COATS[n % COATS.length] ?? { hex: 0xb87a42, pale: 0xf0dcb8, ears: 'down', collar: 0xc8372d }; // prettier-ignore
  const { hex, pale, collar } = coat;
  const [fur, light] = [paint(hex), paint(pale)];
  const thick = coat.isFluffy === true ? 1.25 : 1;
  const long = DOG_BONES.half * 2;
  const leg = (b: PlaceBuilder, isHind: boolean): void => {
    const bottom = -DOG_BONES.high + 0.02;
    tube(b, 0, [[bottom + 0.03, 0.02, 0.022], [-0.12, 0.026 * thick, 0.03], [0.05, isHind ? 0.045 : 0.034, isHind ? 0.075 : 0.04]], fur, 6); // prettier-ignore
    b.box(0, bottom - 0.02, 0.012, 0.045, 0.05, 0.075, light);
  };
  return figureOf('dog', (b) => [
    () => {
      // Along +z from over the hind legs to the chest.
      const rings = [[-0.07, 0.03, 0.05], [0, 0.085, 0.1], [0.2, 0.082, 0.088], [0.42, 0.1, 0.118], [long + 0.06, 0.055, 0.07]] as const; // prettier-ignore
      for (let k = 0; k + 1 < rings.length; k += 1) {
        const [z0, w0, h0] = rings[k] ?? [0, 0, 0];
        const [z1, w1, h1] = rings[k + 1] ?? [0, 0, 0];
        for (let n = 0; n < 8; n += 1) {
          const [p, q] = [(n / 8) * Math.PI * 2, ((n + 1) / 8) * Math.PI * 2];
          const at = (turn: number, z: number, w: number, h: number): [number, number, number] => [
            Math.sin(turn) * w * thick,
            0.02 + Math.cos(turn) * h * thick,
            z,
          ];
          b.quad(at(p, z1, w1, h1), at(q, z1, w1, h1), at(q, z0, w0, h0), at(p, z0, w0, h0), n === 3 || n === 4 ? light : fur); // prettier-ignore
        }
      }
      b.triangle([0.04, 0.06, long + 0.06], [-0.04, 0.06, long + 0.06], [0, -0.04, long + 0.06], light); // prettier-ignore
    },
    () => {
      dogHead(b, coat);
      tube(b, 0, [[-0.015, 0.082, 0.082, 0.005], [0.02, 0.08, 0.08, 0.016]], paint(collar), 8);
      if (onLead) strut(b, [0, 0, -0.06], [0.42, 0.36, -0.28], 0.012, paint(collar));
    },
    () => {
      strut(b, [0, 0, 0], [0, 0.12, -0.14], 0.045 * thick, fur);
      strut(b, [0, 0.12, -0.14], [0, 0.24, -0.15], 0.036 * thick, light);
    },
    () => { leg(b, false); },
    () => { leg(b, false); },
    () => { leg(b, true); },
    () => { leg(b, true); },
  ]); // prettier-ignore
}

export function bikeOf(hex: number, hasBasket: boolean): Figure {
  return figureOf('thing', (b) => [
    () => {
      b.at(0, 0, 0, -Math.PI / 2, () => {
        bicycle(b, 0, 0, 0, hex);
        b.box(0.6, 0.72, 0, 0.05, 0.05, 0.05, paint(0xfff6d8));
        b.box(-0.55, 0.62, 0, 0.03, 0.05, 0.05, paint(0xe0322a));
        if (!hasBasket) return;
        b.box(0.52, 0.72, 0, 0.26, 0.2, 0.3, paint(0xb98a56));
        for (const [n, leaf] of [0x4f8a3c, 0xd9713a, 0x6fa84a].entries()) {
          ball(b, 0.46 + n * 0.06, 0.95, -0.08 + n * 0.08, [0.06, 0.09, 0.06], paint(leaf), 5, 4);
        }
      });
    },
  ]);
}

/** Who lives by the gate of the zoo: giraffes behind a fence, and flamingos in the lake. */

import { paint } from '../park/parts.js';
import type { Body } from '../park/puppets.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';

const HIDE = paint(0xe9c98a);
const PATCH = paint(0xa8652f);
const DARK = paint(0x3f2f26);
const PINK = paint(0xf28ea0);
const PALE_PINK = paint(0xf7b3bd);
const LEGS = paint(0xd9708a);

/** Patches on one side of something round, each `[z, y, size]`, `x` metres off its middle. */
function patches(
  b: PlaceBuilder,
  x: number,
  spots: readonly (readonly [number, number, number])[],
): void {
  for (const s of [1, -1])
    for (const [z, y, m] of spots) ball(b, s * x, y, z, [0.05, m * 0.8, m], PATCH, 5, 3);
}

/** She faces +z, four metres and a half to the top of her horns. Parts: body, neck, tail. */
export const GIRAFFE: Body = {
  joints: [[0, 0, 0], [0, 2.3, 0.72], [0, 2.3, -0.95]],
  build(b, mark): void {
    ball(b, 0, 2.15, 0, [0.48, 0.55, 1.05], HIDE, 9, 6);
    ball(b, 0, 2.38, 0.6, [0.36, 0.42, 0.4], HIDE, 7, 5);
    patches(b, 0.44, [[-0.55, 2.2, 0.17], [-0.15, 2.36, 0.2], [0.28, 2.15, 0.19], [-0.2, 1.95, 0.17], [0.6, 2.42, 0.15]]); // prettier-ignore
    for (const x of [-0.26, 0.26])
      for (const z of [-0.7, 0.62]) {
        strut(b, [x, 1.95, z], [x, 0.95, z + 0.04], 0.24, HIDE, 4);
        strut(b, [x, 0.98, z + 0.04], [x, 0.1, z], 0.15, HIDE, 4);
        b.box(x, 0, z + 0.02, 0.18, 0.12, 0.2, DARK);
      }
    mark();
    strut(b, [0, 2.15, 0.62], [0, 3.1, 1.05], 0.44, HIDE, 4);
    strut(b, [0, 3.02, 1.02], [0, 4.1, 1.4], 0.3, HIDE, 4);
    strut(b, [0, 2.45, 0.52], [0, 4.2, 1.22], 0.09, PATCH, 3);
    patches(b, 0.2, [[0.86, 2.65, 0.14], [1.0, 3.0, 0.13]]); // prettier-ignore
    patches(b, 0.14, [[1.15, 3.35, 0.11], [1.28, 3.68, 0.1], [1.36, 3.95, 0.08]]); // prettier-ignore
    ball(b, 0, 4.18, 1.52, [0.17, 0.17, 0.27], HIDE, 7, 5);
    ball(b, 0, 4.08, 1.84, [0.11, 0.11, 0.18], paint(0xd9b27c), 6, 4);
    for (const s of [1, -1]) {
      strut(b, [s * 0.07, 4.28, 1.42], [s * 0.09, 4.52, 1.38], 0.05, HIDE, 3);
      ball(b, s * 0.09, 4.53, 1.38, [0.045, 0.045, 0.045], DARK, 5, 3);
      ball(b, s * 0.27, 4.24, 1.36, [0.14, 0.05, 0.07], HIDE, 5, 3);
      ball(b, s * 0.155, 4.22, 1.58, [0.03, 0.045, 0.045], DARK, 5, 3);
    }
    mark();
    strut(b, [0, 2.3, -0.95], [0, 1.5, -1.12], 0.05, HIDE, 3);
    ball(b, 0, 1.42, -1.13, [0.06, 0.14, 0.06], DARK, 5, 3);
    mark();
  },
}; // prettier-ignore

/** On one leg, for the other is being saved. Parts: body, neck. */
export const FLAMINGO: Body = {
  joints: [[0, 0, 0], [0, 0.95, 0.2]],
  build(b, mark): void {
    ball(b, 0, 0.92, 0, [0.15, 0.17, 0.27], PINK, 7, 5);
    b.triangle([0.09, 0.95, -0.2], [-0.09, 0.95, -0.2], [0, 0.78, -0.42], LEGS);
    b.triangle([-0.09, 0.95, -0.2], [0.09, 0.95, -0.2], [0, 0.78, -0.42], LEGS);
    strut(b, [0.03, -0.3, 0], [0.03, 0.8, 0], 0.035, LEGS, 3);
    strut(b, [-0.05, 0.8, 0.02], [-0.05, 0.5, 0.18], 0.035, LEGS, 3);
    strut(b, [-0.05, 0.5, 0.18], [-0.04, 0.62, -0.12], 0.03, LEGS, 3);
    mark();
    strut(b, [0, 0.95, 0.2], [0, 1.16, 0.36], 0.08, PALE_PINK, 3);
    strut(b, [0, 1.14, 0.36], [0, 1.36, 0.22], 0.07, PALE_PINK, 3);
    strut(b, [0, 1.34, 0.22], [0, 1.52, 0.3], 0.065, PALE_PINK, 3);
    ball(b, 0, 1.54, 0.35, [0.055, 0.06, 0.08], PALE_PINK, 5, 4);
    strut(b, [0, 1.54, 0.42], [0, 1.44, 0.52], 0.05, DARK, 3);
    mark();
  },
}; // prettier-ignore

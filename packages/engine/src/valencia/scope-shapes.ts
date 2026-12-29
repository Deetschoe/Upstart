/**
 * The big telescope in the middle of the street and what stands round it: cones, the case it
 * came in, a helmet that has never been anywhere, and a small red lantern.
 *
 * Local `+z` is down the street, which is where the telescope looks, and `+x` is east.
 */

import type { PlaceBuilder, Paint, Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';

import { figureOf, tube, type Figure } from './folk-shapes.js';
import { PATCH_UV } from './page.js';
import { paint, picture, shaded } from './shopfront.js';

/** How far up it looks, and where it turns. */
const TILT = (37 * Math.PI) / 180;
const PIVOT_Y = 0.68;
/** Along the tube, from where it turns. */
const EYE_ALONG = 1.18;
const TUBE_R = 0.27;
/** Where the eye goes, from the middle of the foot. */
export const EYE = Object.freeze({
  x: -0.44,
  y: PIVOT_Y + Math.sin(TILT) * EYE_ALONG + 0.03,
  z: Math.cos(TILT) * EYE_ALONG,
});

type Ring = readonly [along: number, radius: number];

/** Rings along the tube, open at both ends. `inside` turns it inside out. */
function barrel(b: PlaceBuilder, rings: readonly Ring[], hex: Paint, inside = false): void {
  const sides = 14;
  const at = ([along, r]: Ring, n: number): Point => {
    const turn = (n / sides) * Math.PI * 2;
    const [side, up] = [Math.sin(turn) * r, Math.cos(turn) * r];
    return [
      side,
      PIVOT_Y + Math.sin(TILT) * along - Math.cos(TILT) * up,
      Math.cos(TILT) * along + Math.sin(TILT) * up,
    ];
  };
  for (let k = 0; k + 1 < rings.length; k += 1) {
    const [low, high] = [rings[k], rings[k + 1]];
    if (low === undefined || high === undefined) continue;
    for (let n = 0; n < sides; n += 1) {
      const [a, c, d, e] = [at(low, n), at(low, n + 1), at(high, n + 1), at(high, n)];
      if (inside) b.quad(c, a, e, d, hex);
      else b.quad(a, c, d, e, hex);
    }
  }
}

function telescope(b: PlaceBuilder): void {
  const [cream, orange, blue] = [paint(0xf3ead6), paint(0xe0702a), paint(0x2c4a7c)];
  const [ply, plyDark, dark] = [paint(0xc9955a), paint(0x9a6b3c), paint(0x24262b)];
  // The foot turns on a round board, and the box it hangs in stands on that.
  b.tin(0, 0.05, 0, 0.45, 0.45, 0.045, plyDark, { sides: 14, top: ply });
  for (let n = 0; n < 3; n += 1) {
    const turn = (n / 3) * Math.PI * 2;
    b.box(Math.sin(turn) * 0.34, 0, Math.cos(turn) * 0.34, 0.09, 0.05, 0.09, dark);
  }
  for (const side of [-1, 1]) {
    b.box(side * 0.325, 0.095, 0, 0.045, 0.5, 0.56, ply);
    b.box(side * 0.325, 0.5, 0, 0.05, 0.1, 0.34, plyDark);
    // The wheel it tips on.
    for (let n = 0; n < 10; n += 1) {
      const [t0, t1] = [(n / 10) * Math.PI * 2, ((n + 1) / 10) * Math.PI * 2];
      const rim = (t: number, x: number): Point => [x, PIVOT_Y + Math.sin(t) * 0.16, Math.cos(t) * 0.16]; // prettier-ignore
      const [out, back] = [side * 0.355, side * 0.28];
      const hub: Point = [out, PIVOT_Y, 0];
      if (side > 0) {
        b.triangle(hub, rim(t1, out), rim(t0, out), orange);
        b.quad(rim(t0, out), rim(t1, out), rim(t1, back), rim(t0, back), dark);
      } else {
        b.triangle(hub, rim(t0, out), rim(t1, out), orange);
        b.quad(rim(t1, out), rim(t0, out), rim(t0, back), rim(t1, back), dark);
      }
    }
  }
  b.box(0, 0.095, 0.26, 0.61, 0.32, 0.035, ply);
  b.panel(0, 0.13, 0.28, 0.24, 0.24, picture(PATCH_UV.planet));

  // The tube, in the colours of a rocket.
  barrel(b, [[-0.76, 0.02], [-0.76, TUBE_R + 0.015], [-0.6, TUBE_R + 0.015], [-0.6, TUBE_R]], dark); // prettier-ignore
  barrel(b, [[-0.6, TUBE_R], [-0.42, TUBE_R]], orange); // prettier-ignore
  barrel(b, [[-0.42, TUBE_R], [-0.36, TUBE_R]], blue); // prettier-ignore
  barrel(b, [[-0.36, TUBE_R], [0.86, TUBE_R]], cream); // prettier-ignore
  barrel(b, [[0.86, TUBE_R], [0.92, TUBE_R]], blue); // prettier-ignore
  barrel(b, [[0.92, TUBE_R], [1.5, TUBE_R]], cream); // prettier-ignore
  barrel(b, [[1.5, TUBE_R], [1.5, TUBE_R + 0.02], [1.66, TUBE_R + 0.02], [1.66, TUBE_R - 0.02]], orange); // prettier-ignore
  barrel(b, [[1.2, TUBE_R - 0.02], [1.66, TUBE_R - 0.02]], paint(0x101114), true); // prettier-ignore
  barrel(b, [[1.2, TUBE_R - 0.02], [1.2, 0.001]], paint(0x08090b), true); // prettier-ignore

  // Out to the side, a third of the way down from the front: what everybody has come for.
  const [y, z] = [EYE.y - 0.03, EYE.z];
  strut(b, [-TUBE_R + 0.02, y, z], [-0.34, y, z], 0.13, dark);
  strut(b, [-0.34, y, z], [-0.4, y + 0.02, z], 0.075, paint(0xc9ccd0));
  strut(b, [-0.4, y + 0.02, z], [EYE.x, EYE.y, z], 0.06, dark);
  for (const off of [-0.07, 0.07]) b.box(-0.31, y - 0.02, z + off, 0.05, 0.05, 0.04, orange);

  // The little one on its back, for finding the way.
  const finder = (along: number): Point => [-0.12, PIVOT_Y + Math.sin(TILT) * along + Math.cos(TILT) * 0.35, Math.cos(TILT) * along - Math.sin(TILT) * 0.35]; // prettier-ignore
  strut(b, finder(0.45), finder(0.85), 0.055, dark);
  strut(b, finder(0.85), finder(0.95), 0.08, orange);
  for (const along of [0.52, 0.8]) {
    const [x, fy, fz] = finder(along);
    strut(b, [x, fy, fz], [x, fy - 0.08, fz + 0.06], 0.03, paint(0xc9ccd0));
  }
}

function cone(b: PlaceBuilder, x: number, z: number): void {
  const [orange, white] = [paint(0xe8622a), paint(0xf6f1e4)];
  b.box(x, 0, z, 0.36, 0.04, 0.36, paint(0x2b2b2e));
  const r = (y: number): number => 0.13 - y * 0.19;
  b.at(x, 0.04, z, 0, () => {
    tube(b, 0, [[0, r(0), r(0)], [0.2, r(0.2), r(0.2)]], orange, 9); // prettier-ignore
    tube(b, 0, [[0.2, r(0.2) + 0.002, r(0.2) + 0.002], [0.33, r(0.33) + 0.002, r(0.33) + 0.002]], white, 9); // prettier-ignore
    tube(b, 0, [[0.33, r(0.33), r(0.33)], [0.54, r(0.54), r(0.54)]], orange, 9); // prettier-ignore
  });
}

/**
 * From the middle of the road at the telescope's foot: a row to each side, so that whoever drives
 * keeps to the kerb all the way past and does not come back in between two of them. No further
 * out than this, or a truck does not get by.
 */
export const CONES: readonly (readonly [x: number, z: number])[] = Object.freeze([
  ...[-15.2, -9.4, -3.6, 2.9, 7.4].flatMap((z) => [[-0.95, z] as const, [0.95, z] as const]),
]);
export const CASE = Object.freeze({ x: 0.5, z: -1.05 });

function luggage(b: PlaceBuilder): void {
  const shell = paint(0x3a4658);
  const steel = paint(0xb9bec4);
  b.box(CASE.x, 0.02, CASE.z, 0.52, 0.42, 0.86, shell);
  for (const y of [0.02, 0.24, 0.42]) b.box(CASE.x, y, CASE.z, 0.545, 0.025, 0.885, steel);
  for (const z of [-0.25, 0.25]) b.box(CASE.x - 0.27, 0.22, CASE.z + z, 0.02, 0.08, 0.07, steel);
  b.at(CASE.x - 0.262, 0.05, CASE.z, -Math.PI / 2, () => {
    b.panel(0, 0.005, 0.006, 0.17, 0.17, picture(PATCH_UV.comet));
  });
  // A thermos and a star chart, folded once too often.
  b.box(CASE.x + 0.03, 0.445, CASE.z - 0.03, 0.3, 0.008, 0.2, paint(0x2b4a78));
  b.box(CASE.x - 0.05, 0.453, CASE.z - 0.03, 0.008, 0.003, 0.19, paint(0xf3ead6));
  b.tin(CASE.x + 0.18, 0.445, CASE.z + 0.02, 0.04, 0.04, 0.2, paint(0x3f7d6a), { sides: 8, top: steel }); // prettier-ignore
}

/** White, with a gold visor. */
function helmet(b: PlaceBuilder): void {
  const y = 0.445;
  b.at(CASE.x - 0.02, y, CASE.z - 0.27, -2.2, () => {
    b.tin(0, 0, 0, 0.12, 0.13, 0.04, paint(0xc9ccd0), { sides: 12 });
    ball(b, 0, 0.16, 0, [0.155, 0.16, 0.16], paint(0xf6f3ea), 12, 8);
    ball(b, 0, 0.165, 0.045, [0.128, 0.105, 0.13], paint(0xd9a233), 10, 6);
    b.box(0, 0.268, 0.09, 0.2, 0.03, 0.08, paint(shaded(0xf6f3ea, 0.9)));
    for (const side of [-1, 1]) b.box(side * 0.155, 0.13, 0, 0.03, 0.08, 0.08, paint(0xe0702a));
  });
}

export const scopeFigure = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      telescope(b);
      luggage(b);
      helmet(b);
    },
  ]);

export const conesFigure = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      for (const [x, z] of CONES) cone(b, x, z);
    },
  ]);

/** Red, so that nobody's eyes have to get used to the dark again. It has a light of its own. */
export const lanternFigure = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      const [frame, glow] = [paint(0x4a1512), paint(0xff3a22)];
      b.tin(0, 0, 0, 0.07, 0.065, 0.03, frame, { sides: 8 });
      b.tin(0, 0.03, 0, 0.05, 0.05, 0.12, glow, { sides: 8 });
      b.tin(0, 0.15, 0, 0.066, 0.03, 0.04, frame, { sides: 8 });
      strut(b, [-0.05, 0.16, 0], [0, 0.26, 0], 0.01, frame);
      strut(b, [0.05, 0.16, 0], [0, 0.26, 0], 0.01, frame);
    },
  ]);

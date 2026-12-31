/**
 * Bicycles as a workshop has them: whole ones, ones without wheels, and wheels without a
 * bicycle. A few bars each, because there are a great many of them.
 */

import { strut } from '../sights/shapes.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';

const RUBBER = 0x26262a;
const STEEL = 0xb9bec2;
const WHEEL_R = 0.33;
const REACH = 0.52;

export interface Bicycle {
  readonly hex: number;
  readonly front?: boolean;
  readonly back?: boolean;
  readonly bars?: boolean;
  readonly saddle?: boolean;
  /** Turned about the bottom bracket, nose up. A quarter turn hangs it by the front wheel. */
  readonly pitchRad?: number;
  /** Corners of a wheel. */
  readonly sides?: number;
}

type Six = readonly [x: number, y: number, z: number, w: number, h: number, d: number];
/** A box in one colour, which is most of what is at the Kitchen. */
export function slab(b: PlaceBuilder, hex: number, ...at: Six): void {
  b.box(...at, { hex });
}

/** A wheel standing in the plane of local y and z. */
export function wheel(
  b: PlaceBuilder,
  at: Point,
  radius: number,
  hex = RUBBER,
  sides = 10,
  squash = 1,
): void {
  const rim = (i: number, r: number): Point => {
    const turn = (i / sides) * Math.PI * 2;
    return [at[0], at[1] + Math.cos(turn) * r * squash, at[2] + Math.sin(turn) * r];
  };
  for (let i = 0; i < sides; i += 1) strut(b, rim(i, radius), rim(i + 1, radius), 0.04, { hex }, 3);
  for (let i = 0; i < 3; i += 1) {
    const one = (i / 3) * (sides / 2);
    strut(b, rim(one, radius), rim(one + sides / 2, radius), 0.008, { hex: STEEL }, 3);
  }
}

/** Its bottom bracket at the point given and its nose along local +z. */
export function bicycle(b: PlaceBuilder, how: Bicycle): void {
  const { hex, front = true, back = true, bars = true, saddle = true, pitchRad = 0 } = how;
  const [sin, cos] = [Math.sin(pitchRad), Math.cos(pitchRad)];
  const p = (x: number, y: number, z: number): Point => [x, y * cos + z * sin, z * cos - y * sin];
  const seat = p(0, 0.46, -0.17);
  const head = p(0, 0.5, 0.33);
  const neck = p(0, 0.34, 0.39);
  const axle = p(0, 0.02, -REACH + 0.09);
  const crank = p(0, 0, 0);
  const hub = p(0, 0.02, 0.54);
  for (const [from, to, thick, sides] of [
    [crank, seat, 0.035, 4],
    [seat, head, 0.035, 4],
    [crank, neck, 0.042, 4],
    [head, neck, 0.05, 4],
    [crank, axle, 0.022, 3],
    [seat, axle, 0.02, 3],
    [neck, hub, 0.03, 3],
  ] as const) {
    strut(b, from, to, thick, { hex }, sides);
  }
  strut(b, p(0.04, 0.16, 0.03), p(0.06, -0.16, -0.03), 0.022, { hex: STEEL }, 3);
  if (back) wheel(b, axle, WHEEL_R, RUBBER, how.sides);
  if (front) wheel(b, hub, WHEEL_R, RUBBER, how.sides);
  if (saddle) {
    strut(b, seat, p(0, 0.6, -0.22), 0.022, { hex: STEEL }, 3);
    strut(b, p(0, 0.62, -0.34), p(0, 0.62, -0.1), 0.08, { hex: 0x2c2422 });
  }
  if (bars) {
    strut(b, head, p(0, 0.66, 0.34), 0.024, { hex: STEEL }, 3);
    strut(b, p(-0.25, 0.68, 0.32), p(0.25, 0.68, 0.32), 0.026, { hex: 0x34343a });
  }
}

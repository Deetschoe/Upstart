/** What kitchens and walls are furnished with. Small, plain, and meant to be combined. */

import type { ArtName } from '../cafe-art.js';
import type { Paint, PlaceBuilder, Point } from '../place-builder.js';
import type { RoomKit } from '../room-kit.js';
import { tone } from './dish.js';

const DARK: Paint = { hex: 0x2c2a2b };
export const STEEL_PAINT: Paint = { hex: 0xb4bcc0 };
const WARM_GLOW: Paint = { hex: 0xffd9a0, glow: 1.25 };

export function bell(b: PlaceBuilder, x: number, y: number, z: number): void {
  b.tin(x, y, z, 0.05, 0.05, 0.012, DARK, { sides: 8 });
  b.tin(x, y + 0.012, z, 0.045, 0.012, 0.035, { hex: 0xe4c15a }, { sides: 9 });
}

/** A framed picture from the restaurant's own page, on the wall being worked on. */
export function framed(
  kit: RoomKit,
  x: number,
  y: number,
  art: ArtName,
  w: number,
  h: number,
  hex = 0x2c2a2b,
): void {
  // prettier-ignore
  kit.b.box(x, y, 0.015, w + 0.08, h + 0.08, 0.03, { hex });
  kit.b.panel(x, y + 0.04, 0.034, w, h, { art });
}

export interface CounterLook {
  readonly d?: number;
  readonly h?: number;
  readonly front: Paint;
  readonly top: number;
  /** Which way a customer comes from. Towards the door if left out. */
  readonly facing?: number;
  /** Where along it the till is, seen by a customer: less is to the left. `null` for none. */
  readonly till?: number | null;
}

/** Something to order at. `more` puts things on it: x along it, z towards the customer. */
export function counterAt(
  kit: RoomKit,
  x: number,
  z: number,
  w: number,
  how: CounterLook,
  more?: (h: number) => void,
): void {
  // prettier-ignore
  const { d = 0.66, h = 1.05, front, top, facing = Math.PI, till = 0 } = how;
  kit.b.at(x, 0, z, facing, () => {
    kit.counter(w, d, h, front, top);
    if (till !== null) kit.till(till, h + 0.01, -0.02, 0);
    more?.(h + 0.01);
  });
  const isAcross = Math.abs(Math.cos(facing)) > 0.5;
  const [halfX, halfZ] = isAcross ? [w / 2, d / 2] : [d / 2, w / 2];
  kit.solid(x - halfX, z - halfZ, x + halfX, z + halfZ, h);
}

/** Where the plates come through: a lit hole in the back wall with a shelf and two lamps. */
export function hatch(kit: RoomKit, x: number, w: number, frame: number, y = 1): void {
  const { b } = kit;
  kit.onWall('back', () => {
    b.box(-x, y - 0.06, 0.02, w + 0.2, 0.96, 0.04, { hex: frame });
    b.panel(-x, y, 0.045, w, 0.84, { region: 'tile', hex: 0xfff1d6, glow: 0.95 });
    b.box(-x, y - 0.05, 0.16, w + 0.12, 0.05, 0.34, STEEL_PAINT);
    for (const side of [-0.28, 0.28]) {
      const at = -x + side * w;
      b.box(at, y + 0.62, 0.17, 0.02, 0.3, 0.02, DARK);
      b.tin(at, y + 0.5, 0.17, 0.09, 0.03, 0.12, { hex: 0xb5622c }, { sides: 9, top: null, under: WARM_GLOW }); // prettier-ignore
      b.tin(at, y, 0.17, 0.11, 0.13, 0.015, { hex: 0xf6f1e6 }, { sides: 10 });
      b.tin(at, y + 0.015, 0.17, 0.08, 0.02, 0.05, { hex: tone(frame, 1.3) }, { sides: 7 });
    }
    // What is still to be cooked, on its rail.
    for (let i = 0; i < 4; i += 1) b.panel(-x + (i / 3 - 0.5) * w * 0.8, y + 0.72, 0.06, 0.07, 0.13, { hex: 0xfdfaf0, glow: 0.9 }); // prettier-ignore
    bell(b, -x, y, 0.24);
  });
}

/** With or without something in it. */
export function pot(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  hex: number,
  inside?: number,
): void {
  // prettier-ignore
  b.tin(x, y, z, r * 0.94, r, h, { hex }, { sides: 12, top: { hex: inside ?? tone(hex, 0.55) } });
  for (const side of [-1, 1]) b.box(x + side * r * 1.08, y + h * 0.68, z, r * 0.2, 0.018, r * 0.5, DARK); // prettier-ignore
}

/** A stove with a flame under everything, and something solid enough to walk round. */
export function range(
  kit: RoomKit,
  x: number,
  z: number,
  w: number,
  facing = Math.PI,
  more?: (h: number) => void,
): void {
  // prettier-ignore
  const { b } = kit;
  const h = 0.9;
  b.at(x, 0, z, facing, () => {
    b.box(0, 0, 0, w, h - 0.06, 0.74, { hex: 0x565d61 });
    b.box(0, h - 0.06, 0, w + 0.02, 0.06, 0.78, STEEL_PAINT);
    b.box(0, 0.16, 0.375, w * 0.86, 0.48, 0.02, { hex: 0x2e3336 });
    b.box(0, 0.57, 0.4, w * 0.7, 0.025, 0.03, STEEL_PAINT);
    const count = Math.round(w / 0.24);
    for (let i = 0; i < count; i += 1) b.box((i + 0.5 - count / 2) * 0.2, 0.74, 0.38, 0.045, 0.045, 0.03, DARK); // prettier-ignore
    more?.(h);
  });
  const isAcross = Math.abs(Math.cos(facing)) > 0.5;
  const [halfX, halfZ] = isAcross ? [w / 2, 0.38] : [0.38, w / 2];
  kit.solid(x - halfX, z - halfZ, x + halfX, z + halfZ, h);
}

/** Along the wall being worked on, over a stove. */
export function hood(b: PlaceBuilder, x: number, w: number, y = 2.05, d = 0.85): void {
  b.box(x, y, d / 2, w, 0.34, d, STEEL_PAINT);
  b.box(x, y + 0.34, d * 0.3, w * 0.5, 1.2, d * 0.5, STEEL_PAINT);
  b.panel(x, y + 0.02, d + 0.005, w * 0.96, 0.05, DARK);
}

/** A row of jars, bottles or tins along x, their colours in turn. */
export function jars(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  n: number,
  hexes: readonly number[],
  how: {
    readonly r?: number;
    readonly h?: number;
    readonly neck?: number;
    readonly lid?: number;
  } = {},
): void {
  // prettier-ignore
  const { r = 0.055, h = 0.17, neck, lid = 0xe4d6b4 } = how;
  for (let i = 0; i < n; i += 1) {
    const at = x + ((i + 0.5) / n - 0.5) * w;
    const hex = hexes[i % hexes.length] ?? 0xffffff;
    b.tin(at, y, z, r, r, h, { hex }, { sides: 7, top: { hex: neck === undefined ? lid : hex } });
    if (neck !== undefined) b.tin(at, y + h, z, r * 0.8, r * 0.3, neck, { hex }, { sides: 6, top: { hex: lid } }); // prettier-ignore
  }
}

/** A board on the wall being worked on, for {@link jars} and the like. Its top is at `y`. */
export function shelf(
  b: PlaceBuilder,
  x: number,
  y: number,
  w: number,
  hex: number,
  d = 0.26,
): void {
  // prettier-ignore
  b.box(x, y - 0.035, d / 2, w, 0.035, d, { region: 'wood', hex });
  for (const side of [-0.42, 0.42]) b.box(x + side * w, y - 0.16, 0.05, 0.03, 0.13, 0.1, DARK);
}

/** Flowers on a string, or flags, or chillies: `n` of them hanging in a curve. */
export function garland(
  b: PlaceBuilder,
  from: Point,
  to: Point,
  sag: number,
  n: number,
  hexes: readonly number[],
  how: { readonly r?: number; readonly flag?: true } = {},
): void {
  // prettier-ignore
  const { r = 0.045, flag } = how;
  for (let i = 0; i < n; i += 1) {
    const t = (i + 0.5) / n;
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag;
    const z = from[2] + (to[2] - from[2]) * t;
    const paint = { hex: hexes[i % hexes.length] ?? 0xffffff };
    if (flag === undefined) {
      b.tin(x, y - r, z, r * 0.55, r, r, paint, { sides: 6, top: null });
      b.tin(x, y, z, r, r * 0.5, r * 0.8, paint, { sides: 6, top: paint });
      continue;
    }
    const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]) - Math.PI / 2;
    b.at(x, y, z, yaw, () => {
      for (const side of [0, Math.PI]) b.at(0, 0, 0, side, () => { b.panel(0, -r * 2.4, 0.004, r * 2, r * 2.4, paint); }); // prettier-ignore
    });
  }
}

/** A lamp that is a ball of light, on a cord from the ceiling. */
export function globe(
  kit: RoomKit,
  x: number,
  y: number,
  z: number,
  r: number,
  hex: number,
  cap = 0x2c2a2b,
): void {
  // prettier-ignore
  const { b } = kit;
  const light: Paint = { hex, glow: 1.2 };
  kit.hung.push({ x, y, z });
  b.box(x, y + r, z, 0.018, kit.plan.size.height - y - r, 0.018, { hex: cap });
  b.tin(x, y + r * 0.8, z, r * 0.4, r * 0.3, r * 0.3, { hex: cap }, { sides: 8 });
  b.tin(x, y - r, z, r * 0.45, r * 0.92, r * 0.5, light, { sides: 10, top: null, under: light });
  b.tin(x, y - r * 0.5, z, r * 0.92, r * 0.92, r, light, { sides: 10, top: null });
  b.tin(x, y + r * 0.5, z, r * 0.92, r * 0.45, r * 0.45, light, { sides: 10 });
}

/** A tube on the ceiling, for places that never thought about light. */
export function tube(
  kit: RoomKit,
  x: number,
  z: number,
  long: number,
  along: 'x' | 'z' = 'z',
): void {
  // prettier-ignore
  const { b } = kit;
  const y = kit.plan.size.height - 0.09;
  const [w, d] = along === 'x' ? [long, 0.2] : [0.2, long];
  b.box(x, y + 0.03, z, w, 0.06, d, { hex: 0xe8ebec });
  b.box(x, y, z, w * 0.94, 0.03, d * 0.94, { hex: 0xf4fbff, glow: 1.3 });
}

/** Sauces and napkins, without which nobody feels at home at a table. */
export function condiments(
  b: PlaceBuilder,
  x: number,
  z: number,
  hexes: readonly number[],
  y = 0.757,
): void {
  // prettier-ignore
  jars(b, x, y, z, hexes.length * 0.07, hexes.length, hexes, { r: 0.022, h: 0.1, neck: 0.035 });
}

/** Whether somebody stands before a thing, for a show that can be played with. */
export const isNear = (
  at: { readonly x: number; readonly z: number },
  x: number,
  z: number,
  m = 1.3,
): boolean =>
  // prettier-ignore
  Math.hypot(at.x - x, at.z - z) < m;

/** An arch on the wall being worked on, its foot at `y`: a niche, a window, a painted door. */
export function arch(
  b: PlaceBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  paint: Paint,
  out = 0.02,
): void {
  // prettier-ignore
  const r = w / 2;
  const top = y + h - r;
  b.panel(x, y, out, w, h - r, paint);
  const at = (i: number): Point => [x + Math.cos((i / 9) * Math.PI) * r, top + Math.sin((i / 9) * Math.PI) * r, out]; // prettier-ignore
  for (let i = 0; i < 9; i += 1) b.triangle([x, top, out], at(i), at(i + 1), paint);
}

/** A block with a hot iron plate on it, facing the door. Gives the height of the iron. */
export function griddle(
  kit: RoomKit,
  x: number,
  z: number,
  w: number,
  front: Paint,
  d = 0.78,
): number {
  // prettier-ignore
  const { b } = kit;
  b.box(x, 0, z, w, 0.9, d, front);
  b.box(x, 0.9, z, w + 0.04, 0.04, d + 0.04, STEEL_PAINT);
  b.box(x, 0.94, z, w - 0.1, 0.03, d - 0.1, { hex: 0x33373a });
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1);
  return 0.97;
}

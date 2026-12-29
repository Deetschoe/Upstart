/**
 * Bread, pizza and dumplings, in the round: the same shapes on the shelf, on the plate, in the
 * hand and on the table. Everything stands on `y` and is a handful of flat faces, so that a whole
 * rack of it is less than one person.
 */

import { ball, lathe, strut } from '../../sights/shapes.js';
import type { Paint, PlaceBuilder, Point } from '../place-builder.js';

/** The same colour with more or less light on it. */
export function toned(hex: number, by: number): number {
  const part = (shift: number): number =>
    Math.max(0, Math.min(255, Math.round(((hex >> shift) & 255) * by))) << shift;
  return part(16) | part(8) | part(0);
}

const CRUSTS = [0xb8692f, 0xa85a28, 0xc47a3a, 0x9c5426] as const;
export const crustOf = (n: number): number => CRUSTS[Math.abs(n) % CRUSTS.length] ?? 0xb8692f;
const FLOUR = 0xf3e2c0;

/** A round of sourdough, floury and cut open across the top. */
export function boule(b: PlaceBuilder, x: number, y: number, z: number, r: number, n = 0): void {
  const crust = crustOf(n);
  const high = r * 0.68;
  lathe(
    b, x, y, z,
    [[r * 0.72, 0], [r, high * 0.42], [r * 0.86, high * 1.05], [r * 0.5, high * 1.42], [0, high * 1.56]],
    (ring, side) => ({ hex: toned(ring === 3 ? 0xd99a58 : crust, 0.9 + ((side * 5 + ring * 3 + n) % 4) * 0.07) }),
    9,
  ); // prettier-ignore
  const turn = n * 1.3;
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  const up = y + high * 1.5;
  for (const across of [-0.26, 0.22]) {
    const [ox, oz] = [c * across * r, -s * across * r];
    const from: Point = [x + ox - s * r * 0.55, up - high * 0.26, z + oz - c * r * 0.55];
    const to: Point = [x + ox + s * r * 0.55, up - high * 0.26, z + oz + c * r * 0.55];
    const mid: Point = [x + ox, up + high * 0.05, z + oz];
    strut(b, from, mid, r * 0.13, { hex: FLOUR });
    strut(b, mid, to, r * 0.13, { hex: FLOUR });
  }
}

/** A long loaf lying along local x, with the cuts of its baker. */
export function batard(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  long: number,
  n = 0,
): void {
  const crust = crustOf(n + 1);
  const r = long * 0.2;
  ball(b, x, y + r * 0.72, z, [long / 2, r * 0.8, r], { hex: crust }, 8, 5);
  for (let k = 0; k < 3; k += 1) {
    const at = x + (k - 1) * long * 0.24;
    const up = y + r * 1.5 - Math.abs(k - 1) * r * 0.16;
    strut(b, [at - long * 0.07, up, z - r * 0.4], [at + long * 0.07, up, z + r * 0.4], r * 0.17, { hex: FLOUR }); // prettier-ignore
  }
}

export function baguette(b: PlaceBuilder, from: Point, to: Point, n = 0): void {
  strut(b, from, to, 0.062, { hex: crustOf(n) });
  for (let k = 1; k < 6; k += 1) {
    const t = k / 6;
    const at = (axis: 0 | 1 | 2): number => from[axis] + (to[axis] - from[axis]) * t;
    b.box(at(0), at(1) + 0.026, at(2) + 0.005, 0.04, 0.012, 0.045, { hex: FLOUR });
  }
}

/** A roll that disappeared under its cheese, which ran down it and browned. */
export function cheeseRoll(b: PlaceBuilder, x: number, y: number, z: number, n = 0): void {
  lathe(b, x, y, z, [[0.045, 0], [0.058, 0.02], [0.054, 0.034]], { hex: crustOf(n) }, 8); // prettier-ignore
  lathe(
    b, x, y + 0.026, z,
    [[0.063, 0], [0.056, 0.018], [0.03, 0.034], [0, 0.038]],
    (ring, side) => ({ hex: (side * 3 + ring + n) % 5 === 0 ? 0xb8641f : (side + ring) % 2 === 0 ? 0xf0b440 : 0xe39c2e }),
    8,
  ); // prettier-ignore
}

/** Three corners, craggy, with sugar and something purple in it. */
export function scone(b: PlaceBuilder, x: number, y: number, z: number, turn: number): void {
  b.at(x, y, z, turn, () => {
    const [a, c, d]: readonly [Point, Point, Point] = [[0, 0, 0.075], [0.062, 0, -0.045], [-0.062, 0, -0.045]]; // prettier-ignore
    const lift = ([px, , pz]: Point): Point => [px * 0.86, 0.042, pz * 0.86];
    const [top, side] = [{ hex: 0xe6b56e }, { hex: 0xc88a45 }];
    const peak: Point = [0, 0.052, -0.005];
    for (const [p, q] of [[c, a], [a, d], [d, c]] as const) {
      b.quad(q, p, lift(p), lift(q), side);
      b.triangle(lift(q), lift(p), peak, top);
      b.triangle(lift(p), lift(q), peak, top);
    } // prettier-ignore
    for (const [px, pz] of [[0.01, 0.03], [0.022, -0.02], [-0.02, -0.016]] as const) {
      b.box(px, 0.044, pz, 0.014, 0.008, 0.014, { hex: 0x5a3466 });
    } // prettier-ignore
  });
}

const PIZZA_R = 0.3;
const CHEESE = [0xf3dc9a, 0xf0d288, 0xf7e6b0] as const;

/** One slice, its point towards local +z and its middle at nought. No red on it: it has greens. */
function wedge(b: PlaceBuilder, half: number, n: number): void {
  const [s, c] = [Math.sin(half), Math.cos(half)];
  const inner = PIZZA_R * 0.88;
  const tip: Point = [0, 0.014, 0];
  const at = (r: number, side: number, y: number): Point => [side * s * r, y, -c * r];
  const middle: Point = [0, 0.016, -inner * 0.6];
  const rim: Point = [0, 0.016, -inner * 1.02];
  const cheese = (k: number): Paint => ({ hex: CHEESE[(n + k) % 3] ?? 0xf3dc9a });
  b.triangle(at(inner, -1, 0.014), middle, rim, cheese(0));
  b.triangle(middle, at(inner, 1, 0.014), rim, cheese(1));
  b.triangle(tip, middle, at(inner, -1, 0.014), cheese(2));
  b.triangle(tip, at(inner, 1, 0.014), middle, cheese(0));
  // The crust: a fat edge, blistered here and there.
  const outer: Point = [0, 0.03, -PIZZA_R * 1.03];
  for (const [from, to, dark] of [[-1, 0, n % 3 === 0], [0, 1, n % 3 === 1]] as const) {
    const [low, high] = [
      from < 0 ? at(PIZZA_R, -1, 0.03) : outer,
      to > 0 ? at(PIZZA_R, 1, 0.03) : outer,
    ];
    const [near, far] = [from < 0 ? at(inner, -1, 0.014) : rim, to > 0 ? at(inner, 1, 0.014) : rim];
    const crust = { hex: dark ? 0x9c5a2a : 0xd6944c };
    b.quad(near, far, high, low, crust);
    b.quad(high, low, [low[0] * 1.04, 0, low[2] * 1.04], [high[0] * 1.04, 0, high[2] * 1.04], { hex: 0xb87432 });
  } // prettier-ignore
  // Its two cut sides.
  b.quad(at(PIZZA_R, 1, 0), tip, tip, at(PIZZA_R, 1, 0.028), { hex: 0xe8c890 });
  b.quad(tip, at(PIZZA_R, -1, 0), at(PIZZA_R, -1, 0.028), tip, { hex: 0xd9b478 });
  for (let k = 0; k < 7; k += 1) {
    const r = inner * (0.34 + ((k * 0.37 + n * 0.21) % 0.56));
    const aside = (((k * 0.61 + n * 0.17) % 1) - 0.5) * 1.2 * s * r;
    const greens = [0x3f7d3a, 0x5f9a45, 0x2f6632, 0xe9c04a] as const;
    b.at(aside, 0.016, -r, k * 1.1 + n, () => {
      const hex = greens[(k + n) % 4] ?? 0x3f7d3a;
      b.box(0, 0, 0, k % 3 === 0 ? 0.038 : 0.026, 0.009, 0.016, { hex });
    });
  }
}

/** A whole one, cut in eight, with `gone` slices sold. */
export function pizza(b: PlaceBuilder, x: number, y: number, z: number, gone = 0): void {
  for (let n = gone; n < 8; n += 1) {
    b.at(x, y, z, (n / 8) * Math.PI * 2, () => {
      wedge(b, Math.PI / 8 - 0.018, n);
    });
  }
}

/** The one in the hand: a slice on a square of paper, held by the crust. */
export function sliceInPaper(b: PlaceBuilder): void {
  const paper = { hex: 0xf6efdd };
  for (const flip of [1, -1]) {
    b.quad([-0.15 * flip, -0.005, 0.05], [0.15 * flip, -0.005, 0.05], [0.15 * flip, -0.005, -0.2], [-0.15 * flip, -0.005, -0.2], paper); // prettier-ignore
  }
  b.at(0, 0, 0.15, 0, () => {
    wedge(b, Math.PI / 8, 2);
  });
}

/** Dough gathered to a twist: a skirt, a belly, and pleats up to the knot. */
export function dumpling(b: PlaceBuilder, x: number, y: number, z: number, r = 0.033, n = 0): void {
  const light = [0xfbf3e2, 0xeadcc0] as const;
  lathe(
    b, x, y, z,
    [[r * 0.8, 0], [r, r * 0.42], [r * 0.72, r * 0.95], [r * 0.2, r * 1.28], [r * 0.24, r * 1.48], [0, r * 1.5]],
    (ring, side) => ({ hex: ring === 0 ? 0xf1e4cb : ring > 2 ? 0xe6d5b4 : (light[(side + n) % 2] ?? 0xfbf3e2) }),
    10,
  ); // prettier-ignore
}

const BAMBOO = 0xd9ad68;
export const STEAMER_M = 0.075;

/** One basket of the stack, 0.14 m to its rim, with six in it if it is open. */
export function steamer(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  how: { readonly full?: number; readonly r?: number } = {},
): void {
  const r = how.r ?? 0.145;
  const h = STEAMER_M;
  const wall = (ring: number, side: number): Paint => ({
    hex: ring === 1 ? 0xb98544 : toned(BAMBOO, 0.92 + (side % 3) * 0.05),
  });
  lathe(b, x, y, z, [[r, 0], [r, h * 0.62], [r * 1.03, h * 0.64], [r * 1.03, h]], wall, 14); // prettier-ignore
  if (how.full === undefined) return;
  lathe(b, x, y, z, [[r * 1.03, h], [r * 0.93, h], [r * 0.93, h * 0.4], [0, h * 0.4]], (ring) => ({ hex: ring === 2 ? 0xf0e3c4 : toned(BAMBOO, ring === 0 ? 1.08 : 0.8) }), 14); // prettier-ignore
  for (let k = 0; k < how.full; k += 1) {
    const turn = (k / 6) * Math.PI * 2 + 0.3;
    dumpling(b, x + Math.sin(turn) * r * 0.58, y + h * 0.4, z + Math.cos(turn) * r * 0.58, r * 0.235, k); // prettier-ignore
  }
}

/** A woven lid with a loop to lift it by. */
export function steamerLid(b: PlaceBuilder, x: number, y: number, z: number, r = 0.145): void {
  lathe(
    b, x, y, z,
    [[r * 1.04, 0], [r * 1.04, 0.024], [r * 0.7, 0.05], [0, 0.062]],
    (ring, side) => ({ hex: ring === 0 ? 0xb98544 : toned(BAMBOO, (side + ring) % 2 === 0 ? 1.06 : 0.86) }),
    14,
  ); // prettier-ignore
  strut(b, [x - 0.026, y + 0.055, z], [x, y + 0.088, z], 0.013, { hex: 0xa8763a });
  strut(b, [x, y + 0.088, z], [x + 0.026, y + 0.055, z], 0.013, { hex: 0xa8763a });
}

/** Red oil with the flakes at the bottom of it, in a small white dish. */
export function chilliDish(b: PlaceBuilder, x: number, y: number, z: number, r = 0.045): void {
  lathe(b, x, y, z, [[r * 0.6, 0], [r, 0.022], [r * 0.86, 0.024]], { hex: 0xf6f3ea }, 10); // prettier-ignore
  lathe(b, x, y, z, [[r * 0.88, 0.02], [r * 0.4, 0.0205], [0, 0.021]], (ring, side) => ({ hex: ring === 1 ? 0x8f1f10 : side % 3 === 0 ? 0xe2632a : 0xc93a18 }), 10); // prettier-ignore
}

/** The big jar of the same, with its spoon standing in it. */
export function chilliJar(b: PlaceBuilder, x: number, y: number, z: number): void {
  lathe(
    b, x, y, z,
    [[0.045, 0], [0.05, 0.02], [0.05, 0.05], [0.05, 0.095], [0.04, 0.112], [0.043, 0.126], [0, 0.124]],
    (ring) => ({ hex: ring < 2 ? 0x7f1a0e : ring === 2 ? 0xd2441a : ring === 3 ? 0xe9dccb : 0xb52d1c }),
    10,
  ); // prettier-ignore
  strut(b, [x, y + 0.11, z], [x + 0.05, y + 0.2, z + 0.01], 0.012, { hex: 0xc9ccd0 });
}

/** A flat of flour with a few finger marks in it. */
export function flour(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
): void {
  for (const [px, pz, r] of [[0, 0, 0.42], [0.24, 0.12, 0.24], [-0.27, -0.08, 0.22]] as const) {
    b.at(x + px * w, y, z + pz * d, px * 4, () => {
      lathe(b, 0, 0, 0, [[r * d, 0.002], [0, 0.004]], { hex: 0xfaf4e6 }, 9);
    });
  } // prettier-ignore
}

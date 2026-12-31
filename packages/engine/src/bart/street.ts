/**
 * The way down as the street sees it: walls round the hole, a post with four letters, and what
 * each neighbourhood put on top. Cheap, because it is drawn from as far as one can see it.
 */

import { PlaceBuilder, type Built, type Paint } from '../places/place-builder.js';
import { Steel, type Point, type SteelWork } from '../bridge/steel.js';
import { paletteOf, partUv, type Palette } from './look.js';
import { HOLE_M, PARAPET_M, shaftX, shaftZ, STAIR, type Plan, type Shaft } from './plan.js';
import {
  BENCH_M, BENCHES, COURT_U, DOMES, EDGE_U, hasBenches, hasTower, HOUSE, HOUSE_PYLON, houseAt,
  PARAPET_WIDE_M, PYLON, PYLON_HIGH_M, ROOF_POSTS, TOWER, type Spot,
} from './street-plan.js'; // prettier-ignore
import { abs, atan2, cosOf, hypot, min, PI, roundOf, sinOf } from './numbers.js'; // prettier-ignore

const BLUE = 0x1f5fa8;
const DARK = 0x2a2d31;
const STEEL = 0xb9bec2;

/** B, A, R and T, as strokes on a field four wide and six high. */
const STROKES: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0, 0, 0, 6], [0, 6, 3, 6], [0, 3.1, 3, 3.1], [0, 0, 3.2, 0], [3, 6, 3.4, 4.6], [3.4, 4.6, 3, 3.1], [3, 3.1, 3.8, 1.6], [3.8, 1.6, 3.2, 0]],
  [[0, 0, 1.9, 6], [1.9, 6, 3.8, 0], [0.8, 2, 3, 2]],
  [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 3.6, 4.6], [3.6, 4.6, 3, 3], [0, 3, 3, 3], [1.6, 3, 3.8, 0]],
  [[0, 6, 3.8, 6], [1.9, 0, 1.9, 6]],
]; // prettier-ignore

/** Paper cut into flags, in enamel. */
const CUT_PAPER = [0xe0457b, 0xd8392f, 0x2f73c4, 0xf2c230, 0x232428, 0xe8752a, 0x3aa38f];

/** Somewhere to put boxes in metres down the way and across it, over the pavement. */
export class Way {
  constructor(
    readonly steel: Steel,
    readonly at: Pick<Shaft, 'x' | 'z' | 'sin' | 'cos' | 'top'>,
  ) {}
  /** `s` down the way, `u` to its right, `h` over the pavement. */
  p(s: number, u: number, h: number): Point {
    return [shaftX(this.at, s, u), this.at.top + h, shaftZ(this.at, s, u)];
  }
  box(
    s0: number,
    s1: number,
    u0: number,
    u1: number,
    h0: number,
    h1: number,
    hex: number,
    top = hex,
    glow = 0,
  ): void {
    // prettier-ignore
    const [a, b, c, d] = [[s0, u0], [s0, u1], [s1, u1], [s1, u0]].map(([s = 0, u = 0]) => (h: number) => this.p(s, u, h)); // prettier-ignore
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    const { steel } = this;
    // Seen from over it `s` runs down the page and `u` to the left, so a lid goes across first.
    for (const [p, q] of [[a, d], [d, c], [c, b], [b, a]] as const) steel.quad(q(h0), p(h0), p(h1), q(h1), hex, glow); // prettier-ignore
    steel.quad(a(h1), b(h1), c(h1), d(h1), top, glow);
    if (h0 > 1.2) steel.quad(d(h0), c(h0), b(h0), a(h0), hex, glow);
  }
}

const shade = (hex: number, by: number): number =>
  [16, 8, 0].reduce((sum, k) => sum | (min(255, roundOf(((hex >> k) & 255) * by)) << k), 0);

function letters(way: Way, s: number, u: number, foot: number, high: number, face: -1 | 1): void {
  const k = high / 6;
  STROKES.forEach((strokes, n) => {
    const from = foot - n * high * 1.32;
    for (const [x0, y0, x1, y1] of strokes) {
      const [long, wide] = [hypot(x1 - x0, y1 - y0), 0.52];
      const [nx, ny] = [(-(y1 - y0) / long) * wide, ((x1 - x0) / long) * wide];
      const [ex, ey] = [((x1 - x0) / long) * wide * 0.6, ((y1 - y0) / long) * wide * 0.6];
      // Whoever comes down the way has `u` to the right, and whoever looks back up to the left.
      const at = (x: number, y: number): Point => way.p(s, u + face * (x - 1.9) * k, from + y * k);
      way.steel.quad(at(x0 - ex - nx, y0 - ey - ny), at(x1 + ex - nx, y1 + ey - ny), at(x1 + ex + nx, y1 + ey + ny), at(x0 - ex + nx, y0 - ey + ny), 0xffffff, 0.9); // prettier-ignore
    }
  });
}

function pylon(way: Way, [s, u]: Spot = PYLON): void {
  way.box(s - 0.13, s + 0.13, u - 0.45, u + 0.45, 0.35, PYLON_HIGH_M, BLUE, DARK);
  way.box(s - 0.16, s + 0.16, u - 0.48, u + 0.48, -0.3, 0.35, DARK);
  way.box(s - 0.15, s + 0.15, u - 0.47, u + 0.47, PYLON_HIGH_M, PYLON_HIGH_M + 0.08, STEEL);
  letters(way, s - 0.14, u, 3.48, 0.6, 1);
  letters(way, s + 0.14, u, 3.48, 0.6, -1);
}

/** Round the hole, low enough to lean on. */
function parapet(way: Way, hex: number): void {
  const [inner, outer] = [STAIR.half, EDGE_U];
  const cap = shade(hex, 1.12);
  const [from, back] = [-0.3, HOLE_M + 0.34];
  for (const side of [-1, 1] as const) {
    const [u0, u1] = side > 0 ? [inner, outer] : [-outer, -inner];
    // Its inside is drawn with the shaft, so this only has to be seen from the pavement.
    way.box(from, back, u0 + (side > 0 ? 0.03 : 0), u1 - (side > 0 ? 0 : 0.03), -0.7, PARAPET_M - 0.08, hex); // prettier-ignore
    way.box(from - 0.04, back + 0.04, u0 - 0.03, u1 + 0.03, PARAPET_M - 0.08, PARAPET_M, cap);
    // Furrows, a shadow each.
    for (let s = from + 0.3; s < back; s += 0.55) {
      const u = side * (outer + 0.004);
      const [a, b] = side > 0 ? [s + 0.07, s] : [s, s + 0.07];
      way.steel.quad(way.p(b, u, -0.1), way.p(a, u, -0.1), way.p(a, u, PARAPET_M - 0.1), way.p(b, u, PARAPET_M - 0.1), shade(hex, 0.84)); // prettier-ignore
    }
  }
  way.box(HOLE_M + 0.12, back, -inner, inner, -0.7, PARAPET_M - 0.08, hex);
  way.box(HOLE_M + 0.02, back + 0.04, -inner, inner, PARAPET_M - 0.08, PARAPET_M, cap);
  // Where the pavement ends.
  way.box(-0.75, 0, -outer, outer, -0.4, 0.008, 0x77736d, 0x8b867e);
  way.box(-0.16, -0.02, -inner, inner, -0.1, 0.022, 0xe6b92e);
  for (const [s, u] of DOMES) {
    way.steel.bar(way.p(s, u, -0.2), way.p(s, u, 1.32), 0.2, BLUE, 8);
    for (const [r0, h0, r1, h1] of [[0.13, 1.32, 0.13, 1.4], [0.13, 1.4, 0.075, 1.5], [0.075, 1.5, 0, 1.54]] as const) {
      for (let n = 0; n < 8; n += 1) {
        const at = (k: number, r: number, h: number): Point => way.p(s + cosOf((k / 8) * PI * 2) * r, u + sinOf((k / 8) * PI * 2) * r, h);
        way.steel.quad(at(n + 1, r0, h0), at(n, r0, h0), at(n, r1, h1), at(n + 1, r1, h1), shade(BLUE, 1.25));
      }
    } // prettier-ignore
  }
}

/** Posts on the parapet and a sheet of cut enamel between each two of them. */
function railing(way: Way, isCut: boolean): void {
  const [foot, head] = [PARAPET_M, PARAPET_M + 0.52];
  const u = STAIR.half + PARAPET_WIDE_M / 2;
  const run = (from: Point, to: Point, n: number, seed: number): void => {
    const mix = (k: number, h: number): Point => [from[0] + (to[0] - from[0]) * k, from[1] + h, from[2] + (to[2] - from[2]) * k]; // prettier-ignore
    way.steel.bar(mix(0, head - foot), mix(1, head - foot), 0.07, DARK, 4);
    for (let i = 0; i <= n; i += 1) way.steel.bar(mix(i / n, 0), mix(i / n, head - foot), 0.06, DARK, 4); // prettier-ignore
    if (!isCut) {
      way.steel.bar(mix(0, 0.26), mix(1, 0.26), 0.035, STEEL, 3);
      return;
    }
    for (let i = 0; i < n; i += 1) {
      const hex = CUT_PAPER[(i + seed) % CUT_PAPER.length] ?? 0;
      const other = CUT_PAPER[(i + seed + 3) % CUT_PAPER.length] ?? 0;
      const [k0, k1] = [(i + 0.06) / n, (i + 0.94) / n];
      const at = (x: number, y: number): Point => mix(k0 + (k1 - k0) * x, 0.05 + y * 0.42);
      // Both ways round, as it is a sheet.
      const sheet = (points: readonly (readonly [number, number])[], paint: number): void => {
        const ring = points.map(([x, y]) => at(x, y));
        const [p, ...rest] = ring;
        for (let j = 0; j < rest.length - 1; j += 1) {
          const [q, r] = [rest[j], rest[j + 1]];
          if (p === undefined || q === undefined || r === undefined) continue;
          way.steel.tri(p, q, r, paint);
          way.steel.tri(p, r, q, paint);
        }
      };
      sheet(
        [
          [0, 0.45],
          [1, 0.45],
          [1, 1],
          [0, 1],
        ],
        hex,
      );
      // The fringe along its foot.
      for (let j = 0; j < 4; j += 1) sheet([[j / 4 + 0.015, 0.45], [(j + 0.5) / 4, 0.2 - 0.18 * (j % 2)], [(j + 1) / 4 - 0.015, 0.45]], hex); // prettier-ignore
      // A dahlia in it, or a bird, by turns: here a star of the next colour, off either face.
      if (i % 2 === 0) {
        for (let j = 0; j < 6; j += 1) {
          const a = (j / 6) * PI * 2;
          const petal = (r: number, da: number): readonly [number, number] => [0.5 + cosOf(a + da) * r * 0.62, 0.72 + sinOf(a + da) * r]; // prettier-ignore
          petals(way, [petal(0, 0), petal(0.17, -0.42), petal(0.25, 0), petal(0.17, 0.42)].map(([x, y]) => at(x, y)), other); // prettier-ignore
        }
      } else {
        petals(way, [at(0.12, 0.62), at(0.5, 0.6), at(0.62, 0.74), at(0.3, 0.7)], other);
        petals(way, [at(0.4, 0.68), at(0.62, 0.7), at(0.55, 0.98), at(0.3, 0.98)], other);
        petals(way, [at(0.6, 0.66), at(0.94, 0.8), at(0.7, 0.8), at(0.56, 0.76)], other);
      }
    }
  };
  run(way.p(0.1, u, foot), way.p(HOLE_M + 0.17, u, foot), 7, 0);
  run(way.p(HOLE_M + 0.17, u, foot), way.p(HOLE_M + 0.17, -u, foot), 5, 2);
  run(way.p(HOLE_M + 0.17, -u, foot), way.p(0.1, -u, foot), 7, 4);
}

/** The same shape a finger's width off both faces of a sheet. */
function petals({ steel }: Way, ring: readonly Point[], hex: number): void {
  const [a, b, c, d] = ring;
  if (a === undefined || b === undefined || c === undefined || d === undefined) return;
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
  const by = 0.012 / (hypot(...n) || 1);
  const off = ([x, y, z]: Point, k: number): Point => [x + n[0] * by * k, y + n[1] * by * k, z + n[2] * by * k]; // prettier-ignore
  steel.quad(off(a, 1), off(b, 1), off(c, 1), off(d, 1), hex);
  steel.quad(off(d, -1), off(c, -1), off(b, -1), off(a, -1), hex);
}

/** Steel and light over the steps, as they are being put up along Market Street. */
function canopy(way: Way): void {
  const [front, back] = [-1.5, HOLE_M + 0.6];
  const [low, high] = [2.75, 3.5];
  const u = EDGE_U + 0.25;
  const h = (s: number): number => high + ((low - high) * (s - front)) / (back - front);
  for (const [s, at] of ROOF_POSTS) way.steel.bar(way.p(s, at, 0), way.p(s, at, h(s)), 0.13, STEEL, 4); // prettier-ignore
  const ring = (d: number): readonly [Point, Point, Point, Point] => [way.p(front, -u, high + d), way.p(back, -u, low + d), way.p(back, u, low + d), way.p(front, u, high + d)]; // prettier-ignore
  const [a, b, c, d] = ring(0.2);
  const [e, f, g, k] = ring(0);
  way.steel.quad(d, c, b, a, 0x9fb4bf);
  way.steel.quad(e, f, g, k, 0xe9ecec, 0.22);
  for (const [p, q, r, s] of [[e, f, b, a], [f, g, c, b], [g, k, d, c], [k, e, a, d]] as const) way.steel.quad(s, r, q, p, BLUE); // prettier-ignore
  // Bars down the sides, for the glass that is always being cleaned.
  for (const side of [-1, 1]) {
    for (let s = 1.6; s < HOLE_M; s += 1.6) way.steel.bar(way.p(s, side * (EDGE_U - 0.12), PARAPET_M), way.p(s, side * (EDGE_U - 0.12), h(s)), 0.05, STEEL, 3); // prettier-ignore
    way.steel.bar(way.p(0.3, side * (EDGE_U - 0.12), 2.1), way.p(HOLE_M, side * (EDGE_U - 0.12), 2.1), 0.05, STEEL, 3); // prettier-ignore
  }
}

/** The lift, which is out of order, in glass of four colours. */
function tower(way: Way): void {
  const { s, u, half, high } = TOWER;
  way.box(s - half, s + half, u - half, u + half, -0.6, 0.5, 0xb8b0a2);
  way.box(s - half - 0.1, s + half + 0.1, u - half - 0.1, u + half + 0.1, high, high + 0.18, DARK);
  const panes = [0xf2c230, 0x3f8fd0, 0x4fae6a, 0x8a5bb0];
  const by = 0.34;
  for (let row = 0; row < 5; row += 1) {
    const [h0, h1] = [0.5 + (row * (high - 0.5)) / 5, 0.5 + ((row + 1) * (high - 0.5)) / 5];
    for (let n = 0; n < 3; n += 1) {
      const [a, b] = [-half + (n * 2 * half) / 3, -half + ((n + 1) * 2 * half) / 3];
      const hex = (k: number): number => panes[(row * 3 + n * 5 + k * 7) % 4] ?? 0;
      way.steel.quad(way.p(s - half, u + a, h0), way.p(s - half, u + b, h0), way.p(s - half, u + b, h1), way.p(s - half, u + a, h1), hex(0), by); // prettier-ignore
      way.steel.quad(way.p(s + half, u + b, h0), way.p(s + half, u + a, h0), way.p(s + half, u + a, h1), way.p(s + half, u + b, h1), hex(1), by); // prettier-ignore
      way.steel.quad(way.p(s + b, u - half, h0), way.p(s + a, u - half, h0), way.p(s + a, u - half, h1), way.p(s + b, u - half, h1), hex(2), by); // prettier-ignore
      way.steel.quad(way.p(s + a, u + half, h0), way.p(s + b, u + half, h0), way.p(s + b, u + half, h1), way.p(s + a, u + half, h1), hex(3), by); // prettier-ignore
    }
    for (const [x, y] of [[-half, -half], [-half, half], [half, half], [half, -half]] as const) way.steel.bar(way.p(s + x, u + y, h0), way.p(s + x, u + y, h1), 0.1, DARK, 4); // prettier-ignore
  }
}

/**
 * A station with a house over it: rough concrete, glass, and at Glen Park the roof that opens like
 * a book. One goes in by the door.
 */
function house(way: Way, look: Palette, ahead: number, lean: number): void {
  const { half, deep, high, door } = HOUSE;
  const { concrete, accent } = look;
  const dark = shade(concrete, 0.8);
  // A step all round, down to wherever the ground is.
  way.box(-1.6, deep + 0.6, -half - 0.6, half + 0.6, -2.4, 0.02, 0x8b867e, 0xa39d94);
  for (const side of [-1, 1] as const) {
    const [u0, u1] = side < 0 ? [-half, -half + 0.6] : [half - 0.6, half];
    way.box(-0.9, deep, u0, u1, 0, high + 0.9, concrete);
    // The boards it was poured between.
    for (let h = 0.5; h < high + 0.8; h += 0.5) way.box(-0.9, deep, side < 0 ? -half - 0.02 : half - 0.1, side < 0 ? -half + 0.1 : half + 0.02, h, h + 0.05, dark); // prettier-ignore
  }
  way.box(deep - 0.4, deep, -half, half, 0, high + 0.3, concrete);
  // The front: glass between posts, lit from behind, and the doors.
  way.box(0.3, 0.5, -half + 0.6, half - 0.6, 3, 3.25, DARK);
  way.box(0.3, 0.5, -half + 0.6, half - 0.6, 0.02, 0.32, dark);
  const panes = 8;
  const wide = (2 * (half - 0.6)) / panes;
  for (let n = 0; n < panes; n += 1) {
    const u0 = -half + 0.6 + n * wide;
    const isDoor = abs(u0 + wide / 2) < door;
    way.box(0.36, 0.44, u0 + 0.05, u0 + wide - 0.05, isDoor ? 0.05 : 0.32, 3, isDoor ? 0x35505c : 0x6f98a6, 0x6f98a6, 0.5); // prettier-ignore
    way.box(0.36, 0.44, u0 + 0.05, u0 + wide - 0.05, 3.25, high, 0x9fc0c6, 0x9fc0c6, 0.55);
    way.steel.bar(way.p(0.4, u0, 0), way.p(0.4, u0, high), 0.1, DARK, 4);
    if (isDoor) way.box(0.28, 0.32, u0 + wide / 2 - 0.35, u0 + wide / 2 + 0.35, 1.02, 1.09, STEEL);
  }
  // Two leaves of roof, low in the middle, which let the day through.
  for (const side of [-1, 1] as const) {
    const [mid, edge] = [high - 0.15, high + 1.5];
    const u = side * (half + 1);
    const at = (s: number, isEdge: boolean, d: number): Point => way.p(s, isEdge ? u : 0, (isEdge ? edge : mid) + d); // prettier-ignore
    const [s0, s1] = [-2.2, deep + 0.7];
    const quad = (a: Point, b: Point, c: Point, d: Point, hex: number, by = 0): void => {
      if (side < 0) way.steel.quad(a, b, c, d, hex, by);
      else way.steel.quad(d, c, b, a, hex, by);
    };
    quad(at(s0, false, 0.22), at(s1, false, 0.22), at(s1, true, 0.22), at(s0, true, 0.22), 0xd6dcda, 0.1); // prettier-ignore
    quad(at(s0, true, 0), at(s1, true, 0), at(s1, false, 0), at(s0, false, 0), 0xf0f2ea, 0.25);
    quad(at(s0, false, 0), at(s0, false, 0.22), at(s0, true, 0.22), at(s0, true, 0), accent);
    quad(at(s0, true, 0), at(s0, true, 0.22), at(s1, true, 0.22), at(s1, true, 0), concrete);
    quad(at(s1, true, 0), at(s1, true, 0.22), at(s1, false, 0.22), at(s1, false, 0), concrete);
    for (let s = -0.6; s < deep; s += 1.9) {
      const [low, up] = [at(s, false, -0.06), at(s, true, -0.06)];
      way.steel.bar(low, up, 0.14, 0x9d7b57, 4);
    }
  }
  pylon(way, HOUSE_PYLON);
  // Slabs from the pavement to the door, as the hill lies.
  const slab = COURT_U / 2;
  for (let s = 0; s < ahead; s += slab) {
    for (let n = -2; n < 2; n += 1) {
      const at = (d: number, k: number, h: number): Point => {
        const u = (n + k) * slab;
        return way.p(-min(ahead, s + d * slab), u, h + u * lean);
      };
      const tone = shade(0xa39d94, (n + roundOf(s / slab)) % 2 === 0 ? 1 : 0.93);
      way.steel.quad(at(1, 1, 0.03), at(0, 1, 0.03), at(0, 0, 0.03), at(1, 0, 0.03), tone);
      if (s + slab >= ahead) way.steel.quad(at(1, 0, -0.4), at(1, 1, -0.4), at(1, 1, 0.03), at(1, 0, 0.03), tone); // prettier-ignore
    }
  }
}

export function raiseStreet(plan: Plan): SteelWork {
  const steel = new Steel();
  const look = paletteOf(plan.station);
  const at = houseAt(plan);
  if (at !== null) house(new Way(steel, at), look, plan.station.house?.ahead ?? 0, plan.station.house?.lean ?? 0); // prettier-ignore
  for (const at of plan.shafts) {
    const way = new Way(steel, at);
    const over = at.entrance?.over;
    const concrete = over === 'canopy' ? 0xa9a7a2 : look.concrete;
    parapet(way, concrete);
    pylon(way);
    if (over === 'canopy') canopy(way);
    else railing(way, over === 'plaza' && at.entrance?.id === 'b');
    if (hasTower(plan, at)) tower(way);
    if (hasBenches(at)) {
      for (const [s, u] of BENCHES) {
        const long = BENCH_M / 2;
        for (const d of [-0.7, 0.7]) way.box(s + d - 0.12, s + d + 0.12, u - 0.2, u + 0.2, -0.3, 0.38, concrete); // prettier-ignore
        way.box(s - long, s + long, u - 0.24, u + 0.24, 0.38, 0.46, 0x8f5a38, 0xa86d45);
      }
    }
  }
  return steel.build();
}

/** What the station is called, over the steps or along their wall, for whoever stands near. */
export function raiseSigns(plan: Plan): Built {
  const b = new PlaceBuilder();
  const name: Paint = { uv: partUv('name', 0, 0, 0.5, 1), glow: 1 };
  const [wide, high] = [4.6, 0.5];
  const board = (at: Way['at'], s: number, u: number, foot: number, turn: number): void => {
    const [x, z] = [at.x + s * at.sin - u * at.cos, at.z + s * at.cos + u * at.sin];
    b.at(x, at.top + foot, z, atan2(at.sin, at.cos) + turn, () => {
      b.box(0, 0, -0.05, wide, high, 0.1, { hex: 0x17181a });
      b.panel(0, high / 2, 0.012, wide - 0.02, high - 0.02, name);
    });
  };
  b.shining(() => {
    const at = houseAt(plan);
    if (at !== null) board(at, 0.22, 0, 3, PI);
    for (const way of plan.shafts) {
      if (way.entrance?.over === 'canopy') {
        board(way, -1.62, 0, 3.62, PI);
        continue;
      }
      board(way, HOLE_M / 2, EDGE_U + 0.02, 0.3, -PI / 2);
      board(way, HOLE_M / 2, -EDGE_U - 0.02, 0.3, PI / 2);
      board(way, HOLE_M + 0.48, 0, 0.3, 0);
    }
  });
  return b.finish();
}

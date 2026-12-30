/**
 * Draws what is under a freeway: tarmac with stalls, fences, containers, a skate park, lamps on the
 * girders, and what has been painted on the walls. Where everything stands is in `./lots.ts`.
 */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import { isBeside, pointOn, type Span } from './deck.js';
import { FENCE, GATE_HALF_M, STALL, TAR_UP_M, chance, groundOf, lots, type Lot, type Place, type Thing } from './lots.js'; // prettier-ignore
import { PAINT } from './paint.js';
import { EDGE, columnHalfM, depthOf, edgeOf, isWalled, placeOn, type Station } from './plan.js';
import { PARK_CUT, PRICE_CUT, WIRE_CUT, muralCut, type Cut, type Paper } from './sheet.js';

const PLAIN = coastCode(COAST_SURFACE.plain);
const TAR = coastCode(COAST_SURFACE.wall, 0.3);
const LINE_UP_M = TAR_UP_M + 0.015;
const LAMP_EVERY_M = 13;
/** How far it shines on the ground. */
const LAMP_REACH = 46;

const INK = Object.freeze({
  tar: [0x5d5e5f, 0x646464, 0x57585a, 0x6a6966],
  bark: [0xa9855a, 0xa07b50, 0xb08d63, 0x97734b],
  slab: [0xa7a49b, 0xadaaa1, 0xa19e95, 0xb0ada4],
  line: 0xe8e6dc,
  stop: 0xc9c5ba,
  post: 0x8b9193,
  glass: 0x44525a,
  dark: 0x34373a,
  wood: 0xa97e4f,
  cone: 0xe8662b,
  red: 0xc23b2e,
  coping: 0x7d868b,
  ramp: 0xb7a27c,
});
/** What the columns are painted with, from below. */
const BANDS = [
  [0x1f3b63, 0xe27d4e, 0xf6c667, 0xf5f1e4],
  [0x0f4c5c, 0x2e86ab, 0xf6f1e3, 0xe4572e],
  [0x3a2f5b, 0xa23b72, 0xf18f01, 0xf9d56e],
  [0x174f4c, 0x2f8f95, 0xf59a34, 0xffd35a],
] as const;

type At = (place: Place, up?: number) => Point;

/** Six sides of a box without the one it stands on, turned with the road. */
function box(
  steel: Steel,
  at: At,
  { s, u }: Place,
  [halfS, halfU]: readonly [number, number],
  low: number,
  high: number,
  side: number,
  lid = side,
): void {
  // prettier-ignore
  const base = at({ s, u });
  const ring = (up: number): Point[] =>
    ([[-1, -1], [-1, 1], [1, 1], [1, -1]] as const).map(([a, b]): Point => {
      const [x, , z] = at({ s: s + a * halfS, u: u + b * halfU });
      return [x, base[1] + up, z];
    }); // prettier-ignore
  const top = ring(high);
  steel.walls(ring(low), top, side);
  steel.lid(top, lid);
}

const darker = (hex: number): number => ((hex >> 1) & 0x7f7f7f) + ((hex >> 2) & 0x3f3f3f);

function container(steel: Steel, at: At, thing: Thing): void {
  const { s, u, halfS, halfU, highM, ink } = thing;
  box(steel, at, thing, [halfS, halfU], 0, highM, ink);
  // Every other of its ribs is in the shade of the one before.
  const base = at(thing)[1];
  const ribs = 13;
  for (const side of [-1, 1]) {
    for (let n = 1; n < ribs; n += 2) {
      const p = (k: number, up: number): Point => {
        const [x, , z] = at({ s: s - halfS + ((side > 0 ? k : 2 * n + 1 - k) / ribs) * halfS * 2, u: u + side * (halfU + 0.012) }); // prettier-ignore
        return [x, base + up, z];
      };
      steel.quad(p(n, 0.14), p(n + 1, 0.14), p(n + 1, highM - 0.14), p(n, highM - 0.14), darker(ink)); // prettier-ignore
    }
  }
  // Doors with their bars at one end.
  for (const b of [-0.7, -0.25, 0.25, 0.7]) steel.bar(at({ s: s - halfS - 0.03, u: u + b }, 0.15), at({ s: s - halfS - 0.03, u: u + b }, highM - 0.15), 0.05, INK.post); // prettier-ignore
}

/** The concrete barrier of a road works, with its foot. */
function rail(steel: Steel, at: At, { s, u, halfS, highM, ink }: Thing): void {
  const base = at({ s, u })[1];
  const p = (ds: number, du: number, up: number): Point => {
    const [x, , z] = at({ s: s + ds, u: u + du });
    return [x, base + up, z];
  };
  const shape = [[0.3, 0], [0.3, 0.08], [0.17, 0.28], [0.09, highM]] as const; // prettier-ignore
  for (const side of [1, -1]) {
    for (let n = 0; n + 1 < shape.length; n += 1) {
      const [[a, y0], [b, y1]] = [shape[n] ?? [0, 0], shape[n + 1] ?? [0, 0]];
      const four = [p(-halfS, side * a, y0), p(halfS, side * a, y0), p(halfS, side * b, y1), p(-halfS, side * b, y1)] as const; // prettier-ignore
      if (side > 0) steel.quad(...four, ink);
      else steel.quad(four[1], four[0], four[3], four[2], ink);
    }
    const e = side * halfS;
    const end = [p(e, -0.3, 0), p(e, 0.3, 0), p(e, 0.09, highM), p(e, -0.09, highM)] as const;
    if (side < 0) steel.quad(...end, ink);
    else steel.quad(end[1], end[0], end[3], end[2], ink);
  }
  steel.quad(p(-halfS, 0.09, highM), p(halfS, 0.09, highM), p(halfS, -0.09, highM), p(-halfS, -0.09, highM), ink); // prettier-ignore
}

/** A quarter pipe: up in a bow, with a coping where one turns. */
function ramp(steel: Steel, at: At, { s, u, halfS, halfU, highM, ink }: Thing): void {
  const base = at({ s, u })[1];
  const p = (along: number, du: number, up: number): Point => {
    const [x, , z] = at({ s: s + ink * along, u: u + du });
    return [x, base + up, z];
  };
  const face = (a: Point, b: Point, c: Point, d: Point, hex: number): void => {
    if (ink > 0) steel.quad(a, b, c, d, hex);
    else steel.quad(b, a, d, c, hex);
  };
  const steps = 6;
  /** From the foot, which is towards the middle of the park, up to the edge. */
  const bow = (n: number): readonly [number, number] => {
    const turn = (n / steps) * 1.25;
    const k = 1 / (1 - Math.cos(1.25));
    return [halfS - Math.sin(turn) * (halfS * 1.35) / Math.sin(1.25), TAR_UP_M + (1 - Math.cos(turn)) * k * (highM - TAR_UP_M)]; // prettier-ignore
  };
  for (let n = 0; n < steps; n += 1) {
    const [[a, y0], [b, y1]] = [bow(n), bow(n + 1)];
    face(p(a, halfU, y0), p(a, -halfU, y0), p(b, -halfU, y1), p(b, halfU, y1), INK.ramp);
    for (const side of [1, -1]) {
      const four = [p(b, side * halfU, 0), p(a, side * halfU, 0), p(a, side * halfU, y0), p(b, side * halfU, y1)] as const; // prettier-ignore
      if (side > 0) face(...four, INK.wood);
      else face(four[1], four[0], four[3], four[2], INK.wood);
    }
  }
  const lip = halfS - halfS * 1.35;
  face(p(lip, halfU, highM), p(lip, -halfU, highM), p(-halfS, -halfU, highM), p(-halfS, halfU, highM), INK.wood); // prettier-ignore
  face(p(-halfS, -halfU, 0), p(-halfS, halfU, 0), p(-halfS, halfU, highM), p(-halfS, -halfU, highM), INK.wood); // prettier-ignore
  steel.bar(p(lip, -halfU, highM + 0.02), p(lip, halfU, highM + 0.02), 0.08, INK.coping, 5);
}

function thingOf(steel: Steel, paper: Paper, at: At, thing: Thing): void {
  const { s, u, halfS, halfU, highM, ink } = thing;
  if (thing.what === 'box') container(steel, at, thing);
  if (thing.what === 'rail') rail(steel, at, thing);
  if (thing.what === 'ramp') ramp(steel, at, thing);
  if (thing.what === 'ledge') {
    box(steel, at, thing, [halfS, halfU], 0, highM, ink);
    box(steel, at, thing, [halfS + 0.02, halfU + 0.02], highM - 0.07, highM + 0.01, INK.coping, ink); // prettier-ignore
  }
  if (thing.what === 'loo') {
    box(steel, at, thing, [halfS, halfU], 0, highM - 0.25, ink);
    box(steel, at, thing, [halfS + 0.04, halfU + 0.04], highM - 0.25, highM - 0.12, 0xe9ecec);
    box(steel, at, thing, [halfS - 0.14, halfU - 0.14], highM - 0.12, highM, 0xe9ecec);
    box(steel, at, { s: s + halfS + 0.01, u }, [0.02, halfU - 0.12], 0.12, highM - 0.35, 0xdfe7ea);
  }
  if (thing.what === 'pallets') {
    for (let up = 0; up + 0.14 < highM; up += 0.16) box(steel, at, { s: s + (chance(up, s) - 0.5) * 0.1, u }, [halfS, halfU], up, up + 0.12, ink); // prettier-ignore
  }
  if (thing.what === 'bench') {
    box(steel, at, thing, [halfS, halfU], highM - 0.07, highM, ink);
    for (const side of [-1, 1]) box(steel, at, { s: s + side * (halfS - 0.2), u }, [0.05, halfU - 0.04], 0, highM - 0.07, INK.dark); // prettier-ignore
  }
  if (thing.what === 'sand') {
    const base = at(thing)[1];
    const sides = 9;
    const ring = (r: number, up: number): Point[] =>
      Array.from({ length: sides }, (_, n): Point => {
        const turn = (-n / sides) * Math.PI * 2;
        const k = r * (0.88 + 0.24 * chance(n, r));
        const [x, , z] = at({ s: s + Math.cos(turn) * k, u: u + Math.sin(turn) * k });
        return [x, base + up, z];
      });
    const mid = ring(halfS * 0.55, highM * 0.62);
    steel.walls(ring(halfS * 1.1, 0), mid, ink);
    const tip = at(thing);
    mid.forEach((a, n) => steel.tri(a, mid[(n + 1) % sides] ?? a, [tip[0], base + highM, tip[2]], ink)); // prettier-ignore
    for (const n of [0, 1, 2]) cone(steel, at, { s: s + 2.9, u: u - 1.6 + n * 1.5 });
  }
  if (thing.what === 'booth') {
    box(steel, at, thing, [halfS, halfU], 0, 1.05, ink);
    box(steel, at, thing, [halfS - 0.05, halfU - 0.05], 1.05, 2.15, INK.glass);
    box(steel, at, thing, [halfS + 0.18, halfU + 0.18], 2.15, 2.3, INK.red);
    const base = at(thing)[1];
    for (const [side, cut, wide] of [
      [-1, PRICE_CUT, 1.5],
      [1, PRICE_CUT, 1.5],
    ] as const) {
      const face = (across: number, up: number): Point => {
        const [x, , z] = at({ s: s + side * (halfS + 0.04), u: u + across * side });
        return [x, base + up, z];
      };
      paper.put(face(wide / 2, 0.2), face(-wide / 2, 0.2), face(-wide / 2, 0.92), face(wide / 2, 0.92), cut); // prettier-ignore
    }
  }
}

function cone(steel: Steel, at: At, place: Place): void {
  box(steel, at, place, [0.17, 0.17], TAR_UP_M, TAR_UP_M + 0.04, INK.cone);
  const [x, y, z] = at(place);
  const ring = (r: number, up: number): Point[] =>
    Array.from({ length: 6 }, (_, n): Point => {
      const turn = (-n / 6) * Math.PI * 2;
      return [x + Math.cos(turn) * r, y + up, z + Math.sin(turn) * r];
    });
  const [a, b, c, d] = [ring(0.13, 0.09), ring(0.085, 0.35), ring(0.065, 0.5), ring(0.03, 0.72)];
  if (a === undefined || b === undefined || c === undefined || d === undefined) return;
  steel.walls(a, b, INK.cone);
  steel.walls(b, c, INK.line);
  steel.walls(c, d, INK.cone);
}

function fence(steel: Steel, paper: Paper, at: At, lot: Lot): void {
  const highM = lot.fenceM;
  // Of the picture as much as there is of the wire, with the rail on top.
  const [u0, v0, u1, v1] = WIRE_CUT;
  const wire: Cut = [u0, v1 - ((v1 - v0) * highM) / FENCE.highM, u1, v1];
  const posts = new Set<string>();
  for (const { from, to } of lot.fence) {
    const [a, b] = [at(from), at(to)];
    const up = ([x, y, z]: Point, by: number): Point => [x, y + by, z];
    for (const p of [a, b]) {
      const key = `${p[0].toFixed(1)} ${p[2].toFixed(1)}`;
      if (posts.has(key)) continue;
      posts.add(key);
      steel.bar(up(p, -0.3), up(p, highM + 0.05), 0.075, INK.post, 3);
    }
    paper.put(up(a, 0.06), up(b, 0.06), up(b, highM), up(a, highM), wire);
  }
  if (lot.gate === null) return;
  // One wing of the gate stands open inwards, and a sign says what this is.
  const { side, at: along } = lot.gate;
  const isLong = side < 2;
  const edge = [lot.lo, lot.hi, lot.from, lot.to][side] ?? 0;
  const inwards = side % 2 === 0 ? 1 : -1;
  const place = (off: number, deep: number): Place =>
    isLong
      ? { s: along + off, u: edge + inwards * deep }
      : { s: edge + inwards * deep, u: along + off };
  const up = (p: Place, by: number): Point => at(p, by);
  const [hinge, end] = [place(-GATE_HALF_M, 0), place(-GATE_HALF_M + 0.35, 3.1)];
  for (const by of [0.15, highM - 0.05]) steel.bar(up(hinge, by), up(end, by), 0.05, INK.post, 4);
  steel.bar(up(end, 0.12), up(end, highM), 0.05, INK.post, 4);
  paper.put(up(hinge, 0.15), up(end, 0.15), up(end, highM), up(hinge, highM), wire);
  if (lot.kind !== 'cars') return;
  const post = place(GATE_HALF_M + 0.3, -0.12);
  steel.bar(up(post, 0), up(post, 3.5), 0.09, INK.post, 4);
  const [p, q] = [place(GATE_HALF_M - 0.15, -0.2), place(GATE_HALF_M + 0.75, -0.2)];
  // From outside, whichever of the two is on the left there.
  const isTurned = side === 0 || side === 3;
  const [l, r] = isTurned ? [q, p] : [p, q];
  paper.put(up(l, 2.55), up(r, 2.55), up(r, 3.45), up(l, 3.45), PARK_CUT);
  paper.put(up(l, 2.05), up(r, 2.05), up(r, 2.5), up(l, 2.5), PRICE_CUT);
}

/** Bands of paint round a column, a touch in front of its concrete. */
function painted(
  steel: Steel,
  at: Station,
  u: number,
  footY: number,
  headY: number,
  inks: readonly number[],
): void {
  // prettier-ignore
  const half = columnHalfM(at) + 0.012;
  const [cx, , cz] = pointOn(at, u);
  const k = 1 / Math.cos(Math.PI / 8);
  const corner = (n: number, y: number): Point => {
    const turn = ((n + 0.5) / 8) * Math.PI * 2;
    const [r, f] = [Math.cos(turn) * half * k, Math.sin(turn) * half * k];
    return [cx - at.hz * r + at.hx * f, y, cz + at.hx * r + at.hz * f];
  };
  const high = Math.min(3.6, headY - footY - 1.9);
  inks.forEach((ink, band) => {
    for (let n = 0; n < 8; n += 1) {
      // Waves round it: every other edge is higher.
      const y = (k_: number, edge: number): number => footY + Math.max(0, (high * k_) / inks.length + (k_ === 0 ? 0 : edge % 2 === 0 ? 0.16 : -0.16)); // prettier-ignore
      steel.quad(corner(n, y(band, n)), corner(n + 1, y(band, n + 1)), corner(n + 1, y(band + 1, n + 1)), corner(n, y(band + 1, n)), ink); // prettier-ignore
    }
  });
}

function* lotOf(steel: Steel, paper: Paper, lot: Lot): Generator<void, void, void> {
  const { from, to, lo, hi, kind, road, n } = lot;
  const at: At = (place, up = 0) => {
    const { x, y, z } = groundOf(lot, place);
    return [x, y + up, z];
  };
  const lamps: { readonly place: Place; readonly at: Point; readonly soffitY: number }[] = [];
  const count = Math.max(1, Math.round((to - from) / LAMP_EVERY_M));
  for (let i = 0; i < count; i += 1) {
    const s = from + ((i + 0.5) * (to - from)) / count;
    const way = placeOn(road, s);
    const u = Math.min(way.right - 2.2, Math.max(2.2 - way.left, (lo + hi) / 2));
    const [x, , z] = pointOn(way, u);
    const soffitY = way.y + way.bank * u - depthOf(way);
    lamps.push({ place: { s, u }, at: [x, soffitY, z], soffitY });
  }
  const shine = (x: number, y: number, z: number): number => {
    let sum = 0;
    for (const { at: lamp } of lamps) {
      const away = (x - lamp[0]) ** 2 + (z - lamp[2]) ** 2 + ((lamp[1] - y) * 0.4) ** 2;
      if (away < LAMP_REACH * 6) sum += 0.6 / (1 + (away / LAMP_REACH) ** 1.4);
    }
    return Math.min(0.75, 0.04 + sum);
  };
  const floor = kind === 'dogs' ? INK.bark : kind === 'skate' ? INK.slab : INK.tar;
  const [long, wide] = [Math.max(2, Math.round((to - from) / 3)), Math.max(2, Math.round((hi - lo) / 3))]; // prettier-ignore
  const spot = (i: number, k: number, up = TAR_UP_M): Point =>
    at({ s: from + ((to - from) * i) / long, u: lo + ((hi - lo) * k) / wide }, up);
  const ink = (i: number, k: number): number => floor[Math.floor(chance(i + n * 31, k) * 4)] ?? 0;
  yield;

  steel.lit(shine, PAINT.lamplight, () => {
    steel.of(TAR, () => {
      for (let i = 0; i < long; i += 1) {
        for (let k = 0; k < wide; k += 1) {
          steel.quad(spot(i, k), spot(i, k + 1), spot(i + 1, k + 1), spot(i + 1, k), [ink(i, k), ink(i, k + 1), ink(i + 1, k + 1), ink(i + 1, k)]); // prettier-ignore
        }
      }
      // Its edge, or on a slope one looks under it.
      const rim = (a: Point, b: Point): void =>
        steel.quad([a[0], a[1] - 0.5, a[2]], [b[0], b[1] - 0.5, b[2]], b, a, floor[0] ?? 0);
      for (let i = 0; i < long; i += 1) {
        rim(spot(i, wide), spot(i + 1, wide));
        rim(spot(i + 1, 0), spot(i, 0));
      }
      for (let k = 0; k < wide; k += 1) {
        rim(spot(0, k), spot(0, k + 1));
        rim(spot(long, k + 1), spot(long, k));
      }
    });
    steel.of(PLAIN, () => {
      const strip = (s: number, u0: number, u1: number, half = 0.05): void => {
        // Two halves, so that it goes with the ground.
        const mid = (u0 + u1) / 2;
        for (const [a, b] of [[u0, mid], [mid, u1]] as const) steel.quad(at({ s: s - half, u: a }, LINE_UP_M), at({ s: s - half, u: b }, LINE_UP_M), at({ s: s + half, u: b }, LINE_UP_M), at({ s: s + half, u: a }, LINE_UP_M), INK.line); // prettier-ignore
      };
      const drawn = new Set<string>();
      for (const { s, u, side } of lot.stalls) {
        const [u0, u1] = [u - STALL.longM / 2, u + STALL.longM / 2];
        for (const edge of [s - STALL.wideM / 2, s + STALL.wideM / 2]) {
          const key = `${side} ${edge.toFixed(1)}`;
          if (drawn.has(key)) continue;
          drawn.add(key);
          strip(edge, u0, u1);
        }
        box(steel, at, { s, u: u + side * (STALL.longM / 2 - 0.45) }, [0.85, 0.08], TAR_UP_M, TAR_UP_M + 0.13, INK.stop); // prettier-ignore
      }
    });
  });
  yield;
  steel.of(PLAIN, () => {
    fence(steel, paper, at, lot);
    for (const thing of lot.things) thingOf(steel, paper, at, thing);
    if (kind === 'dogs') dogPark(steel, at, lot);
    for (const { at: head } of lamps) {
      const [x, y, z] = head;
      const way = placeOn(road, from);
      const p = (a: number, b: number, up: number): Point => [x + way.hx * a - way.hz * b, y + up, z + way.hz * a + way.hx * b]; // prettier-ignore
      steel.bar(p(0, 0, 0.05), p(0, 0, -0.28), 0.05, INK.dark, 3);
      const ring = (up: number, r: number): Point[] => [p(-r, -r, up), p(-r, r, up), p(r, r, up), p(r, -r, up)]; // prettier-ignore
      steel.walls(ring(-0.42, 0.24), ring(-0.28, 0.13), INK.dark);
      const [a, b, c, d] = ring(-0.415, 0.22);
      if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) steel.quad(d, c, b, a, PAINT.lamp, 1.7); // prettier-ignore
    }
  });
  yield;
  for (const bent of road.bents) {
    if (bent.s < from - 1 || bent.s > to + 1) continue;
    const way = placeOn(road, bent.s);
    bent.columns.forEach(({ u, footY }, i) => {
      if (u < lo - 1 || u > hi + 1) return;
      if (kind !== 'skate' && kind !== 'dogs' && chance(bent.s, i + n) > 0.2) return;
      const inks = BANDS[Math.floor(chance(n, bent.s + i) * BANDS.length)] ?? BANDS[0];
      steel.lit(shine, PAINT.lamplight, () => steel.of(TAR, () => painted(steel, way, u, footY, way.y - depthOf(way), inks))); // prettier-ignore
    });
  }
}

/** Hurdles, a hoop, and the red hydrant that every one of them needs. */
function dogPark(steel: Steel, at: At, { from, to, lo, hi }: Lot): void {
  const u = (lo + hi) / 2;
  for (const [n, s] of [from + 9, from + 15, from + 21].entries()) {
    if (s > to - 4) continue;
    for (const side of [-1, 1]) box(steel, at, { s, u: u + side * 0.8 }, [0.05, 0.05], 0, 0.95, 0xf5f1e4); // prettier-ignore
    const high = 0.3 + n * 0.12;
    steel.bar(at({ s, u: u - 0.8 }, high), at({ s, u: u + 0.8 }, high), 0.07, n % 2 === 0 ? 0xe4572e : 0x2e86ab, 5); // prettier-ignore
  }
  const place = { s: Math.max(from + 4, to - 6), u };
  box(steel, at, place, [0.17, 0.17], 0, 0.6, INK.red);
  box(steel, at, place, [0.24, 0.24], 0.05, 0.12, INK.red);
  box(steel, at, place, [0.21, 0.21], 0.56, 0.64, INK.red);
  box(steel, at, place, [0.11, 0.11], 0.64, 0.78, INK.red);
  box(steel, at, place, [0.28, 0.07], 0.36, 0.5, 0xd9d4c5);
}

/** A wall is painted on where one can stand before it and it is high enough. */
const MURAL = Object.freeze({ leastM: 1.7, longM: 7.4, gapM: 1.1 });

/** The walls at the foot of a ramp. */
function muralsOf(paper: Paper, { road, from, to }: Span): void {
  const { stations } = road;
  const first = stations[from]?.s ?? 0;
  const last = stations[to]?.s ?? 0;
  /** The wall is solid from one station to the next where it is at both. */
  const isSolid = (s: number): boolean => {
    const after = stations.findIndex((one) => one.s >= s);
    return [stations[after - 1], stations[after]].every(
      (one) => one !== undefined && isWalled(one),
    );
  };
  const isGood = (s: number, side: 1 | -1): boolean => {
    const at = placeOn(road, s);
    if (at.y - at.ground < MURAL.leastM + 0.7 || !isSolid(s)) return false;
    if (edgeOf(at, at, side) !== EDGE.wall) return false;
    return !isBeside(at, side * ((side < 0 ? at.left : at.right) + 1), road);
  };
  for (const side of [1, -1] as const) {
    // One after the other, so that no two alike hang next to each other.
    let nth = Math.floor(chance(road.longM, first + side) * 50);
    for (let s = first + 0.5; s + MURAL.longM < last;) {
      const isWall = [0, 0.25, 0.5, 0.75, 1].every((t) => isGood(s + t * MURAL.longM, side));
      if (!isWall) {
        s += 1.5;
        continue;
      }
      const cut = muralCut((nth += 1));
      const parts = 4;
      const [u0, v0, u1, v1] = cut;
      const p = (t: number, isTop: boolean): Point => {
        const at = placeOn(road, s + t * MURAL.longM);
        const [x, y, z] = pointOn(at, side * ((side < 0 ? at.left : at.right) + 0.02));
        return [x, isTop ? y - 0.5 : Math.max(at.ground + 0.2, y - 0.5 - MURAL.longM / 2), z];
      };
      for (let n = 0; n < parts; n += 1) {
        // From outside its right wall runs on to the right, and its left wall to the left.
        const [a, b] = [n / parts, (n + 1) / parts];
        const [t0, t1] = side > 0 ? [a, b] : [1 - a, 1 - b];
        const piece: Cut = [u0 + (u1 - u0) * a, v0, u0 + (u1 - u0) * b, v1];
        paper.put(p(t0, false), p(t1, false), p(t1, true), p(t0, true), piece);
      }
      s += MURAL.longM + MURAL.gapM;
    }
  }
}

export function* underSpan(steel: Steel, paper: Paper, span: Span): Generator<void, void, void> {
  const { road, from, to } = span;
  const [first, last] = [road.stations[from]?.s ?? 0, road.stations[to]?.s ?? 0];
  for (const lot of lots()) {
    const mid = (lot.from + lot.to) / 2;
    if (lot.road !== road || mid < first || mid >= last) continue;
    yield* lotOf(steel, paper, lot);
    yield;
  }
  muralsOf(paper, span);
}

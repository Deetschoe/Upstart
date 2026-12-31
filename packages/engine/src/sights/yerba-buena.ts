/**
 * Yerba Buena Island, where the Bay Bridge comes ashore: the wooded hill, the retaining walls of the
 * loop in its hollow, the lookout over the city, and the tunnel to Oakland, which is being dug again.
 *
 * One mesh and one draw, in metres of the bridge. Its shape is that of `../freeway/island.ts`.
 */

import type { Mesh } from 'three';

import { BRIDGE, LOOP, VISTA, toBridge, toWorld, vistaAt, vistaY } from '../freeway/bay-line.js';
import { NET, TUNNEL, hillAt, layHill, viewAt } from '../freeway/island.js';
import { ENDS, STALLS, STANDING, WALK_M, type Standing } from '../freeway/lookout.js';
import { isIslandNear } from '../freeway/over-bay.js';
import { PAINT } from '../freeway/paint.js';
import { BAY, PARAPET, decksAt, type Station } from '../freeway/plan.js';
import { PlaceBuilder, type Paint, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from './scene.js';
import { archPoint, archedWall, ball, lathe, meshOf, strut, type Arch } from './shapes.js';

const paint = (hex: number): Paint => Object.freeze({ hex });
const [SAND, ROCK, ROCK_TOO, LAWN] = [0xd6c39a, 0xa08a6d, 0x968168, 0x7fa155].map(paint) as [Paint, Paint, Paint, Paint]; // prettier-ignore
/** From the damp hollows to the dry backs of the hill, in shades that lie close together. */
const MEADOW = Object.freeze([0x718750, 0x788b51, 0x7f8f53, 0x879454, 0x8f9956, 0x979d58, 0x9fa05a, 0xa6a25c].map(paint)); // prettier-ignore
const LEAVES = Object.freeze([paint(0x4f7146), paint(0x5c7d4a), paint(0x456542), paint(0x6d8a55)]);
const BARK = paint(0x7a6652);
const STONE = paint(0xbdb8ab);
const WALL = paint(PAINT.wall);
const ASPHALT = paint(0x6f6e6b);
const PAVING = paint(0xc4b69c);
const PAVING_TOO = paint(0xb0a184);
const KERB = paint(0xd2ccbd);
const LINE = paint(PAINT.line);
const STEEL = paint(0x3f4a4d);
const DARK = paint(0x24262a);
const YELLOW = paint(0xe6a92b);
const ORANGE = paint(0xe5652b);
const WHITE = paint(0xf1eee6);
const RUST = paint(0x8f5a3c);
const EARTH = paint(0x7c6650);
const BRONZE = paint(0x6f8f7d);
const GLASS = paint(0x223038);
const TEAL = paint(0x2f7f86);
const GLOW = 0xffe2b0;

/** The same number for the same place, always. */
const chance = (x: number, z: number, n = 0): number => {
  const wild = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return wild - Math.floor(wild);
};

// -- The hill ------------------------------------------------------------------------------------

const isInLoop = (x: number, z: number): boolean => Math.hypot(x - LOOP.midX, z) < 44.5;
/** Over the bore the front of the tunnel stands before the hill, and there is no ground. */
const isBore = (x0: number, z: number): boolean =>
  x0 >= TUNNEL.mouthX && x0 < TUNNEL.roofX && Math.abs(z) < 24;

function groundPaint([a, b, c]: readonly [Point, Point, Point]): Paint {
  const [x, y, z] = [0, 1, 2].map((n) => ((a[n] ?? 0) + (b[n] ?? 0) + (c[n] ?? 0)) / 3) as [number, number, number]; // prettier-ignore
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const up = uz * vx - ux * vz;
  const steep = up / Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx);
  if (y < 2.6) return SAND;
  if (steep < 0.7) return chance(x, z) > 0.45 ? ROCK : ROCK_TOO;
  if (isInLoop(x, z)) return LAWN;
  const dry = 0.45 + 0.2 * (Math.sin(x * 0.023 + z * 0.011) + Math.sin(x * 0.009 - z * 0.027));
  const n = Math.floor((dry + chance(x, z) * 0.22) * MEADOW.length);
  return MEADOW[Math.min(MEADOW.length - 1, Math.max(0, n))] ?? LAWN;
}

function hillRow(b: PlaceBuilder, heights: Float32Array, k: number): void {
  const wide = NET.xs.length;
  const corner = (i: number, down: number): Point => [
    NET.xs[i] ?? 0,
    heights[(k + down) * wide + i] ?? -4,
    NET.zs[k + down] ?? 0,
  ];
  for (let i = 0; i + 1 < wide; i += 1) {
    const [a, right, low, across] = [corner(i, 0), corner(i + 1, 0), corner(i, 1), corner(i + 1, 1)]; // prettier-ignore
    if (isBore(a[0], (a[2] + low[2]) / 2)) continue;
    for (const three of [
      [a, across, right],
      [a, low, across],
    ] as const) {
      // prettier-ignore
      if (three.every(([, y]) => y <= 0)) continue;
      b.triangle(...three, groundPaint(three));
    }
  }
}

const TREES_APART_M = 21;
/** Between a tree and the kerb. */
const CLEAR_M = 5;

/** Tall and thin like the gums there, or a round pine. */
function tree(b: PlaceBuilder, x: number, y: number, z: number, high: number): void {
  const kind = chance(x, z, 3);
  const leaf = LEAVES[Math.floor(chance(x, z, 4) * LEAVES.length)] ?? BARK;
  const lean = (chance(x, z, 5) - 0.5) * 1.6;
  const wide = high * (kind > 0.55 ? 0.3 : 0.22);
  strut(b, [x, y - 1, z], [x + lean, y + high * 0.6, z], 0.55, BARK, 3);
  ball(b, x + lean, y + high * 0.68, z, [wide, high * 0.32, wide], leaf, 6, 4);
  if (kind > 0.3) {
    const low = LEAVES[Math.floor(chance(x, z, 6) * LEAVES.length)] ?? leaf;
    ball(b, x + lean + wide * 0.8, y + high * 0.48, z + wide * 0.5, [wide * 0.7, high * 0.17, wide * 0.7], low, 5, 3); // prettier-ignore
  }
}

/** Whether a tree there stands in nobody's road, and in nobody's view. */
function isFree(x: number, y: number, z: number, high: number): boolean {
  const { x: wx, z: wz } = toWorld(x, z);
  let is = true;
  decksAt(wx, wz, () => (is = false), CLEAR_M);
  if (!is || Math.hypot(x - LOOP.x, z - VISTA.z) < VISTA.outerM + 6) return false;
  if (x > TUNNEL.mouthX - 34 && x < TUNNEL.endX + 6 && Math.abs(z) < 34) return false;
  // Along the bridge the trees stay below its deck.
  if (x < LOOP.x && Math.abs(z) < 22 && y + high > 50) return false;
  return viewAt(x, z) < 0.05 || y + high < vistaY(0) - 5;
}

function wood(b: PlaceBuilder, fromZ: number, toZ: number): void {
  const [x0, x1] = [NET.xs[0] ?? 0, NET.xs.at(-1) ?? 0];
  for (let z = fromZ; z < toZ; z += TREES_APART_M) {
    for (let x = x0; x < x1; x += TREES_APART_M) {
      const [px, pz] = [x + chance(x, z) * TREES_APART_M, z + chance(x, z, 1) * TREES_APART_M];
      const thick = Math.sin(px * 0.018 + 1) + Math.sin(pz * 0.023) + chance(x, z, 2) * 1.4;
      const y = hillAt(px, pz);
      if (y === null || y < 7 || thick < 0.75 || isInLoop(px, pz)) continue;
      const high = 9 + chance(x, z, 7) * 8;
      if (isFree(px, y, pz, high)) tree(b, px, y, pz, high);
    }
  }
}

// -- What holds the road -------------------------------------------------------------------------

/** Two points at the edge of something, and how far down it goes there without anything under it. */
function skirt(b: PlaceBuilder, from: Point, to: Point, paintOf: Paint = WALL): void {
  const foot = ([x, y, z]: Point): number => Math.min(y, (hillAt(x, z) ?? -1) - 1.5);
  b.quad([from[0], foot(from), from[2]], [to[0], foot(to), to[2]], to, from, paintOf);
}

function walls(b: PlaceBuilder): void {
  const { stations } = BAY.loop;
  const edge = (at: Station, side: number): Point => {
    const u = side * (at.half - 0.05);
    const { x, z } = toBridge(at.x - at.hz * u, at.z + at.hx * u);
    return [x, at.y - 0.3, z];
  };
  stations.forEach((at, n) => {
    const next = stations[n + 1];
    if (next === undefined || at.ground <= 0 || next.ground <= 0) return;
    // Seen from outside the road, which is the other way round on either side of it.
    for (const side of [-1, 1]) {
      const [p, q] = [edge(at, side), edge(next, side)];
      const least = Math.min(hillAt(p[0], p[2]) ?? 0, hillAt(q[0], q[2]) ?? 0);
      if (least > Math.min(p[1], q[1]) - 0.9) continue;
      if (side < 0) skirt(b, q, p);
      else skirt(b, p, q);
    }
  });
}

// -- The lookout ---------------------------------------------------------------------------------

const spot = (radiusM: number, step: number, up = 0): Point => {
  const { x, z } = vistaAt(radiusM, step);
  return [x, vistaY(step) + up, z];
};

/** A piece of a ring round its middle, seen from above. */
function ring(b: PlaceBuilder, from: number, to: number, step: number, wears: Paint, up = 0): void {
  b.quad(spot(to, step, up), spot(to, step + 1, up), spot(from, step + 1, up), spot(from, step, up), wears); // prettier-ignore
}

/** So high the pavement is over the asphalt: seen, and not stumbled over. */
const KERB_M = 0.05;
const [PLATES, PLATES_ROUND] = [5, 2];
/** Plates of stone in two shades behind a kerb. */
function pavement(b: PlaceBuilder, step: number): void {
  const kerbM = WALK_M + 0.35;
  b.quad(spot(WALK_M, step + 1, -0.1), spot(WALK_M, step, -0.1), spot(WALK_M, step, KERB_M), spot(WALK_M, step + 1, KERB_M), KERB); // prettier-ignore
  ring(b, WALK_M, kerbM, step, KERB, KERB_M);
  const plateM = (VISTA.outerM - kerbM) / PLATES;
  for (let n = 0; n < PLATES; n += 1) {
    const near = kerbM + n * plateM;
    for (let part = 0; part < PLATES_ROUND; part += 1) {
      // Straight from one step to the next like the kerb and the rail, or a gap would open there.
      const at = (radiusM: number, share: number): Point => {
        const [p, q] = [spot(radiusM, step, KERB_M), spot(radiusM, step + 1, KERB_M)];
        return [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share, p[2] + (q[2] - p[2]) * share]; // prettier-ignore
      };
      const [from, to] = [part / PLATES_ROUND, (part + 1) / PLATES_ROUND];
      const isLight = (step * PLATES_ROUND + part + n + 100) % 2 === 0;
      b.quad(at(near + plateM, from), at(near + plateM, to), at(near, to), at(near, from), isLight ? PAVING : PAVING_TOO); // prettier-ignore
    }
  }
}

const RAILS = Object.freeze([0.34, 0.62, PARAPET.highM + 0.06]);
function rail(b: PlaceBuilder, from: Point, to: Point): void {
  const over = ([x, y, z]: Point, up: number): Point => [x, y + up, z];
  strut(b, over(from, -0.2), over(from, 1.02), 0.13, STEEL);
  for (const up of RAILS) strut(b, over(from, up), over(to, up), up > 0.9 ? 0.11 : 0.06, STEEL);
}

function floor(b: PlaceBuilder): void {
  const { from, to, innerM, outerM, openFrom, openTo } = VISTA;
  for (let step = to; step < from; step += 1) {
    const isGate = step >= openTo - 1 && step < openFrom;
    const walkM = step >= openTo - 1 ? outerM : WALK_M;
    ring(b, innerM, walkM, step, ASPHALT);
    if (walkM < outerM) {
      pavement(b, step);
    }
    // The round bed in the middle, with a kerb that is a low wall.
    const [p, q] = [spot(innerM, step), spot(innerM, step + 1)];
    const [ph, qh] = [spot(innerM, step, 0.92), spot(innerM, step + 1, 0.92)];
    b.quad(p, q, qh, ph, STONE);
    b.quad(ph, qh, spot(innerM - 0.4, step + 1, 0.92), spot(innerM - 0.4, step, 0.92), KERB);
    if (!isGate) {
      const [near, far] = [spot(outerM - 0.2, step), spot(outerM - 0.2, step + 1)];
      rail(b, near, far);
      const [low, lowToo] = [spot(outerM, step), spot(outerM, step + 1)];
      skirt(b, low, lowToo);
    }
  }
  for (const step of ENDS) {
    const count = 9;
    const at = (n: number): Point => spot(innerM + ((outerM - 0.2 - innerM) * n) / count, step);
    for (let n = 0; n < count; n += 1) {
      rail(b, at(n), at(n + 1));
      if (step === from) skirt(b, at(n + 1), at(n));
      else skirt(b, at(n), at(n + 1));
    }
    strut(b, at(count), spot(outerM - 0.2, step, 1.02), 0.13, STEEL);
  }
  const line = (near: number, far: number, step: number): void => {
    const [a, z] = [near, far].map((radiusM) => 0.07 / (radiusM * (Math.PI / 36))) as [number, number]; // prettier-ignore
    b.quad(spot(near, step - a, 0.03), spot(far, step - z, 0.03), spot(far, step + z, 0.03), spot(near, step + a, 0.03), LINE); // prettier-ignore
  };
  for (let step = STALLS.from; step <= STALLS.to; step += 1.5) line(STALLS.innerM, STALLS.outerM, step); // prettier-ignore
  for (let step = STALLS.from; step <= STALLS.to; step += 3) line(innerM + 0.6, innerM + 6, step);
}

/** The big pine in the middle of it, and the flag that shows how it blows out here. */
function bed(b: PlaceBuilder): void {
  const { x, z } = { x: LOOP.x, z: VISTA.z };
  const y = vistaY(0) + 0.5;
  b.tin(x, y - 0.6, z, VISTA.innerM - 0.35, VISTA.innerM - 0.35, 0.6, LAWN, { sides: 24, top: LAWN }); // prettier-ignore
  strut(b, [x - 2, y - 0.5, z + 1], [x - 0.6, y + 5.4, z + 0.4], 0.8, BARK);
  strut(b, [x - 0.9, y + 4, z + 0.5], [x + 1.9, y + 7, z - 0.8], 0.45, BARK, 3);
  ball(b, x - 1.3, y + 7.4, z + 0.5, [4.6, 1.7, 3.9], LEAVES[0] ?? BARK, 8, 4);
  ball(b, x + 2.2, y + 8.4, z - 0.9, [3.5, 1.4, 3.2], LEAVES[2] ?? BARK, 7, 4);
  ball(b, x - 3.6, y + 5.7, z - 1, [2.4, 1, 2.1], LEAVES[1] ?? BARK, 6, 4);
  for (let n = 0; n < 14; n += 1) {
    const [turn, out] = [(n / 14) * Math.PI * 2, 6.4 + chance(n, 1) * 2.6];
    const wears = paint([0xe58a3a, 0xd9535a, 0xf0c64a][n % 3] ?? 0xe58a3a);
    const [fx, fz] = [x + Math.sin(turn) * out, z + Math.cos(turn) * out];
    ball(b, fx, y + 0.2, fz, [0.8, 0.45, 0.8], n % 2 === 0 ? wears : (LEAVES[3] ?? wears), 5, 3);
  }
}

function eyepiece(b: PlaceBuilder, isTaken: boolean): void {
  b.tin(0, 0, 0, 0.2, 0.09, 0.2, STEEL, { sides: 8 });
  strut(b, [0, 0.1, 0], [0, 1.25, 0], 0.13, STEEL);
  ball(b, 0, 1.45, 0, [0.21, 0.24, 0.3], TEAL, 8, 5);
  for (const side of [-0.1, 0.1]) strut(b, [side, 1.47, -0.42], [side, 1.47, 0.42], 0.13, DARK);
  if (!isTaken) return;
  // Somebody has a better view than you, and does not mean to move.
  ball(b, 0, 1.86, -0.02, [0.11, 0.12, 0.24], WHITE, 6, 4);
  ball(b, 0, 2.03, 0.14, [0.08, 0.085, 0.1], WHITE, 6, 4);
  b.triangle([-0.03, 2.02, 0.22], [0.03, 2.02, 0.22], [0, 2, 0.36], ORANGE);
  b.quad([-0.12, 1.9, -0.32], [0.12, 1.9, -0.32], [0.1, 1.97, 0.02], [-0.1, 1.97, 0.02], STONE);
  for (const side of [-0.05, 0.05]) strut(b, [side, 1.68, 0], [side, 1.8, 0], 0.025, ORANGE, 3);
}

function bench(b: PlaceBuilder): void {
  for (const side of [-0.85, 0.85]) b.box(side, 0, 0, 0.12, 0.42, 0.5, STEEL);
  for (const out of [-0.18, 0, 0.18]) b.box(0, 0.42, out, 2.1, 0.06, 0.15, RUST);
  // Its back is behind whoever looks at the bay.
  for (const up of [0.6, 0.76]) b.box(0, up, -0.28, 2.1, 0.12, 0.05, RUST);
}

/** A table under glass with the skyline cut into it. */
function board(b: PlaceBuilder): void {
  for (const side of [-0.9, 0.9]) b.box(side, 0, 0, 0.12, 0.9, 0.12, STEEL);
  b.quad([1.2, 0.88, -0.2], [-1.2, 0.88, -0.2], [-1.2, 1.12, 0.18], [1.2, 1.12, 0.18], TEAL);
  b.box(0, 0.8, 0, 2.4, 0.08, 0.3, STEEL);
  const heights = [2, 3, 2, 5, 3, 4, 9, 4, 3, 6, 2, 3, 1];
  heights.forEach((high, n) => {
    const x = 1 - (n / (heights.length - 1)) * 2;
    const [low, top] = [0.12, 0.12 + high * 0.07];
    const on = (at: number, t: number): Point => [at, 0.888 + 0.24 * t, -0.2 + 0.38 * t];
    b.quad(on(x + 0.07, low), on(x - 0.07, low), on(x - (high > 8 ? 0.01 : 0.07), top), on(x + (high > 8 ? 0.01 : 0.07), top), WHITE); // prettier-ignore
  });
}

function lamp(b: PlaceBuilder): void {
  b.tin(0, 0, 0, 0.2, 0.12, 0.5, STEEL, { sides: 6 });
  strut(b, [0, 0.4, 0], [0, 4.7, 0], 0.13, STEEL);
  b.tin(0, 5.02, 0, 0.36, 0.05, 0.24, STEEL, { sides: 6 });
  b.shining(() => {
    ball(b, 0, 4.85, 0, [0.25, 0.27, 0.25], { hex: GLOW }, 6, 4);
  });
}

/** Coffee and warm pretzels, shut whenever anybody wants one. */
function cart(b: PlaceBuilder): void {
  b.box(0, 0.45, 0, 2.2, 0.75, 1, TEAL);
  b.box(0, 1.2, 0, 2.3, 0.07, 1.15, WHITE);
  for (const side of [-0.7, 0.7]) {
    for (const deep of [-0.5, 0.5]) strut(b, [side, 0.3, deep - 0.04], [side, 0.3, deep + 0.04], 0.5, DARK); // prettier-ignore
  }
  for (const side of [-1, 1]) strut(b, [side, 1.2, 0], [side, 2.2, 0], 0.05, STEEL, 3);
  for (let n = 0; n < 6; n += 1) {
    const [x0, x1] = [-1.3 + n * 0.433, -1.3 + (n + 1) * 0.433];
    const wears = n % 2 === 0 ? ORANGE : WHITE;
    b.quad([x0, 2.12, 0.8], [x1, 2.12, 0.8], [x1, 2.42, 0], [x0, 2.42, 0], wears);
    b.quad([x1, 2.12, -0.8], [x0, 2.12, -0.8], [x0, 2.42, 0], [x1, 2.42, 0], wears);
  }
  ball(b, 0.6, 1.42, 0.1, [0.17, 0.2, 0.17], YELLOW, 6, 4);
}

function furnish(b: PlaceBuilder): void {
  const draw: Readonly<Record<Standing['is'], (at: Standing) => void>> = {
    bench: () => bench(b),
    eyepiece: (at) => eyepiece(b, at === STANDING.find(({ is }) => is === 'eyepiece')),
    board: () => board(b),
    lamp: () => lamp(b),
    cart: () => cart(b),
  };
  for (const at of STANDING) b.at(at.x, at.y, at.z, at.yawRad, () => draw[at.is](at));
}

/** In the middle of the loop: the bird that owns the island, in bronze. */
function gull(b: PlaceBuilder): void {
  const x = LOOP.midX;
  const y = (hillAt(x, 0) ?? TUNNEL.y) - 0.4;
  b.at(x, y, 0, -Math.PI / 2, () => {
    lathe(b, 0, 0, 0, [[4.6, 0], [4.6, 0.8], [3.4, 0.8], [3.2, 1.6], [1.9, 1.6], [1.6, 5]], STONE, 10); // prettier-ignore
    b.tin(0, 5, 0, 1.6, 1.9, 0.5, STONE, { sides: 10 });
    for (const side of [-0.5, 0.5]) {
      strut(b, [side, 5.4, 0.1], [side, 7.3, 0], 0.22, BRONZE);
      b.box(side, 5.5, 0.35, 0.5, 0.12, 0.9, BRONZE);
    }
    ball(b, 0, 8.4, -0.2, [1.25, 1.35, 2.5], BRONZE, 10, 7);
    ball(b, 0, 10.3, 1.7, [0.85, 0.9, 1], BRONZE, 9, 6);
    strut(b, [0, 9, 1.1], [0, 10.3, 1.6], 1.2, BRONZE);
    b.tin(0, 10.1, 2.5, 0, 0, 0.1, YELLOW, { sides: 3 });
    strut(b, [0, 10.3, 2.4], [0, 10.05, 3.6], 0.34, YELLOW);
    strut(b, [0, 8.7, -2.2], [0, 8.9, -4], 0.9, BRONZE);
    for (const side of [-1, 1]) {
      ball(b, side * 0.42, 10.55, 2.42, [0.14, 0.14, 0.14], DARK, 5, 3);
      ball(b, side * 1.15, 8.6, -0.7, [0.35, 0.85, 2.3], paint(0x5f7d6c), 7, 5);
    }
  });
}

// -- The tunnel ----------------------------------------------------------------------------------

const BORE: Arch = Object.freeze({ wall: 60, top: 19, wide: 23, spring: 5.5, rise: 7.5, deep: TUNNEL.endX - TUNNEL.mouthX, steps: 12 }); // prettier-ignore

function cone(b: PlaceBuilder, x: number, z: number): void {
  b.box(x, 0, z, 0.46, 0.05, 0.46, ORANGE);
  b.tin(x, 0.05, z, 0.17, 0.11, 0.3, ORANGE, { sides: 6, top: null });
  b.tin(x, 0.35, z, 0.11, 0.075, 0.16, WHITE, { sides: 6, top: null });
  b.tin(x, 0.51, z, 0.075, 0.03, 0.22, ORANGE, { sides: 6 });
}

/** Two striped planks on legs, with a lamp at either end. */
function barrier(b: PlaceBuilder, x: number, z: number): void {
  for (const side of [-1.35, 1.35]) {
    strut(b, [x + side, 0, z - 0.4], [x + side, 1.62, z], 0.09, WHITE, 3);
    strut(b, [x + side, 0, z + 0.4], [x + side, 1.62, z], 0.09, WHITE, 3);
    b.shining(() => {
      ball(b, x + side, 1.78, z, [0.13, 0.14, 0.13], { hex: 0xffb03a }, 5, 3);
    });
  }
  for (const up of [0.85, 1.35]) {
    for (let n = 0; n < 6; n += 1) {
      const [x0, x1] = [x - 1.6 + n * 0.533, x - 1.6 + (n + 1) * 0.533];
      const slant = n === 5 ? 0 : 0.18;
      const from = n === 0 ? 0 : 0.18;
      const wears = n % 2 === 0 ? ORANGE : WHITE;
      b.quad([x0, up - 0.15, z + 0.06], [x1, up - 0.15, z + 0.06], [x1 + slant, up + 0.15, z + 0.06], [x0 + from, up + 0.15, z + 0.06], wears); // prettier-ignore
    }
    b.quad([x + 1.6, up - 0.15, z + 0.03], [x - 1.6, up - 0.15, z + 0.03], [x - 1.6, up + 0.15, z + 0.03], [x + 1.6, up + 0.15, z + 0.03], WHITE); // prettier-ignore
  }
}

/** Asleep with its shovel on the ground. */
function digger(b: PlaceBuilder): void {
  for (const side of [-1.15, 1.15]) {
    b.box(side, 0, 0, 0.6, 0.85, 3.9, DARK);
  }
  b.box(0, 0.8, 0, 2, 0.3, 2, DARK);
  b.box(0, 1.1, -0.7, 2.7, 1.25, 2.7, YELLOW);
  b.box(-0.75, 1.1, 1.1, 1.1, 1.9, 1.5, YELLOW);
  b.quad([-1.2, 1.9, 1.87], [-0.3, 1.9, 1.87], [-0.3, 2.85, 1.87], [-1.2, 2.85, 1.87], GLASS);
  b.quad([-0.18, 1.9, 1.7], [-0.18, 1.9, 0.5], [-0.18, 2.85, 0.5], [-0.18, 2.85, 1.7], GLASS);
  strut(b, [0.6, 1.8, 0.5], [0.6, 4.6, 2.9], 0.5, YELLOW);
  strut(b, [0.6, 4.7, 2.7], [0.6, 1.2, 5], 0.4, YELLOW);
  strut(b, [0.6, 2.2, 1.3], [0.6, 3.9, 2.7], 0.2, STEEL);
  b.box(0.6, 0.1, 5, 1.1, 1.1, 0.9, DARK);
}

function tunnel(b: PlaceBuilder): void {
  // Local +z looks back at the city, and local x to the south.
  b.at(TUNNEL.mouthX, TUNNEL.y, 0, -Math.PI / 2, () => {
    archedWall(b, BORE, STONE, paint(0x8d877b), { paint: KERB, wide: 1.2, out: 0.35 });
    const [half, back] = [BORE.wide / 2, -BORE.deep];
    const steps = 12;
    for (let n = 0; n < steps; n += 1) {
      const [[x0, y0], [x1, y1]] = [archPoint(BORE, n / steps), archPoint(BORE, (n + 1) / steps)];
      b.quad([x0, 0, back], [x1, 0, back], [x1, y1, back], [x0, y0, back], DARK);
    }
    b.quad([-half, -0.04, 18], [half, -0.04, 18], [half, -0.04, back], [-half, -0.04, back], ASPHALT); // prettier-ignore
    // Its front stands on the slope at both sides, and has a lid as far as the hill behind it.
    b.quad([-30, -8, 0], [-half, -8, 0], [-half, 0, 0], [-30, 0, 0], STONE);
    b.quad([half, -8, 0], [30, -8, 0], [30, 0, 0], [half, 0, 0], STONE);
    b.box(0, BORE.top, -3.6, 60.8, 1.1, 8.4, KERB);
    for (const side of [-1, 1]) {
      b.box(side * 15.4, 0, 0.5, 3.4, BORE.top - 1.6, 1.4, STONE);
      b.box(side * 15.4, BORE.top - 1.6, 0.6, 4, 0.8, 1.8, KERB);
      b.quad([side * 30, -8, side > 0 ? 0 : -8], [side * 30, -8, side > 0 ? -8 : 0], [side * 30, BORE.top, side > 0 ? -8 : 0], [side * 30, BORE.top, side > 0 ? 0 : -8], STONE); // prettier-ignore
    }
    for (const [x, z] of [[-7.6, 9.5], [-3.8, 9.2], [0, 9.6], [3.8, 9.2], [7.6, 9.5]] as const) barrier(b, x, z); // prettier-ignore
    for (const x of [-9.6, -5.7, -1.9, 1.9, 5.7, 9.6]) cone(b, x, 11.2 + chance(x, 2) * 0.7);
    // One has had enough.
    b.at(3, 0.18, 13.1, 0.7, () => {
      strut(b, [0, 0, 0], [0.62, 0.02, 0], 0.27, ORANGE);
    });
    b.at(4.6, 0, 1.5, 0.5, () => digger(b));
    b.tin(-5.6, -0.1, -1.5, 3.6, 0.4, 2.3, EARTH, { sides: 9 });
    b.tin(-2.6, -0.1, 0.8, 1.8, 0.2, 1.1, paint(0x8b7459), { sides: 7 });
    // The convenience of the workers, and the chair of the one who watches it all day.
    b.box(-9.6, 0, 3.4, 1.15, 2.3, 1.15, TEAL);
    b.box(-9.6, 2.3, 3.4, 1.25, 0.14, 1.25, WHITE);
    b.quad([-10, 0.15, 3.99], [-9.2, 0.15, 3.99], [-9.2, 2.1, 3.99], [-10, 2.1, 3.99], WHITE);
    b.box(-7.4, 0.42, 6.2, 0.5, 0.05, 0.5, ORANGE);
    b.box(-7.4, 0.47, 5.95, 0.5, 0.55, 0.05, ORANGE);
    for (const [x, z] of [[-7.6, 6], [-7.2, 6], [-7.6, 6.4], [-7.2, 6.4]] as const) strut(b, [x, 0, z], [x, 0.44, z], 0.04, WHITE, 3); // prettier-ignore
    b.box(-6.6, 0, 6.2, 0.55, 0.42, 0.4, paint(0x3c7fb1));
    b.box(-6.6, 0.42, 6.2, 0.58, 0.08, 0.43, WHITE);
    // A chain of bulbs along the roof, as far as anybody has got.
    for (let n = 0; n < 5; n += 1) {
      const z = -1.5 - n * 3.6;
      strut(b, [0, BORE.spring + BORE.rise, z], [0, BORE.spring + BORE.rise - 1.1, z], 0.05, DARK, 3); // prettier-ignore
      b.shining(() => {
        ball(b, 0, BORE.spring + BORE.rise - 1.3, z, [0.26, 0.3, 0.26], { hex: GLOW }, 5, 4);
      });
    }
    for (const side of [-10.2, 10.2]) {
      strut(b, [side, 0, 7.4], [side, 3.3, 7.4], 0.12, STEEL, 3);
      b.box(side, 3.3, 7.4, 0.9, 0.5, 0.25, DARK);
      b.shining(() => {
        b.quad([side + 0.4, 3.35, 7.26], [side - 0.4, 3.35, 7.26], [side - 0.4, 3.75, 7.26], [side + 0.4, 3.75, 7.26], { hex: 0xfff3d2 }); // prettier-ignore
      });
    }
  });
}

export interface Island {
  readonly mesh: Mesh;
  /** The city seen from this far off, and how bright a lamp has to be painted now. */
  step(x: number, z: number, boost: number): void;
  dispose(): void;
}

export function* yerbaBuena(host: WorldHost): Building<Island> {
  const b = new PlaceBuilder();
  const heights = yield* layHill();
  const turned = (build: () => void): void => {
    b.at(0, 0, 0, BRIDGE.yawRad, build);
  };
  for (let k = 0; k + 1 < NET.zs.length; k += 1) {
    turned(() => {
      hillRow(b, heights, k);
    });
    if (k % 6 === 5) yield;
  }
  const [low, high] = [NET.zs[0] ?? 0, NET.zs.at(-1) ?? 0];
  for (let z = low; z < high; z += TREES_APART_M * 5) {
    turned(() => {
      wood(b, z, Math.min(high, z + TREES_APART_M * 5 - 0.01));
    });
    yield;
  }
  for (const part of [walls, floor, bed, furnish, gull, tunnel]) {
    turned(() => {
      part(b);
    });
    yield;
  }
  const built = b.finish();
  const mesh = meshOf(host, 'sight-yerba-buena', built.body, BRIDGE.at);
  let shown = 0;
  return {
    mesh,
    step(x, z, boost): void {
      mesh.visible = isIslandNear(x, z);
      if (Math.abs(shown - boost) < 0.04) return;
      shown = boost;
      built.light(boost);
    },
    dispose(): void {
      built.body.dispose();
    },
  };
}

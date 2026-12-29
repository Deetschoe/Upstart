/**
 * The hall over the Sutro Baths: iron arches, glass, planks round seven tanks, slides, tiers up the
 * hill with their audience, palms, and at the north end a house front with a clock. Everything is
 * built from the ground up, because in that order it comes out of the fog.
 */

import { BufferAttribute, BufferGeometry } from 'three';

import type { Point, Steel } from '../bridge/steel.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import {
  BAND,
  BAYS,
  BAY_M,
  BOARD,
  DOOR,
  FLIGHTS,
  LOBBY,
  RISE_M,
  ROWS,
  SLIDES,
  SPRING_Y,
  TANKS,
  TIERS,
  TRAPEZE,
  isTank,
  onSlide,
  tankEdges,
  tierY,
} from './baths-plan.js';
import { BATHS, HEADLAND } from './coast-plan.js';
import { block, wallPiece } from './masonry.js';
import { blend, chance, mix, shade } from './part.js';

const { deckY, bottomY, waterY, hall } = BATHS;
const IRON = 0x3f7257;
const WHITE = 0xf6f3e8;
const CREAM = 0xefe2c0;
const PLANK = 0xc98a5a;
const TILE = 0xb8c9bd;
const WAINSCOT = 0x4f7f68;
const WOOD = 0x9a6a42;
const BRICK = 0xa3523a;
const BRASS = 0xd6a63e;

type Paint = (x: number, z: number) => number;
type Test = (x: number, z: number) => boolean;

/** A floor in pieces of the given cuts, without those a test takes out. */
function floor(steel: Steel, xs: readonly number[], zs: readonly number[], y: number, isThere: Test, ink: Paint): void {
  for (let i = 1; i < xs.length; i += 1) {
    for (let j = 1; j < zs.length; j += 1) {
      const [x0, x1, z0, z1] = [xs[i - 1]!, xs[i]!, zs[j - 1]!, zs[j]!];
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
      if (!isThere(x, z)) continue;
      steel.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], ink(x, z));
    }
  }
} // prettier-ignore

const cuts = (from: number, to: number, most: number, also: readonly number[]): number[] => {
  const all = [from, ...also.filter((at) => at > from && at < to), to].sort((a, b) => a - b);
  return all.flatMap((at, n) => {
    const before = all[n - 1];
    if (before === undefined) return [at];
    if (at - before < 0.01) return [];
    const parts = Math.ceil((at - before) / most);
    return Array.from({ length: parts }, (_, k) => mix(before, at, (k + 1) / parts));
  });
};

/** Upright and level bars in front of the glass, between two places on the ground. */
function panes(steel: Steel, a: readonly [number, number], b: readonly [number, number], y0: number, topAt: (t: number) => number, apart: number, levels: number): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const count = Math.round(long / apart);
  const at = (t: number, y: number): Point => [mix(a[0], b[0], t), y, mix(a[1], b[1], t)];
  for (let n = 0; n <= count; n += 1) steel.bar(at(n / count, y0), at(n / count, topAt(n / count)), n % 5 === 0 ? 0.3 : 0.12, WHITE, 3); // prettier-ignore
  for (let k = 0; k <= levels; k += 1) {
    const y = mix(y0, SPRING_Y, k / levels);
    steel.bar(at(0, y), at(1, y), k === 0 || k === levels ? 0.34 : 0.12, WHITE, 3);
  }
} // prettier-ignore

function railing(steel: Steel, from: Point, to: Point): void {
  const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const count = Math.max(1, Math.round(long / 3.2));
  for (let n = 0; n <= count; n += 1) {
    const [x, y, z] = [mix(from[0], to[0], n / count), mix(from[1], to[1], n / count), mix(from[2], to[2], n / count)]; // prettier-ignore
    steel.bar([x, y, z], [x, y + 1, z], 0.08, WHITE, 3);
  }
  for (const up of [0.55, 1]) steel.bar([from[0], from[1] + up, from[2]], [to[0], to[1] + up, to[2]], 0.07, WHITE, 3); // prettier-ignore
}

function palm(steel: Steel, x: number, y: number, z: number, seed: number): void {
  steel.bar([x, y, z], [x, y + 0.6, z], 0.6, 0x8b4a2f, 6);
  steel.bar([x, y + 0.6, z], [x, y + 1.9, z], 0.16, 0x7a6248, 4);
  for (let n = 0; n < 8; n += 1) {
    const a = (n / 8) * 6.283 + seed;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = 1 + chance(seed + n) * 0.5;
    const top: Point = [x, y + 1.85, z];
    const mid = (side: number): Point => [x + c * long * 0.6 - s * side, y + 2.35, z + s * long * 0.6 + c * side]; // prettier-ignore
    const tip: Point = [x + c * long * 1.25, y + 1.65, z + s * long * 1.25];
    const ink = shade(0x3f7a3f, 0.8 + 0.4 * chance(n + seed * 3));
    steel.quad(top, mid(0.22), tip, mid(-0.22), ink);
    steel.quad(top, mid(-0.22), tip, mid(0.22), shade(ink, 0.75));
  }
}

/** Somebody in his Sunday clothes, seated, simple because there are many. */
function guest(steel: Steel, x: number, y: number, z: number, seed: number): void {
  const isLady = chance(seed) < 0.45;
  const coat = isLady
    ? [0xe9dcc6, 0x9c5a6a, 0x5f7fa0, 0xf4efe4][Math.floor(chance(seed + 1) * 4)]!
    : [0x2a2c33, 0x4a3b32, 0x39424d][Math.floor(chance(seed + 1) * 3)]!;
  steel.bar([x, y + 0.42, z], [x + 0.05, y + 1, z], isLady ? 0.36 : 0.42, coat, 5, 0.3);
  steel.bar([x - 0.42, y + 0.46, z], [x, y + 0.5, z], 0.36, isLady ? coat : shade(coat, 0.8), 4, 0.2); // prettier-ignore
  steel.bar([x - 0.42, y, z], [x - 0.42, y + 0.5, z], 0.24, shade(coat, 0.75), 4);
  steel.bar([x + 0.03, y + 1, z], [x + 0.03, y + 1.28, z], 0.21, 0xe2b48f, 5);
  const straw = isLady ? 0xf3e3b0 : chance(seed + 5) < 0.5 ? 0xe6cf8e : 0x1f2024;
  const brim = Array.from({ length: 6 }, (_, n): Point => {
    const a = -(n / 6) * 6.283;
    const r = isLady ? 0.29 : 0.21;
    return [x + 0.03 + Math.cos(a) * r, y + 1.25, z + Math.sin(a) * r];
  });
  steel.lid(brim, straw);
  steel.lid([...brim].reverse(), shade(straw, 0.6));
  steel.walls(brim.map(([px, py, pz]): Point => [mix(x, px, 0.55), py, mix(z, pz, 0.55)]), brim.map(([px, py, pz]): Point => [mix(x, px, 0.48), py + 0.16, mix(z, pz, 0.48)]), straw); // prettier-ignore
  steel.lid(brim.map(([px, py, pz]): Point => [mix(x, px, 0.48), py + 0.16, mix(z, pz, 0.48)]), straw); // prettier-ignore
}

function buildSlides(steel: Steel): void {
  for (const one of SLIDES) {
    const { x, z, dx, dz, high } = one;
    const [sx, sz] = [-dz, dx];
    const wide = 0.42;
    const top = deckY + high;
    const at = (along: number, side: number, y: number): Point => [x + dx * along + sx * side, y, z + dz * along + sz * side]; // prettier-ignore
    for (const s of [-1, 1]) {
      steel.bar(at(0, s * wide, deckY), at(0.75, s * wide, top + 1), 0.09, WHITE, 4);
      steel.bar(at(1.4, s * wide, deckY), at(1.4, s * wide, top + 0.9), 0.12, WHITE, 4);
      steel.bar(at(0.75, s * wide, top + 0.9), at(1.4, s * wide, top + 0.9), 0.07, WHITE, 3);
    }
    for (let k = 1; k < high / 0.42; k += 1) {
      const t = (k * 0.42) / high;
      steel.bar(at(t * 0.7, -wide, deckY + t * high), at(t * 0.7, wide, deckY + t * high), 0.055, WHITE, 3); // prettier-ignore
    }
    const PARTS = 9;
    for (let k = 0; k < PARTS; k += 1) {
      const [p, q] = [onSlide(one, k / PARTS), onSlide(one, (k + 1) / PARTS)];
      const edge = ([px, py, pz]: Point, side: number, up: number): Point => [px + sx * side, py + up, pz + sz * side]; // prettier-ignore
      const ink = shade(0xe9ecea, k % 2 === 0 ? 1 : 0.95);
      steel.quad(edge(p, -wide, 0), edge(p, wide, 0), edge(q, wide, 0), edge(q, -wide, 0), ink);
      steel.quad(edge(p, wide, -0.08), edge(p, -wide, -0.08), edge(q, -wide, -0.08), edge(q, wide, -0.08), shade(ink, 0.7)); // prettier-ignore
      for (const s of [-1, 1]) steel.bar(edge(p, s * wide, 0.12), edge(q, s * wide, 0.12), 0.08, 0xd0573d, 4, 0.3); // prettier-ignore
      if (k > 0 && k % 3 === 0) for (const s of [-1, 1]) steel.bar(edge([p[0], bottomY, p[2]], s * wide, 0), edge(p, s * wide, 0), 0.1, WHITE, 3); // prettier-ignore
    }
  }
}

/** The house front at the north end: an arch with palms in it, a clock, a balcony and dormers. */
function houseFront(steel: Steel): void {
  const [x0, x1, z, back] = [-8327, -8301, -199.4, -203.6];
  const y = deckY;
  block(steel, [x0, y, back], [x1, y + 9, z], CREAM, shade(CREAM, 0.9));
  const mid = (x0 + x1) / 2;
  const flat = (x: number, w: number, y0: number, y1: number, hex: number, out = 0.04): void =>
    steel.quad([x - w / 2, y0, z + out], [x + w / 2, y0, z + out], [x + w / 2, y1, z + out], [x - w / 2, y1, z + out], hex); // prettier-ignore
  const arch = (x: number, w: number, high: number, hex: number, out: number): void => {
    flat(x, w, y, y + high - w / 2, hex, out);
    const ring = Array.from({ length: 9 }, (_, n): Point => {
      const a = (n / 8) * Math.PI;
      return [x + (Math.cos(a) * w) / 2, y + high - w / 2 + (Math.sin(a) * w) / 2, z + out];
    });
    for (let n = 1; n < ring.length; n += 1) steel.tri([x, y + high - w / 2, z + out], ring[n - 1]!, ring[n]!, hex); // prettier-ignore
  };
  arch(mid, 6.4, 6.3, WHITE, 0.03);
  arch(mid, 5.6, 5.9, 0x2f4a40, 0.06);
  for (const s of [-1, 1]) {
    arch(mid + s * 7.4, 3.2, 4.2, WHITE, 0.03);
    arch(mid + s * 7.4, 2.6, 3.9, 0x33483f, 0.06);
    for (const x of [6, 9]) flat(mid + s * x, 1.3, y + 5.8, y + 7.8, 0x6f8f97);
  }
  steel.bar([x0, y + 5.2, z + 0.35], [x1, y + 5.2, z + 0.35], 0.7, WHITE, 4, 0.18);
  railing(steel, [x0, y + 5.3, z + 0.6], [mid - 3.4, y + 5.3, z + 0.6]);
  railing(steel, [mid + 3.4, y + 5.3, z + 0.6], [x1, y + 5.3, z + 0.6]);
  // The clock, at the time the doors opened.
  const face = Array.from({ length: 14 }, (_, n): Point => {
    const a = (n / 14) * 6.283;
    return [mid + Math.cos(a) * 0.95, y + 7.8 + Math.sin(a) * 0.95, z + 0.1];
  });
  steel.lid(face, 0xfffdf4);
  steel.bar([mid, y + 7.8, z + 0.14], [mid, y + 8.5, z + 0.14], 0.08, 0x23262b, 3);
  steel.bar([mid, y + 7.8, z + 0.14], [mid - 0.4, y + 8.05, z + 0.14], 0.1, 0x23262b, 3);
  // A roof with three windows in it.
  const ridge = y + 12;
  steel.quad([x0 - 0.4, y + 9, z + 0.7], [x1 + 0.4, y + 9, z + 0.7], [x1 - 2, ridge, back], [x0 + 2, ridge, back], 0x8f4a3a); // prettier-ignore
  for (const s of [-1, 0, 1]) {
    const x = mid + s * 7.5;
    block(steel, [x - 1.1, y + 9.2, z - 2], [x + 1.1, y + 11, z], CREAM);
    flat(x, 1.3, y + 9.5, y + 10.7, 0x6f8f97);
    steel.tri([x - 1.4, y + 11, z + 0.1], [x + 1.4, y + 11, z + 0.1], [x, y + 12.1, z + 0.1], CREAM); // prettier-ignore
    steel.quad([x, y + 12.1, z + 0.1], [x + 1.4, y + 11, z + 0.1], [x + 1.4, y + 11, z - 2.6], [x, y + 12.1, z - 2.6], 0x8f4a3a); // prettier-ignore
    steel.quad([x - 1.4, y + 11, z + 0.1], [x, y + 12.1, z + 0.1], [x, y + 12.1, z - 2.6], [x - 1.4, y + 11, z - 2.6], 0x8f4a3a); // prettier-ignore
  }
  for (const s of [-1, 1]) {
    palm(steel, mid + s * 2, y, z + 1, 3 + s);
    palm(steel, mid + s * 4.6, y, z + 1.2, 8 + s);
  }
}

/** Where the band plays: a round floor with a roof like a parasol. */
function bandstand(steel: Steel): void {
  const { x, z, r } = BAND;
  const ring = (at: number, y: number): Point[] =>
    Array.from({ length: 8 }, (_, n) => {
      const a = -((n + 0.5) / 8) * 6.283;
      return [x + Math.cos(a) * at, y, z + Math.sin(a) * at];
    });
  steel.walls(ring(r, deckY), ring(r, deckY + 0.7), 0xe9dcc0);
  steel.lid(ring(r, deckY + 0.7), WOOD);
  const [low, high] = [ring(r + 0.5, deckY + 3.9), ring(r * 0.35, deckY + 5.2)];
  for (const [n, p] of ring(r - 0.2, deckY + 0.7).entries()) {
    steel.bar(p, [p[0], deckY + 3.95, p[2]], 0.13, WHITE, 4);
    const q = ring(r - 0.2, deckY + 1.5)[(n + 1) % 8]!;
    if (n !== 4) steel.bar([p[0], deckY + 1.5, p[2]], q, 0.07, WHITE, 3);
  }
  steel.walls(low, high, low.map((_, n) => (n % 2 === 0 ? 0xc6483a : 0xf4ead2))); // prettier-ignore
  steel.walls([...low].reverse(), [...high].reverse(), low.map((_, n) => (n % 2 === 0 ? 0xa03a30 : 0xd8cfba))); // prettier-ignore
  steel.lid(high, 0xc6483a);
  steel.bar([x, deckY + 5.2, z], [x, deckY + 6.2, z], 0.12, BRASS, 4);
}

/** One arch of the roof with its chords, and the brackets on its columns. */
function frame(steel: Steel, z: number, isEnd: boolean): void {
  for (let row = 1; row < ROWS.length; row += 1) {
    const [x0, x1] = [ROWS[row - 1]!, ROWS[row]!];
    const PARTS = 8;
    const at = (n: number, drop: number): Point => [
      mix(x0, x1, n / PARTS),
      archY(n / PARTS) - drop,
      z,
    ];
    for (let n = 0; n < PARTS; n += 1) {
      steel.bar(at(n, 0), at(n + 1, 0), 0.26, isEnd ? WHITE : IRON, 3);
      if (isEnd) continue;
      steel.bar(at(n, 1.3), at(n + 1, 1.3), 0.17, IRON, 3);
      if (n > 0) steel.bar(at(n, 0), at(n, 1.3), 0.1, IRON, 3);
      if (n % 2 === 0) steel.bar(at(n, 1.3), at(n + 1, 0), 0.08, IRON, 3);
    }
  }
}
const archY = (t: number): number => SPRING_Y + RISE_M * Math.sin(Math.PI * t) ** 0.72;

/** Windows and a cornice on the side of the hill, the boiler house with its chimney, and flags. */
function outside(steel: Steel): void {
  const { x1, z0, z1 } = hall;
  const wide = 2.2;
  for (let z = z0 + 27; z < z1 - 3; z += 5.2) {
    steel.quad([x1 + 0.24, 12.2, z + wide / 2 + 0.3], [x1 + 0.24, 12.2, z - wide / 2 - 0.3], [x1 + 0.24, 15.7, z - wide / 2 - 0.3], [x1 + 0.24, 15.7, z + wide / 2 + 0.3], WHITE);
    steel.quad([x1 + 0.28, 12.5, z + wide / 2], [x1 + 0.28, 12.5, z - wide / 2], [x1 + 0.28, 15.4, z - wide / 2], [x1 + 0.28, 15.4, z + wide / 2], 0x6f8f97);
    steel.bar([x1 + 0.3, 12.5, z], [x1 + 0.3, 15.4, z], 0.12, WHITE, 3);
  }
  steel.bar([x1 + 0.2, SPRING_Y, z0], [x1 + 0.2, SPRING_Y, z1], 0.7, WHITE, 4, 0.5);
  // The house of the boilers has a tower with a red roof, and its chimney is as high as the hill.
  const [hx, hz, r] = [-8283, -211, 3.4];
  block(steel, [hx - r, 4, hz - r], [hx + r, 23, hz + r], CREAM);
  for (const s of [-1, 1]) steel.quad([hx + s * 1.4 - 0.7, 18.6, hz + r + 0.04], [hx + s * 1.4 + 0.7, 18.6, hz + r + 0.04], [hx + s * 1.4 + 0.7, 21.6, hz + r + 0.04], [hx + s * 1.4 - 0.7, 21.6, hz + r + 0.04], 0x6f8f97);
  const eaves: Point[] = [[hx - r - 0.6, 23, hz + r + 0.6], [hx + r + 0.6, 23, hz + r + 0.6], [hx + r + 0.6, 23, hz - r - 0.6], [hx - r - 0.6, 23, hz - r - 0.6]];
  eaves.forEach((a, n) => {
    steel.tri(a, eaves[(n + 1) % 4]!, [hx, 28.5, hz], shade(0xa8462f, 1 - n * 0.06));
  });
  steel.bar([-8272, 8, -212], [-8272, 36, -212], 2.6, BRICK, 8);
  steel.bar([-8272, 36, -212], [-8272, 37.6, -212], 3.2, shade(BRICK, 0.85), 8);
  for (let row = 1; row < ROWS.length; row += 1) {
    const x = (ROWS[row - 1]! + ROWS[row]!) / 2;
    for (const z of [z0 + 6, z1 - 6]) flag(steel, x, SPRING_Y + RISE_M + 1.8, z);
  }
} // prettier-ignore

/** In a wind from the sea, as there always is one here. */
function flag(steel: Steel, x: number, y: number, z: number): void {
  const top = y + 6;
  steel.bar([x, y, z], [x, top, z], 0.14, WHITE, 4);
  const at = (k: number, up: number): Point => [x + k * 0.85, top - 1.9 + up - k * 0.08, z + Math.sin(k * 1.7) * 0.28]; // prettier-ignore
  for (let k = 0; k < 4; k += 1) {
    for (let stripe = 0; stripe < 5; stripe += 1) {
      const [low, high] = [stripe * 0.38, (stripe + 1) * 0.38];
      const hex = k < 2 && stripe > 1 ? 0x3c4a78 : stripe % 2 === 0 ? 0xc6483a : 0xf6f0e0;
      steel.quad(at(k, low), at(k + 1, low), at(k + 1, high), at(k, high), hex);
      steel.quad(at(k + 1, low), at(k, low), at(k, high), at(k + 1, high), shade(hex, 0.85));
    }
  }
}

/** How much of the light of the lamps gets to a place under the roof. */
function lampLight(x: number, y: number, z: number): number {
  if (x < hall.x0 || x > hall.x1 || z < hall.z0 || z > hall.z1 || y > SPRING_Y + RISE_M) return 0;
  const bay = (z - hall.z0) / BAY_M;
  const along = (bay - Math.min(BAYS - 1, Math.max(1, Math.round(bay)))) * BAY_M;
  const across = Math.min(...[1, 2].map((row) => Math.abs(x - (ROWS[row - 1]! + ROWS[row]!) / 2)));
  return 0.17 + 0.5 * Math.exp(-(along * along + across * across) / 60);
}
/** The hall, with the evening in it as well. */
export function* litHall(steel: Steel): Building<Blocker[]> {
  const work = buildHall(steel);
  for (;;) {
    const step = steel.lit(lampLight, 0xffc27a, () => work.next());
    if (step.done === true) return step.value;
    yield;
  }
}

/** Two poles with a red band wound round them and a lamp on top. */
const BARBER = Object.freeze([-152, -118]);
function poles(steel: Steel): Blocker[] {
  return BARBER.map((z) => {
    const x = -8305.8;
    steel.bar([x, deckY, z], [x, deckY + 0.5, z], 0.6, WHITE, 6);
    for (let k = 0; k < 9; k += 1) {
      const y = deckY + 0.5 + k * 0.42;
      steel.bar([x, y, z], [x, y + 0.42, z], 0.26, k % 2 === 0 ? 0xc6483a : WHITE, 6);
    }
    steel.lit(() => 1.6, 0xffe2a8, () => {
      steel.bar([x, deckY + 4.3, z], [x, deckY + 4.8, z], 0.46, 0xfff6dc, 6, 0.46, 1.4);
    }); // prettier-ignore
    return { minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3, maxY: deckY + 5 };
  });
}

/** Stops for breath, for it is much: what one bumps into comes back at the end. */
function* buildHall(steel: Steel): Building<Blocker[]> {
  const { x0, z0, x1, z1 } = hall;
  const solids: Blocker[] = tankEdges();
  const wall = (a: readonly [number, number], b: readonly [number, number], foot: number, top: number, hex: number): void => {
    solids.push(wallPiece(steel, a, b, 0.4, foot, [top, top], hex));
  }; // prettier-ignore

  // The deck, and the tiled sides of the tanks under it.
  const north = HEADLAND.z1 - 0.3;
  const xs = cuts(x0, TIERS.x + 7.6, 9, TANKS.flatMap((t) => [t.x0, t.x1]).concat(TIERS.x));
  const zs = cuts(
    north,
    z1,
    3,
    TANKS.flatMap((t) => [t.z0, t.z1]),
  );
  floor(steel, xs, zs, deckY, (x, z) => !isTank(x, z), (_x, z) => shade(PLANK, 0.9 + 0.2 * chance(Math.round(z * 3)))); // prettier-ignore
  for (const [n, tank] of TANKS.entries()) {
    const ring: readonly Point[] = [[tank.x0, 0, tank.z0], [tank.x1, 0, tank.z0], [tank.x1, 0, tank.z1], [tank.x0, 0, tank.z1]]; // prettier-ignore
    ring.forEach(([ax, , az], k) => {
      const [bx, , bz] = ring[(k + 1) % 4]!;
      if (n === 1 && k === 3) return;
      // The long tank and its foot are one water.
      const [from, to] = n === 0 && k === 1 ? [az, -96] : [az, bz];
      steel.quad([ax, bottomY, from], [bx, bottomY, to], [bx, waterY + 0.5, to], [ax, waterY + 0.5, from], TILE); // prettier-ignore
      steel.quad([ax, waterY + 0.5, from], [bx, waterY + 0.5, to], [bx, deckY, to], [ax, deckY, from], WHITE); // prettier-ignore
    });
  }
  for (const { box, high } of FLIGHTS) {
    for (let k = 0; k < 5; k += 1) {
      const [t0, t1] = [k / 5, (k + 1) / 5];
      const y = mix(deckY, bottomY, t1);
      const [a, b] = high === 'x0' ? [mix(box.x0, box.x1, t0), mix(box.x0, box.x1, t1)] : high === 'x1' ? [mix(box.x1, box.x0, t1), mix(box.x1, box.x0, t0)] : [box.x0, box.x1]; // prettier-ignore
      const [c, d] = high === 'z1' ? [mix(box.z1, box.z0, t1), mix(box.z1, box.z0, t0)] : [box.z0, box.z1]; // prettier-ignore
      block(steel, [a, bottomY, c], [b, y + 0.2, d], shade(WHITE, 0.92 - k * 0.04));
    }
  }
  yield;
  // What it stands on over the surf, and the walls of the ground floor.
  steel.quad([x0, -1.2, north], [x0, -1.2, z1], [x0, deckY, z1], [x0, deckY, north], 0x8b8272);
  steel.quad([x0, -1.2, z1], [TIERS.x, -1.2, z1], [TIERS.x, deckY, z1], [x0, deckY, z1], 0x8b8272);
  wall([x0, z0], [x0, z1], deckY, deckY + 1.3, WHITE);
  wall([x0, z1], [TIERS.x, z1], deckY, deckY + 1.3, WHITE);
  wall([x0, z0], [DOOR.x, z0], deckY, deckY + 1.3, WHITE);
  solids.push(
    { minX: x0 - 0.3, maxX: x0 + 0.1, minZ: north, maxZ: z1, maxY: SPRING_Y },
    { minX: x0, maxX: TIERS.x, minZ: z1 - 0.1, maxZ: z1 + 0.3, maxY: SPRING_Y },
    { minX: x0, maxX: DOOR.x, minZ: z0 - 0.3, maxZ: z0 + 0.1, maxY: SPRING_Y },
  );
  // The tunnel has a gate these days.
  block(steel, [-8357, deckY, north - 0.3], [-8350.5, deckY + 2.4, north], WOOD);

  yield;
  // The tiers, the walls that hold them, and the way in from the hill.
  for (let k = 0; k <= TIERS.count; k += 1) {
    const x = TIERS.x + k * TIERS.deep;
    const y = deckY + k * TIERS.high;
    const isLast = k === TIERS.count;
    if (!isLast) steel.quad([x, y, TIERS.z0], [x, y, TIERS.z1], [x, y + TIERS.high, TIERS.z1], [x, y + TIERS.high, TIERS.z0], k % 2 === 0 ? WAINSCOT : shade(WAINSCOT, 0.9)); // prettier-ignore
    if (k > 0) {
      const to = isLast ? x1 : x + TIERS.deep;
      floor(steel, [x, to], cuts(TIERS.z0, TIERS.z1, 11, []), y, () => true, (_x, z) => shade(WOOD, 0.95 + 0.12 * chance(z + k))); // prettier-ignore
    }
  }
  floor(steel, [TIERS.x, TIERS.x + TIERS.deep], cuts(TIERS.z0, TIERS.z1, 11, []), deckY + TIERS.high, () => true, () => WOOD); // prettier-ignore
  for (let k = 0; k < TIERS.count * 2; k += 1) {
    const x = TIERS.x + (k * TIERS.deep) / 2;
    const y = deckY + ((k + 1) * TIERS.high) / 2;
    block(steel, [x, y - TIERS.high, TIERS.aisle - 1.1], [x + TIERS.deep / 2, y + 0.02, TIERS.aisle + 1.1], 0xc24a3c); // prettier-ignore
  }
  railing(steel, [TIERS.x + 16.6, tierY(TIERS.x + 16.8), TIERS.z0], [TIERS.x + 16.6, tierY(TIERS.x + 16.8), TIERS.aisle - 2]); // prettier-ignore
  railing(steel, [TIERS.x + 16.6, tierY(TIERS.x + 16.8), TIERS.aisle + 2], [TIERS.x + 16.6, tierY(TIERS.x + 16.8), TIERS.z1]); // prettier-ignore
  wall([DOOR.x, z0], [DOOR.x, DOOR.z0], deckY - 1, SPRING_Y, CREAM);
  wall([DOOR.x, DOOR.z1], [DOOR.x, TIERS.z0], deckY - 1, SPRING_Y, CREAM);
  steel.bar([DOOR.x, 8.6, DOOR.z0], [DOOR.x, 8.6, DOOR.z1], 0.4, WHITE, 4, 0.5);
  steel.quad([DOOR.x, 8.6, DOOR.z0], [DOOR.x, 8.6, DOOR.z1], [DOOR.x, SPRING_Y, DOOR.z1], [DOOR.x, SPRING_Y, DOOR.z0], CREAM); // prettier-ignore
  steel.quad([DOOR.x, 8.6, DOOR.z1], [DOOR.x, 8.6, DOOR.z0], [DOOR.x, SPRING_Y, DOOR.z0], [DOOR.x, SPRING_Y, DOOR.z1], CREAM); // prettier-ignore
  wall([DOOR.x, TIERS.z0], [x1, TIERS.z0], deckY, SPRING_Y, CREAM);
  wall([TIERS.x, TIERS.z1], [x1, TIERS.z1], deckY, SPRING_Y, CREAM);
  wall([TIERS.x, TIERS.z1], [TIERS.x, z1], deckY, SPRING_Y, CREAM);
  wall([x1, z0], [x1, LOBBY.z0], 9, SPRING_Y, CREAM);
  wall([x1, LOBBY.z1], [x1, z1], 9, SPRING_Y, CREAM);
  wall([DOOR.x, z0], [x1, z0], 4, SPRING_Y, CREAM);
  wall([TIERS.x, z1], [x1, z1], 2, SPRING_Y, CREAM);
  // Over the door to the hill a small porch with a pediment.
  for (const z of [LOBBY.z0, LOBBY.z1]) steel.bar([x1 + 1.6, 12.5, z], [x1 + 1.6, 18, z], 0.5, WHITE, 6); // prettier-ignore
  const [pz, py] = [(LOBBY.z0 + LOBBY.z1) / 2, 18];
  steel.tri([x1 + 2, py, LOBBY.z1 + 0.6], [x1 + 2, py, LOBBY.z0 - 0.6], [x1 + 2, py + 1.8, pz], WHITE); // prettier-ignore
  steel.quad([x1 + 2, py, LOBBY.z0 - 0.6], [x1, py, LOBBY.z0 - 0.6], [x1, py + 1.8, pz], [x1 + 2, py + 1.8, pz], 0x8f4a3a); // prettier-ignore
  steel.quad([x1, py, LOBBY.z1 + 0.6], [x1 + 2, py, LOBBY.z1 + 0.6], [x1 + 2, py + 1.8, pz], [x1, py + 1.8, pz], 0x8f4a3a); // prettier-ignore

  yield;
  houseFront(steel);
  bandstand(steel);
  solids.push(...poles(steel));
  railing(steel, [-8331.7, deckY, -191], [-8331.7, deckY, -166.4]);
  railing(steel, [-8331.7, deckY, -160.4], [-8331.7, deckY, -142]);
  railing(steel, [-8331.7, deckY, -135], [-8331.7, deckY, -120.4]);
  railing(steel, [-8331.7, deckY, -114.6], [-8331.7, deckY, -97]);
  railing(steel, [TIERS.x - 0.5, deckY, -172], [TIERS.x - 0.5, deckY, TIERS.aisle - 2.4]);
  railing(steel, [TIERS.x - 0.5, deckY, TIERS.aisle + 2.4], [TIERS.x - 0.5, deckY, -106]);
  yield;
  buildSlides(steel);
  // The springboard and its platform.
  const by = deckY + BOARD.high;
  for (const [ox, oz] of [[-0.8, 0], [0.8, 0], [-0.8, -2], [0.8, -2]] as const) steel.bar([BOARD.x + ox, deckY, BOARD.z + oz], [BOARD.x + ox, by, BOARD.z + oz], 0.13, WHITE, 4); // prettier-ignore
  block(steel, [BOARD.x - 0.9, by - 0.12, BOARD.z - 2.1], [BOARD.x + 0.9, by, BOARD.z + 0.1], WOOD);
  block(steel, [BOARD.x - 0.24, by, BOARD.z - 1.8], [BOARD.x + 0.24, by + 0.07, BOARD.z + BOARD.out], 0xe2c08a); // prettier-ignore
  for (let k = 1; k < 7; k += 1) steel.bar([BOARD.x - 0.35, deckY + k * 0.38, BOARD.z - 2.6 + k * 0.08], [BOARD.x + 0.35, deckY + k * 0.38, BOARD.z - 2.6 + k * 0.08], 0.06, WHITE, 3); // prettier-ignore
  // Where one swings out from.
  block(steel, [TRAPEZE.from - 1.1, deckY, TRAPEZE.z - 0.9], [TRAPEZE.from + 0.5, deckY + 1.5, TRAPEZE.z + 0.9], WOOD, PLANK); // prettier-ignore
  for (let n = 0; n < 6; n += 1) palm(steel, TIERS.x - 1.8, deckY, -168 + n * 11.5, n * 2.3);
  // A raft for whoever is tired, and a ball.
  block(steel, [-8343.5, waterY - 0.15, -176], [-8340.5, waterY + 0.2, -173], WOOD, PLANK);
  steel.bar([-8319, waterY - 0.1, -90], [-8319, waterY + 0.45, -90], 0.6, 0xd9502f, 6);

  yield;
  // The audience.
  for (let n = 0; n < 78; n += 1) {
    const k = 1 + Math.floor(chance(n * 3.7) * (TIERS.count - 1));
    const z = mix(TIERS.z0 + 1, TIERS.z1 - 1, chance(n * 1.9 + 4));
    if (Math.abs(z - TIERS.aisle) < 2) continue;
    guest(steel, TIERS.x + k * TIERS.deep - 0.45, deckY + k * TIERS.high, z, n * 7);
  }

  yield;
  // Iron, from the columns up to the ridges.
  for (let bay = 0; bay <= BAYS; bay += 1) {
    const z = z0 + bay * BAY_M;
    for (const [n, x] of ROWS.entries()) {
      if (n === 3) continue;
      const foot = isTank(x, z) ? bottomY : deckY;
      steel.bar([x, foot, z], [x, SPRING_Y, z], 0.42, IRON, 6);
      steel.bar([x, foot, z], [x, deckY + 1, z], 0.62, shade(IRON, 0.8), 6);
      if (n > 0) solids.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3, maxY: SPRING_Y }); // prettier-ignore
      for (const s of n === 0 ? [1] : [-1, 1]) steel.bar([x, SPRING_Y - 4, z], [x + s * 3.2, SPRING_Y + 1.2, z], 0.16, IRON, 3); // prettier-ignore
      if (n > 0 && bay > 0 && bay < BAYS) for (const s of [-1, 1]) steel.bar([x, SPRING_Y - 3.4, z], [x, SPRING_Y - 0.1, z + s * 3], 0.13, IRON, 3); // prettier-ignore
    }
    frame(steel, z, bay === 0 || bay === BAYS);
    if (bay % 3 === 2) yield;
  }
  for (let row = 1; row < ROWS.length; row += 1) {
    yield;
    const [a, b] = [ROWS[row - 1]!, ROWS[row]!];
    for (const t of [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) {
      const [x, y] = [mix(a, b, t), archY(t)];
      steel.bar([x, y + 0.05, z0], [x, y + 0.05, z1], t % 1 === 0 ? 0.36 : 0.13, t % 1 === 0 ? WHITE : IRON, 3); // prettier-ignore
    }
    // A lantern along the ridge lets the steam out.
    const mid = (a + b) / 2;
    const top = SPRING_Y + RISE_M;
    for (const s of [-1, 1]) {
      steel.quad([mid + s * 1.4, top - 0.2, s > 0 ? z1 - 4 : z0 + 4], [mid + s * 1.4, top - 0.2, s > 0 ? z0 + 4 : z1 - 4], [mid + s * 1.4, top + 1.2, s > 0 ? z0 + 4 : z1 - 4], [mid + s * 1.4, top + 1.2, s > 0 ? z1 - 4 : z0 + 4], WHITE); // prettier-ignore
      steel.quad([mid + s * 1.8, top + 1.1, s > 0 ? z1 - 3.6 : z0 + 3.6], [mid + s * 1.8, top + 1.1, s > 0 ? z0 + 3.6 : z1 - 3.6], [mid, top + 2, s > 0 ? z0 + 3.6 : z1 - 3.6], [mid, top + 2, s > 0 ? z1 - 3.6 : z0 + 3.6], blend(IRON, WHITE, 0.35)); // prettier-ignore
    }
    for (const z of [z0, z1]) panes(steel, [a, z], [b, z], deckY + (row === 3 ? 12 : 1.3), archY, 2.3, 5); // prettier-ignore
  }
  panes(steel, [x0, z0], [x0, z1], deckY + 1.3, () => SPRING_Y, 2.3, 5);

  yield;
  // The lamps, which had a power house of their own.
  for (let bay = 1; bay < BAYS; bay += 1) {
    for (const row of [1, 2]) {
      const x = (ROWS[row - 1]! + ROWS[row]!) / 2;
      const z = z0 + bay * BAY_M;
      steel.bar([x, SPRING_Y + RISE_M - 1.3, z], [x, 13.4, z], 0.05, 0x2a2c2e, 3);
      steel.bar([x, 13.1, z], [x, 13.5, z], 0.7, 0x2a2c2e, 6);
      steel.lit(
        () => 1.6,
        0xffe2a8,
        () => {
          steel.bar([x, 12.6, z], [x, 13.1, z], 0.5, 0xfff6dc, 6, 0.5, 1.4);
        },
      );
    }
  }
  outside(steel);
  return solids;
}

/**
 * The glass itself, seen from both sides, `from` some origin. From outside it is milky and white
 * with the sky on it, as in every photograph; from inside one looks through.
 */
export function hallGlass([ox, oy, oz]: Point): BufferGeometry {
  const at: number[] = [];
  const up: number[] = [];
  const ink: number[] = [];
  const pane = (
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    seed: number,
    thick = 0.4,
    out = 1,
  ): void => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const long = Math.hypot(...n) || 1;
    for (const side of [1, -1]) {
      const isOut = side === out;
      const alpha = isOut ? thick + chance(seed) * 0.12 : 0.1 + chance(seed) * 0.1;
      const ring = side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
      for (const [x, y, z] of ring) {
        at.push(x - ox, y - oy, z - oz);
        up.push((n[0] / long) * side, (n[1] / long) * side, (n[2] / long) * side);
        ink.push(isOut ? 0.86 : 0.8, 0.96, isOut ? 0.93 : 0.92, alpha);
      }
    }
  };
  const { x0, z0, z1 } = hall;
  for (let row = 1; row < ROWS.length; row += 1) {
    const [a, b] = [ROWS[row - 1]!, ROWS[row]!];
    for (let n = 0; n < 8; n += 1) {
      const p = (t: number, z: number): Point => [mix(a, b, t / 8), archY(t / 8) + 0.04, z];
      for (let k = 0; k < 24; k += 1) {
        const [za, zb] = [mix(z0, z1, k / 24), mix(z0, z1, (k + 1) / 24)];
        pane(p(n, zb), p(n + 1, zb), p(n + 1, za), p(n, za), row * 400 + n * 24 + k);
      }
      for (const z of [z0, z1]) {
        const foot = deckY + (row === 3 ? 12 : 1.3);
        const [q, r] = [p(n, z), p(n + 1, z)];
        pane([q[0], foot, z], [r[0], foot, z], r, q, row * 90 + n + z, 0.62, z === z1 ? 1 : -1);
      }
    }
  }
  for (let k = 0; k < 30; k += 1) {
    const [za, zb] = [mix(z0, z1, k / 30), mix(z0, z1, (k + 1) / 30)];
    pane([x0, deckY + 1.3, za], [x0, deckY + 1.3, zb], [x0, SPRING_Y, zb], [x0, SPRING_Y, za], k + 7); // prettier-ignore
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(at), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(up), 3));
  geometry.setAttribute('color', new BufferAttribute(Float32Array.from(ink), 4));
  geometry.computeBoundingSphere();
  return geometry;
}

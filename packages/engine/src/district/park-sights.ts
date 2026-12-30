/**
 * What Dolores Park is known by, a few dozen faces each: the priest at the west end of the
 * promenade, the bell at the other, the hydrant that saved the Mission, and the playground's hill.
 */

import { hash2 } from '../airport/hash.js';
import { SKIN, type Shape } from '../airport/shape.js';

import {
  BELL,
  BOAT,
  HIDALGO,
  HYDRANT,
  MOUND,
  moundHeight,
  NET,
  ROCKS,
  SLIDE,
} from './park-plan.js';
import { toWorld, TURN_RAD } from './plan.js';
import type { Place } from './place.js';

type Point = readonly [number, number, number];

const GRANITE = 0xa9a39a;
const BRONZE = 0x4f6a58;
const DARK_BRONZE = 0x3d5446;
const GOLD = 0xe3b23c;
const STEEL = 0xb9c3c8;
const ROPE = 0xc0392f;

/** Things measured from one place in the plan, a metre of `a` along `u` and one of `b` along `v`. */
interface Stand {
  readonly at: (a: number, up: number, b: number) => Point;
  readonly box: (a: number, up: number, b: number, w: number, h: number, d: number, hex: number, twist?: number) => void; // prettier-ignore
  /** Rings of so many sides, each a height, a radius and a colour, closed into a turned body. */
  readonly turned: (a: number, b: number, sides: number, rings: readonly (readonly [number, number, number])[]) => void; // prettier-ignore
  /** A thin square rod between two places. */
  readonly rod: (from: Point, to: Point, thick: number, hex: number) => void;
}

function standAt(shape: Shape, place: Place, u: number, v: number): Stand | null {
  const [x, z] = toWorld(u, v);
  if (!place.isHere(x, z)) return null;
  const y = place.groundAt(x, z);
  const at = (a: number, up: number, b: number): Point => {
    const [px, pz] = toWorld(u + a, v + b);
    return [px, y + up, pz];
  };
  return {
    at,
    box: (a, up, b, w, h, d, hex, twist = 0) => {
      const [px, py, pz] = at(a, up, b);
      shape.box(px, py, pz, w, h, d, hex, SKIN.plain, TURN_RAD + twist, true);
    },
    turned: (a, b, sides, rings) => {
      for (let n = 0; n + 1 < rings.length; n += 1) {
        const [low, top] = [rings[n], rings[n + 1]];
        if (low === undefined || top === undefined) continue;
        for (let k = 0; k < sides; k += 1) {
          const on = ([up, r]: readonly [number, number, number], side: number): Point => {
            const angle = (side / sides) * Math.PI * 2;
            return at(a + Math.sin(angle) * r, up, b + Math.cos(angle) * r);
          };
          shape.quad(on(low, k), on(low, k + 1), on(top, k + 1), on(top, k), low[2]);
        }
      }
    },
    rod: (from, to, thick, hex) => {
      const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
      const flat = Math.hypot(dx, dz);
      const long = Math.hypot(flat, dy) || 1;
      // Two directions square to the rod: one level, one the rest of the way round.
      const [sx, sz] = flat > 0.001 ? [-dz / flat, dx / flat] : [1, 0];
      const [tx, ty, tz] = [(-sz * dy) / long, (dx * sz - dz * sx) / -long, (sx * dy) / long];
      const h = thick / 2;
      const on = (end: Point, a: number, b: number): Point => [
        end[0] + (sx * a + tx * b) * h,
        end[1] + ty * b * h,
        end[2] + (sz * a + tz * b) * h,
      ];
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const; // prettier-ignore
      ring.forEach(([a, b], n) => {
        const [c, d] = ring[(n + 1) % 4] ?? [a, b];
        shape.quad(on(from, a, b), on(from, c, d), on(to, c, d), on(to, a, b), hex);
        shape.quad(on(from, c, d), on(from, a, b), on(to, a, b), on(to, c, d), hex);
      });
    },
  };
}

/** The priest who rang the bell, in his long coat, one hand out over the town. */
function hidalgo(shape: Shape, place: Place): void {
  const it = standAt(shape, place, HIDALGO.u, HIDALGO.v);
  if (it === null) return;
  it.box(0, -0.4, 0, 3.4, 0.75, 3.4, GRANITE);
  it.box(0, 0.35, 0, 2.5, 0.35, 2.5, 0xbab4aa);
  it.box(0, 0.7, 0, 1.7, 2, 1.7, GRANITE);
  it.box(0, 2.7, 0, 2, 0.22, 2, 0xbab4aa);
  it.box(0.87, 1.2, 0, 0.06, 0.9, 1.1, DARK_BRONZE);
  // The coat to the ground, the shoulders, and a head that is bald on top.
  it.turned(0, 0, 8, [
    [2.92, 0.52, BRONZE],
    [3.9, 0.4, BRONZE],
    [4.35, 0.32, DARK_BRONZE],
    [4.95, 0.42, BRONZE],
    [5.15, 0.3, BRONZE],
    [5.24, 0.13, BRONZE],
    [5.36, 0.12, BRONZE],
    [5.42, 0.2, 0xb7bdae],
    [5.6, 0.22, BRONZE],
    [5.75, 0.13, BRONZE],
    [5.79, 0, BRONZE],
  ]);
  it.rod(it.at(0, 5, 0.36), it.at(0.75, 5.25, 0.62), 0.2, BRONZE);
  it.rod(it.at(0.75, 5.25, 0.62), it.at(1.05, 5.55, 0.6), 0.13, BRONZE);
  it.rod(it.at(0, 5, -0.36), it.at(0.3, 4.4, -0.5), 0.2, BRONZE);
  it.rod(it.at(0.3, 4.4, -0.5), it.at(0.55, 4.55, -0.25), 0.15, BRONZE);
  it.box(0.55, 4.5, -0.2, 0.1, 0.42, 0.3, 0xb7bdae, 0.3);
}

/** The bell of 1810 as Mexico gave it to the city, under a yoke between two piers. */
function bell(shape: Shape, place: Place): void {
  const it = standAt(shape, place, BELL.u, BELL.v);
  if (it === null) return;
  it.box(0, -0.4, 0, 3, 0.7, 4.6, GRANITE);
  it.box(0, 0.3, 0, 2.2, 0.25, 3.8, 0xbab4aa);
  for (const side of [-1.35, 1.35]) {
    it.box(0, 0.5, side, 0.85, 3, 0.7, 0xc7b797);
    it.box(0, 3.5, side, 1.05, 0.2, 0.9, 0xd8cbaf);
  }
  it.box(0, 3.7, 0, 0.8, 0.42, 3.5, 0xc7b797);
  it.box(0, 4.12, 0, 1, 0.14, 3.8, 0xd8cbaf);
  it.box(0, 3.35, 0, 0.3, 0.35, 0.9, 0x5a4632);
  it.turned(0, 0, 10, [
    [1.72, 0.86, 0x6f5a36],
    [1.86, 0.84, 0x8a7142],
    [2.15, 0.66, 0x7d6539],
    [2.75, 0.5, 0x8a7142],
    [3.1, 0.42, 0x7d6539],
    [3.32, 0.2, 0x7d6539],
    [3.36, 0, 0x7d6539],
  ]);
  it.box(0, 1.55, 0, 0.2, 0.4, 0.2, 0x3b3226);
}

/** The one that still gave water in 1906. It is painted gold again every April. */
function hydrant(shape: Shape, place: Place): void {
  const it = standAt(shape, place, HYDRANT.u, HYDRANT.v);
  if (it === null) return;
  it.turned(0, 0, 8, [
    [0.02, 0.24, GOLD],
    [0.18, 0.24, 0xc8962c],
    [0.2, 0.17, GOLD],
    [0.62, 0.17, 0xc8962c],
    [0.64, 0.22, GOLD],
    [0.72, 0.22, GOLD],
    [0.92, 0.1, GOLD],
    [1, 0.06, GOLD],
    [1.02, 0, GOLD],
  ]);
  for (const twist of [0, Math.PI / 2]) it.box(0, 0.44, 0, 0.56, 0.15, 0.15, GOLD, twist);
}

/** The grass hill of the playground, on the shape people walk over. */
function mound(shape: Shape, place: Place): void {
  const RINGS = 5;
  const SIDES = 20;
  const on = (k: number, n: number): Point => {
    const r = (MOUND.r * n) / RINGS;
    const angle = (k / SIDES) * Math.PI * 2;
    const [u, v] = [MOUND.u + Math.sin(angle) * r, MOUND.v + Math.cos(angle) * r];
    const [x, z] = toWorld(u, v);
    return [x, place.groundAt(x, z) + moundHeight(u, v) + (n === RINGS ? 0.02 : 0.05), z];
  };
  const [x, z] = toWorld(MOUND.u, MOUND.v);
  if (!place.isHere(x, z)) return;
  for (let n = 0; n < RINGS; n += 1) {
    for (let k = 0; k < SIDES; k += 1) {
      const hex = n === 0 ? 0xcfa56b : 0x6f9148;
      if (n === 0) shape.tri(on(k, 0), on(k, 1), on(k + 1, 1), hex);
      else shape.quad(on(k, n + 1), on(k + 1, n + 1), on(k + 1, n), on(k, n), hex);
    }
  }
}

/** Fourteen metres of steel down the hill: the reason there is a queue at the top of it. */
function slide(shape: Shape, place: Place): void {
  const [hu, hv] = SLIDE.from;
  const [lu] = SLIDE.to;
  const [hx, hz] = toWorld(hu, hv);
  const [lx, lz] = toWorld(...SLIDE.to);
  if (!place.isHere(hx, hz)) return;
  const high = place.groundAt(hx, hz) + moundHeight(hu, hv) + 0.35;
  const low = place.groundAt(lx, lz) + 0.4;
  const RUNS = 8;
  const at = (t: number, side: number, up = 0): Point => {
    const [x, z] = toWorld(hu + (lu - hu) * t, hv + side);
    // Steeper at first and level at the end, as a slide has to be.
    const fall = t < 0.86 ? 1 - Math.pow(1 - t / 0.86, 1.35) : 1;
    return [x, high + (low - high) * fall + up, z];
  };
  for (let n = 0; n < RUNS; n += 1) {
    const [a, b] = [n / RUNS, (n + 1) / RUNS];
    shape.quad(at(a, 0.8), at(b, 0.8), at(b, -0.8), at(a, -0.8), n % 2 === 0 ? STEEL : 0xaab5bb);
    shape.quad(at(a, -0.8, -0.12), at(b, -0.8, -0.12), at(b, 0.8, -0.12), at(a, 0.8, -0.12), 0x7a858b); // prettier-ignore
    for (const side of [-0.8, 0, 0.8]) {
      const hex = 0xd97b4a;
      shape.quad(at(a, side, -0.12), at(b, side, -0.12), at(b, side, 0.3), at(a, side, 0.3), hex);
      shape.quad(at(b, side, -0.12), at(a, side, -0.12), at(a, side, 0.3), at(b, side, 0.3), hex);
    }
  }
  const it = standAt(shape, place, hu, hv);
  if (it === null) return;
  const rise = moundHeight(hu, hv);
  for (const side of [-0.95, 0.95]) it.box(-0.2, rise - 0.2, side, 0.12, 2.1, 0.12, 0x3b6ea5);
  it.box(-0.2, rise + 1.8, 0, 0.12, 0.12, 2, 0x3b6ea5);
}

/** A mast with ropes down to a ring, and rungs of rope between them. */
function net(shape: Shape, place: Place): void {
  const it = standAt(shape, place, NET.u, NET.v);
  if (it === null) return;
  const ROPES = 8;
  const top = 5.2;
  it.box(0, -0.2, 0, 0.18, top + 0.5, 0.18, 0xe0b13c);
  const on = (k: number, t: number): Point => {
    const angle = (k / ROPES) * Math.PI * 2;
    const r = NET.r * (1 - t);
    return it.at(Math.sin(angle) * r, 0.05 + top * t, Math.cos(angle) * r);
  };
  for (let k = 0; k < ROPES; k += 1) {
    it.rod(on(k, 0), on(k, 0.96), 0.05, ROPE);
    for (const t of [0.16, 0.32, 0.48, 0.64, 0.8]) it.rod(on(k, t), on(k + 1, t), 0.04, 0x2f3b4a);
  }
}

/** Half a ship that ran ashore in the sand. */
function boat(shape: Shape, place: Place): void {
  const it = standAt(shape, place, BOAT.u, BOAT.v);
  if (it === null) return;
  const stations = [
    [-3.4, 1.05, 1.5],
    [-1.6, 1.35, 1.15],
    [0.6, 1.3, 1.1],
    [2.2, 0.85, 1.35],
    [3.4, 0.06, 1.8],
  ] as const;
  for (let n = 0; n + 1 < stations.length; n += 1) {
    const [a0, w0, h0] = stations[n] ?? [0, 0, 0];
    const [a1, w1, h1] = stations[n + 1] ?? [0, 0, 0];
    for (const s of [-1, 1]) {
      const rows = [[0, 0.6, 0x5a3f2a], [0.5, 0.86, 0x8a6239], [1, 1, 0xa87a48]] as const; // prettier-ignore
      for (let k = 0; k + 1 < rows.length; k += 1) {
        const [y0, f0, hex] = rows[k] ?? [0, 0, 0];
        const [y1, f1] = rows[k + 1] ?? [0, 0];
        const [p, q, r, t] = [it.at(a0, h0 * y0 - 0.25, s * w0 * f0), it.at(a1, h1 * y0 - 0.25, s * w1 * f0), it.at(a1, h1 * y1, s * w1 * f1), it.at(a0, h0 * y1, s * w0 * f1)]; // prettier-ignore
        shape.quad(p, q, r, t, hex);
        shape.quad(q, p, t, r, hex);
      }
    }
    shape.quad(it.at(a0, 0.62, w0 * 0.9), it.at(a1, 0.62, w1 * 0.9), it.at(a1, 0.62, -w1 * 0.9), it.at(a0, 0.62, -w0 * 0.9), 0xb98f5c); // prettier-ignore
  }
  it.box(-3.4, 0.2, 0, 0.12, 1.5, 2.1, 0x8a6239);
  it.box(0.2, 0.4, 0, 0.18, 5, 0.18, 0x6f5238);
  it.box(0.2, 3.9, 0, 0.12, 0.12, 3, 0x6f5238);
  shape.quad(it.at(0.2, 3.9, 1.4), it.at(0.6, 1.8, 1.2), it.at(0.6, 1.8, -1.2), it.at(0.2, 3.9, -1.4), 0xe9e2d0); // prettier-ignore
  shape.quad(it.at(0.6, 1.8, 1.2), it.at(0.2, 3.9, 1.4), it.at(0.2, 3.9, -1.4), it.at(0.6, 1.8, -1.2), 0xd8cfb8); // prettier-ignore
  shape.tri(it.at(0.2, 5.35, 0), it.at(-0.9, 5.1, 0), it.at(0.2, 4.85, 0), 0x2f3338);
  shape.tri(it.at(-0.9, 5.1, 0), it.at(0.2, 5.35, 0), it.at(0.2, 4.85, 0), 0x2f3338);
}

function rock(shape: Shape, place: Place, u: number, v: number, size: number): void {
  const it = standAt(shape, place, u, v);
  if (it === null) return;
  const SIDES = 7;
  const seed = Math.round(u * 13 + v * 7);
  const on = (k: number, up: number, r: number): Point => {
    const n = k % SIDES;
    const angle = (n / SIDES) * Math.PI * 2;
    const out = size * r * (0.78 + 0.44 * hash2(n, seed));
    return it.at(Math.sin(angle) * out, up * size * (0.8 + 0.4 * hash2(n + 9, seed)), Math.cos(angle) * out); // prettier-ignore
  };
  for (let k = 0; k < SIDES; k += 1) {
    shape.quad(on(k, -0.3, 1), on(k + 1, -0.3, 1), on(k + 1, 0.55, 0.85), on(k, 0.55, 0.85), k % 2 === 0 ? 0x8f8679 : 0x7e766b); // prettier-ignore
    shape.tri(on(k, 0.55, 0.85), on(k + 1, 0.55, 0.85), it.at(0, size * 0.9, 0), 0xa39a8b);
  }
}

/** All of them. What can be made out from the far side of the park goes into `far`. */
export function drawSights(far: Shape, near: Shape, place: Place): void {
  mound(far, place);
  hidalgo(near, place);
  bell(near, place);
  hydrant(near, place);
  slide(near, place);
  net(near, place);
  boat(near, place);
  for (const [u, v, size] of ROCKS) rock(near, place, u, v, size);
}

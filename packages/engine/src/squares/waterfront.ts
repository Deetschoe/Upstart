/** The bow and arrow of Rincon Park, and what stands in the plaza opposite the Ferry Building. */

import type { Point } from '../places/place-builder.js';
import { paint, round } from '../park/parts.js';
import { ball, facingOut, outlined, strut } from '../sights/shapes.js';
import type { Building } from '../sights/scene.js';
import {
  cage, CONCRETE, court, DARK_GRANITE, disc, fence, LINE, pillar, plinth, seatWall, slab, STEEL, tube, turned, under, type Site,
} from './kit.js'; // prettier-ignore
import { PLAZA, RINCON, type Spot2 } from './squares-plan.js';

const BOW = paint(0xc4252b);
const BOW_EDGE = paint(0xe9b53c);
const SHAFT = paint(0xc3c7c4);
const FEATHER = paint(0xb8232c);
const GRASSES = [0x8b9a55, 0xa8a25f, 0x6f8246].map(paint);
const SOIL = paint(0x8a8a58);

/** One side of the bow, from under the ground up to its tip, which curls away. */
const LIMB: readonly Spot2[] = [
  [6.5, -3], [9.6, -0.8], [12.6, 1.6], [15.2, 4.4], [17.2, 7.4], [18.6, 10.2], [19.8, 12.2], [21, 13.3], [21.9, 13.4],
]; // prettier-ignore

/** Sixty feet of bow and arrow, shot into the lawn by the water. */
export function* rincon(site: Site): Building<void> {
  const { b, ground, roll, solids } = site;
  const [mx, mz, wide, deep] = RINCON.mound;
  const yaw = RINCON.turnRad;
  const high = (x: number, z: number): number => {
    const [dx, dz] = [x - mx, z - mz];
    const along = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const out = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const rise = Math.min(1, Math.max(0, 1 - Math.hypot(along / deep, out / (wide * 0.62))) * 1.4);
    return 1.5 * rise * rise * (3 - 2 * rise);
  };
  // The mound is a sheet of its own, whose rim goes under the lawn.
  const every = 2.4;
  for (let i = -deep; i < deep; i += every)
    for (let k = -wide * 0.62; k < wide * 0.62; k += every) {
      const at = (a: number, c: number): Point => {
        const [x, z] = turned([mx, mz], yaw, a, c);
        return [x, ground(x, z) + high(x, z) - 0.12, z];
      };
      const [p, q, r, s] = [at(i, k + every), at(i + every, k + every), at(i + every, k), at(i, k)];
      if ([p, q, r, s].some(([x, , z]) => high(x, z) > 0.02)) b.quad(p, q, r, s, SOIL);
    }
  yield;
  for (let i = 0; i < 230; i += 1) {
    const [x, z] = turned([mx, mz], yaw, (roll() - 0.5) * deep * 1.8, (roll() - 0.5) * wide);
    if (high(x, z) < 0.12) continue;
    const y = ground(x, z) + high(x, z) - 0.15;
    const wears = GRASSES[i % GRASSES.length]!;
    for (let k = 0; k < 4; k += 1) {
      const a = (k / 4) * Math.PI * 2 + roll();
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const tall = 0.6 + roll() * 0.6;
      const tip: Point = [x + s * 0.5, y + tall, z + c * 0.5];
      b.triangle([x - c * 0.13, y, z + s * 0.13], [x + c * 0.13, y, z - s * 0.13], tip, wears);
      b.triangle([x + c * 0.13, y, z - s * 0.13], [x - c * 0.13, y, z + s * 0.13], tip, wears);
    }
  }
  yield;
  const [x, z] = RINCON.bow;
  const y = ground(x, z) + 0.9;
  const nock: Point = [2.4, 18.2, 0];
  b.at(x, y, z, yaw, () => {
    for (const side of [-1, 1]) {
      const curve = LIMB.map(([px, py]): Spot2 => [px * side, py]);
      const ordered = side > 0 ? curve : curve.reverse();
      tube(
        b,
        ordered,
        (t) => {
          const up = side > 0 ? t : 1 - t;
          return [0.95 * (1 - up) + 0.24, 1.25 * (1 - up) + 0.34];
        },
        (k) => (k === 2 || k === 7 ? BOW_EDGE : BOW),
        10,
      );
      const tip = LIMB.at(-2) ?? [21, 13.3];
      ball(b, tip[0] * side, tip[1], 0, [0.42, 0.42, 0.5], BOW_EDGE, 7, 4);
      strut(b, [tip[0] * side, tip[1], 0], nock, 0.09, SHAFT, 3);
    }
    // The arrow leans, and is in the ground up to the head.
    const foot: Point = [-1.6, -1, 0];
    strut(b, foot, nock, 0.75, SHAFT);
    const on = (t: number, out: number, across: number): Point => [
      foot[0] + (nock[0] - foot[0]) * t + out,
      foot[1] + (nock[1] - foot[1]) * t,
      across,
    ];
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [low, wide0, wide1, top] = [
        on(0.62, ox * 0.3, oz * 0.3),
        on(0.72, ox * 1.9, oz * 1.9),
        on(1.02, ox * 2.1, oz * 2.1),
        on(0.95, ox * 0.3, oz * 0.3),
      ];
      b.quad(low, wide0, wide1, top, FEATHER);
      b.quad(top, wide1, wide0, low, FEATHER);
      for (const t of [0.72, 0.8, 0.88])
        strut(b, on(t, ox * 0.3, oz * 0.3), on(t + 0.08, ox * 1.95, oz * 1.95), 0.1, BOW_EDGE, 3);
    }
    ball(b, nock[0], nock[1], 0, [0.6, 0.5, 0.6], BOW_EDGE, 8, 5);
  }); // prettier-ignore
  for (const side of [-1, 1]) {
    const ring = [[9, -1.4], [15.5, -1], [15.5, 1], [9, 1.4]].map(([a = 0, c = 0]) => turned(RINCON.bow, yaw, a * side, c)); // prettier-ignore
    solids.push(outlined(facingOut(ring), y + 4));
  }
  pillar(site, turned(RINCON.bow, yaw, -1.4, 0), 0.8, 18);
}

const MESH = paint(0x6d767b);
const WHITE = paint(0xf1efe9);
const BLACK = paint(0x24262a);
const COURT = paint(0x2f6f9f);
const COURT_EDGE = paint(0x3f8a63);

/** Forty-seven feet of a woman, all of steel mesh, breathing in. */
function wireWoman(site: Site): void {
  const { b, ground } = site;
  const [x, z] = PLAZA.woman;
  const foot = plinth(site, PLAZA.woman, 0.78, [[5.4, 0.3]], DARK_GRANITE);
  const m = 13.6;
  const s = (rings: readonly (readonly [number, number, number, number, number])[]) =>
    rings.map(([a, c, d, e, f]) => [a * m, c * m, d * m, e * m, f * m] as const);
  b.at(x, foot, z, Math.PI * 0.27, () => {
    for (const side of [-1, 1]) {
      cage(b, s([[0.055 * side, 0.01, 0.03, 0.03, 0.065], [0.055 * side, 0.05, 0, 0.026, 0.03], [0.058 * side, 0.15, -0.01, 0.036, 0.042], [0.055 * side, 0.27, 0.005, 0.034, 0.036], [0.056 * side, 0.38, 0, 0.052, 0.056], [0.056 * side, 0.49, -0.005, 0.066, 0.07]]), 7, 0.085, MESH); // prettier-ignore
      cage(b, s([[0.14 * side, 0.79, -0.005, 0.034, 0.034], [0.165 * side, 0.7, 0, 0.026, 0.028], [0.19 * side, 0.6, 0.005, 0.021, 0.022], [0.215 * side, 0.5, 0.02, 0.016, 0.017], [0.225 * side, 0.42, 0.03, 0.014, 0.02]]), 6, 0.075, MESH); // prettier-ignore
    }
    cage(b, s([[0, 0.49, -0.005, 0.12, 0.078], [0, 0.55, 0, 0.115, 0.076], [0, 0.62, 0.005, 0.082, 0.058], [0, 0.69, 0.012, 0.098, 0.07], [0, 0.74, 0.02, 0.112, 0.078], [0, 0.79, 0.005, 0.122, 0.056], [0, 0.82, 0, 0.07, 0.04], [0, 0.86, 0.005, 0.03, 0.03]]), 10, 0.085, MESH); // prettier-ignore
    cage(b, s([[0, 0.875, 0.01, 0.034, 0.038], [0, 0.905, 0.012, 0.046, 0.052], [0, 0.945, 0.008, 0.048, 0.056], [0, 0.98, 0, 0.036, 0.042], [0, 0.998, -0.005, 0.012, 0.014]]), 8, 0.075, MESH); // prettier-ignore
    // Lamps in the steps, which light her from below.
    b.shining(() => {
      round(6, 2.3, (dx, dz) => {
        disc(b, dx, 0.02, dz, 0.16, paint(0xf2d9a0), 6);
      });
    });
  });
  slab(site, PLAZA.woman, 0.78, 5.4, 5.4, foot - ground(x, z));
  pillar(site, PLAZA.woman, 1.6, 12);
}

/** A white ragpicker drawn over with black lines. */
function dubuffet(site: Site): void {
  const { b } = site;
  const [x, z] = PLAZA.dubuffet;
  const y = plinth(site, PLAZA.dubuffet, 0.78, [[3, 0.6]], CONCRETE);
  /** Slabs that lean into each other: middle, foot, width and height of each, and how it is turned. */
  const pieces = [
    [-0.55, 0, 0.8, 2.1, 0.1], [0.6, 0, 0.9, 1.8, -0.15], [0, 1.7, 2.3, 1.9, 0.05], [-0.25, 3.4, 2.7, 1.4, -0.1],
    [1.25, 2.4, 0.8, 2.1, 0.3], [-1.45, 2.2, 0.7, 2, -0.25], [0.1, 4.7, 1.3, 1.5, 0.12], [-0.1, 6, 1.7, 0.7, -0.2],
  ] as const; // prettier-ignore
  b.at(x, y, z, 0.78, () => {
    for (const [px, py, w, h, lean] of pieces) {
      const [c, s] = [Math.cos(lean), Math.sin(lean)];
      const at = (u: number, v: number, out: number): Point => [px + u * w * c - v * h * s * 0.4, py + v * h * c + u * w * s, out];
      const ring = [at(-0.42, 0, 0), at(0.5, 0.06, 0), at(0.44, 0.96, 0), at(-0.5, 1, 0)];
      const thick = 0.36;
      const front = ring.map(([a, c1]): Point => [a, c1, thick]);
      const back = ring.map(([a, c1]): Point => [a, c1, -thick]);
      b.quad(front[0]!, front[1]!, front[2]!, front[3]!, WHITE);
      b.quad(back[1]!, back[0]!, back[3]!, back[2]!, WHITE);
      ring.forEach((_, i) => {
        const n = (i + 1) % 4;
        b.quad(front[i]!, back[i]!, back[n]!, front[n]!, WHITE);
        strut(b, front[i]!, front[n]!, 0.12, BLACK, 3);
        strut(b, back[i]!, back[n]!, 0.12, BLACK, 3);
      });
      for (const out of [thick + 0.01, -thick - 0.01]) {
        strut(b, at(-0.3, 0.2, out), at(0.05, 0.55, out), 0.09, BLACK, 3);
        strut(b, at(0.05, 0.55, out), at(0.35, 0.35, out), 0.09, BLACK, 3);
        strut(b, at(0.05, 0.55, out), at(-0.05, 0.9, out), 0.09, BLACK, 3);
      }
    }
  }); // prettier-ignore
}

/** One of the pickleball courts that brought the plaza back to life. */
function pickleball(site: Site, at: Spot2, yaw: number): void {
  const { b, ground } = site;
  const lines = [
    [-6.7, -3.05, 6.7, -2.97],
    [-6.7, 2.97, 6.7, 3.05],
    [-6.7, -3.05, -6.62, 3.05],
    [6.62, -3.05, 6.7, 3.05],
    [-2.2, -3.05, -2.12, 3.05],
    [2.12, -3.05, 2.2, 3.05],
    [-6.7, -0.04, -2.2, 0.04],
    [2.2, -0.04, 6.7, 0.04],
  ] as const;
  court(
    site,
    at,
    yaw,
    [
      [[-9, -4.6, 9, 4.6], COURT_EDGE],
      [[-6.7, -3.05, 6.7, 3.05], COURT],
      ...lines.map((line) => [line, LINE] as const),
    ],
    0.1,
  );
  // The net hangs in one line over the highest ground under it.
  const [near, far] = [turned(at, yaw, 0, -3.3), turned(at, yaw, 0, 3.3)];
  const y = Math.max(...[-3, -1.5, 0, 1.5, 3].map((out) => ground(...turned(at, yaw, 0, out)))) + 0.1; // prettier-ignore
  for (const [x, z] of [near, far]) b.tin(x, ground(x, z), z, 0.04, 0.04, y + 0.95 - ground(x, z), BLACK, { sides: 5 }); // prettier-ignore
  const [p, q]: [Point, Point] = [[near[0], y + 0.06, near[1]], [far[0], y + 0.06, far[1]]]; // prettier-ignore
  const net = paint(0x4a5257);
  const top = y + 0.86;
  b.quad(p, q, [q[0], top, q[2]], [p[0], top, p[2]], net);
  b.quad(q, p, [p[0], top, p[2]], [q[0], top, q[2]], net);
  strut(b, [p[0], y + 0.9, p[2]], [q[0], y + 0.9, q[2]], 0.09, LINE, 3);
  slab(site, at, yaw, 0.2, 6.4, 0.9);
}

export function* embarcaderoPlaza(site: Site): Building<void> {
  const { b, ground } = site;
  // The basin is dry: a floor of old concrete with a rim, and a fence round it.
  const ring = PLAZA.basin;
  const [cx, cz] = ring.reduce(([sx, sz], [x, z]) => [sx + x / ring.length, sz + z / ring.length], [0, 0]); // prettier-ignore
  const grown = (by: number): readonly Spot2[] => {
    const all = ring.map(([x, z]): Spot2 => [cx + (x - cx) * by, cz + (z - cz) * by]);
    return [...all, all[0]!];
  };
  const y = under(ground, cx, cz, 9)[1] + 0.06;
  const floor = grown(1);
  floor.slice(1).forEach(([x, z], i) => {
    const [px, pz] = floor[i]!;
    b.triangle([cx, y, cz], [px, y, pz], [x, y, z], DARK_GRANITE);
    b.triangle([cx, y, cz], [x, y, z], [px, y, pz], DARK_GRANITE);
  });
  seatWall(site, floor, CONCRETE, 0.6, 0.8);
  // What is left of the feet of the pipes.
  for (const [dx, dz, w] of [
    [-5, -2, 2.6],
    [2, 3, 3.2],
    [6, -4, 2.2],
    [-1, -5, 1.8],
  ] as const)
    b.box(cx + dx, y, cz + dz, w, 0.35, w, CONCRETE);
  fence(site, grown(1.18), 1.9, STEEL, 3);
  yield;
  wireWoman(site);
  yield;
  dubuffet(site);
  for (const [x, z, yaw] of PLAZA.courts) pickleball(site, [x, z], yaw);
  yield;
  // Boules are played on two strips of sand by the trees.
  PLAZA.boules.forEach((at, n) => {
    for (let i = 0; i < 6; i += 1) {
      const [x, z] = turned(at, 0.75, -6 + i * 1.7 + n, Math.sin(i * 7 + n) * 1.1);
      ball(b, x, ground(x, z) + 0.05, z, i === 0 ? [0.05, 0.05, 0.05] : [0.09, 0.09, 0.09], i === 0 ? BOW_EDGE : STEEL, 6, 4); // prettier-ignore
    }
  });
}

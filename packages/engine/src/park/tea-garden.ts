/**
 * The Japanese Tea Garden: in through the gate, round the pond, over the drum bridge on hands and
 * feet, past the pagoda, and a cup of tea by the water.
 */

import { type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, layOut, solid, strut } from '../sights/shapes.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import type { Blocker } from '../world/blockers.js';
import type { Post, Trail } from './folk.js';
import { createShoal } from './koi.js';
import { curledRoof, curved, laidPath, laidSheet } from './laid.js';
import { TEA_CHANNEL, TEA_GARDEN, TEA_GARDEN_EDGE, type Spot2 } from './park-plan.js';
import {
  DARK_STONE,
  DARK_WOOD,
  ease,
  GRAVEL,
  LAMP,
  paint,
  PALE_STONE,
  putUp,
  railing,
  WHITE,
  WOOD,
  type ParkPlace,
  type ParkSite,
  type ParkTools,
} from './parts.js';
import { DARK_LEAF, LEAF } from './plants.js';

const { x: AX, y: AY, z: AZ } = TEA_GARDEN;
/** From the city's own metres to those of the garden. */
const here = (x: number, z: number): Spot2 => [x - AX, z - AZ];
const VERMILION = paint(0xc23a24);
const TILE = paint(0x3a3f42);
const BARK_ROOF = paint(0x5a4634);
const TIMBER = paint(0x5d3626);
const BAMBOO = [0xc0a264, 0xb09358, 0xcbb077].map(paint);

/** The pond as it is on the map, together with its arm. */
// prettier-ignore
const POND: readonly Spot2[] = Object.freeze([
  [-4478.8, 984.2], [-4474.6, 976.3], [-4469.1, 985], [-4468.3, 988.6], [-4458.1, 998.1],
  [-4467.3, 1013.7], [-4475.8, 1008], [-4480.7, 1007.4], [-4490.2, 1009.3], [-4490.4, 1006.2],
  [-4486.7, 1002.9], [-4475.3, 1002], [-4473.1, 999.6],
]);

const DRUM = Object.freeze({
  from: here(-4459.6, 974.6),
  to: here(-4456.9, 965.6),
  rise: 3.1,
  wide: 1.9,
});
const LONG = Object.freeze({ from: here(-4477, 952), to: here(-4493, 969.8), rise: 0.55, wide: 2.2 }); // prettier-ignore
type Span = typeof DRUM | typeof LONG;

const GATE = Object.freeze({ at: here(-4432, 963), yaw: 0.65 });
const SOUTH_GATE = here(-4453, 1019);
const HOUSE = Object.freeze({ at: here(-4456, 947), yaw: Math.PI / 4 });
const PAGODA = here(-4507, 976);
const TEMPLE_GATE = Object.freeze({ at: here(-4498, 991), yaw: -0.95 });
const BUDDHA = here(-4474, 951);

/** The gravel walks. The first is the round that most people make. */
// prettier-ignore
const WALKS: readonly (readonly Spot2[])[] = Object.freeze([
  [[-4429, 966], [-4436, 959], [-4444, 957], [-4452, 958], [-4460, 958], [-4467, 953], [-4475, 951]],
  [[-4494, 971], [-4500, 981], [-4497, 992], [-4492, 1001], [-4495, 1011], [-4484, 1014], [-4470, 1017], [-4457, 1012]],
  [[-4457, 1012], [-4451, 1000], [-4452, 988], [-4458, 981], [-4460, 975]],
  [[-4456.5, 965], [-4455, 958]],
  [[-4457, 1012], [-4453, 1020]],
  [[-4500, 981], [-4500, 976]],
].map((line) => line.map(([x, z]) => here(x!, z!))));

export const TEA_TRAIL: Trail = Object.freeze({
  line: curved([...WALKS[1]!, ...WALKS[2]!.slice(1, 4)], 3).map(([x, z]): Spot2 => [x + AX, z + AZ]), // prettier-ignore
  isClosed: false,
  halfM: 0.7,
  hasWheels: false,
});

/** How high the deck of a bridge is over the ground, `null` beside it. */
function deckAt(span: Span, x: number, z: number, slack = 0): number | null {
  const [dx, dz] = [span.to[0] - span.from[0], span.to[1] - span.from[1]];
  const long = Math.hypot(dx, dz);
  const [px, pz] = [x - span.from[0], z - span.from[1]];
  const s = (px * dx + pz * dz) / long;
  const aside = Math.abs(px * dz - pz * dx) / long;
  if (s < -slack || s > long + slack || aside > span.wide / 2 + slack) return null;
  const u = Math.min(1, Math.max(-1, (s / long) * 2 - 1));
  // Rounder than a bow, as a drum is, but not so steep at its foot that nobody could stand there.
  return span.rise * (1 - Math.abs(u) ** 2.2);
}

function bridge(b: PlaceBuilder, span: Span, steps: number, wood: Paint, rail: Paint): void {
  const [dx, dz] = [span.to[0] - span.from[0], span.to[1] - span.from[1]];
  const long = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  b.at(span.from[0], 0, span.from[1], yaw, () => {
    const h = span.wide / 2;
    const y = (t: number): number => 0.06 + span.rise * (1 - Math.abs(t * 2 - 1) ** 2.2);
    for (let i = 0; i < steps; i += 1) {
      const [t, u] = [i / steps, (i + 1) / steps];
      const [z0, z1] = [t * long, u * long];
      const top = Math.max(y(t), y(u));
      // Treads, and the great curved beams they lie on.
      b.box(0, top - 0.08, (z0 + z1) / 2, span.wide, 0.09, (z1 - z0) * 0.9, i % 2 === 0 ? wood : TIMBER); // prettier-ignore
      for (const s of [1, -1]) {
        strut(b, [s * h, y(t) - 0.18, z0], [s * h, y(u) - 0.18, z1], 0.3, wood, 4);
        strut(b, [s * h, y(t) + 0.72, z0], [s * h, y(u) + 0.72, z1], 0.09, rail, 4);
        strut(b, [s * h, y(t) + 0.38, z0], [s * h, y(u) + 0.38, z1], 0.06, rail, 3);
        if (i % 2 === 0) strut(b, [s * h, y(t), z0], [s * h, y(t) + 0.78, z0], 0.1, rail, 3);
      }
    }
    for (const s of [1, -1])
      for (const z of [0, long]) {
        b.tin(s * h, 0, z, 0.1, 0.1, 1.05, wood, { sides: 6 });
        ball(b, s * h, 1.12, z, [0.12, 0.13, 0.12], wood, 6, 4);
      }
  });
}

function pagoda(b: PlaceBuilder): void {
  const [x, z] = PAGODA;
  b.at(x, 0, z, 0, () => {
    b.box(0, 0, 0, 8.4, 0.5, 8.4, PALE_STONE);
    b.box(0, 0.5, 0, 6, 0.9, 6, WHITE);
    let y = 1.4;
    for (let i = 0; i < 5; i += 1) {
      const half = 2.15 - i * 0.22;
      const high = i === 0 ? 2.3 : 1.35;
      const wall = i === 0 ? high : high - 0.05;
      b.box(0, y, 0, half * 2 + 1.1, 0.12, half * 2 + 1.1, VERMILION);
      b.box(0, y + 0.12, 0, half * 2 - 0.5, wall, half * 2 - 0.5, WHITE);
      for (const sx of [-1, -0.36, 0.36, 1])
        for (const sz of [-1, 1]) {
          b.box(sx * (half - 0.25), y + 0.12, sz * (half - 0.25), 0.18, wall, 0.18, VERMILION);
          b.box(sz * (half - 0.25), y + 0.12, sx * (half - 0.25), 0.18, wall, 0.18, VERMILION);
        }
      for (const sz of [-1, 1]) {
        b.box(0, y + 0.12, sz * (half - 0.24), half * 0.62, wall * 0.85, 0.05, TIMBER);
        b.box(sz * (half - 0.24), y + 0.12, 0, 0.05, wall * 0.85, half * 0.62, TIMBER);
      }
      const r = half + 0.45;
      const rail: Point[] = [[-r, y + 0.1, -r], [r, y + 0.1, -r], [r, y + 0.1, r], [-r, y + 0.1, r], [-r, y + 0.1, -r]]; // prettier-ignore
      railing(b, rail, 0.45, VERMILION, 1.3);
      y += high + 0.1;
      const eave = half + 1.35;
      const next = i === 4 ? 0.06 : half - 0.1;
      const rise = i === 4 ? 1.7 : 0.75;
      curledRoof(b, 0, y, 0, {
        eaves: [eave, eave],
        top: [next, next],
        rise,
        curl: 0.42,
        paint: TILE,
        under: VERMILION,
        edge: VERMILION,
      });
      y += rise - 0.12;
    }
    b.tin(0, y, 0, 0.09, 0.02, 3.4, paint(0x4b4f50), { sides: 5 });
    for (let i = 0; i < 6; i += 1)
      b.tin(0, y + 0.6 + i * 0.32, 0, 0.26 - i * 0.02, 0.26 - i * 0.02, 0.07, paint(0x4b4f50), { sides: 7 }); // prettier-ignore
  });
}

/** Two pairs of posts under one great roof, its doors standing open. */
function gate(
  b: PlaceBuilder,
  at: Spot2,
  yaw: number,
  wears: Paint,
  high: number,
  half: number,
): void {
  // prettier-ignore
  b.at(at[0], 0, at[1], yaw, () => {
    for (const s of [1, -1]) {
      for (const z of [0.9, -0.9]) {
        b.tin(s * half, 0, z, 0.24, 0.24, 0.25, PALE_STONE, { sides: 8 });
        b.tin(s * half, 0.25, z, 0.17, 0.16, high - 0.25, wears, { sides: 8, top: null });
      }
      b.box(s * half, high * 0.62, 0, 0.14, 0.22, 2.3, wears);
      b.box(s * (half - 0.1), 0.05, -1.3, 0.08, high * 0.78, 1.5, wears);
      // A wall of plaster to either side, under tiles of its own.
      b.box(s * (half + 1.7), 0, 0, 3, 1.9, 0.26, WHITE);
      b.box(s * (half + 1.7), 0, 0, 3.05, 0.4, 0.34, DARK_STONE);
      curledRoof(b, s * (half + 1.7), 1.9, 0, { eaves: [1.7, 0.55], top: [1.6, 0.06], rise: 0.4, curl: 0.04, paint: TILE, under: wears }); // prettier-ignore
    }
    b.box(0, high * 0.8, 0.9, half * 2 + 0.9, 0.24, 0.2, wears);
    b.box(0, high * 0.8, -0.9, half * 2 + 0.9, 0.24, 0.2, wears);
    b.box(0, high, 0, half * 2 + 1.2, 0.22, 2.3, wears);
    for (let i = -3; i <= 3; i += 1) b.box((i * half) / 3, high * 0.8 + 0.24, 0.9, 0.14, high * 0.2 - 0.2, 0.14, wears); // prettier-ignore
    curledRoof(b, 0, high + 0.2, 0, { eaves: [half + 1.6, 2.3], top: [half + 0.5, 0.12], rise: 1.5, curl: 0.4, paint: TILE, under: wears, edge: wears }); // prettier-ignore
    b.box(0, high + 1.66, 0, half * 2 + 1.4, 0.3, 0.32, paint(0x2d3134));
    b.shining(() => {
      for (const s of [1, -1]) ball(b, s * (half - 0.55), high * 0.7, 0.9, [0.2, 0.3, 0.2], paint(0xffd9a0), 7, 5); // prettier-ignore
    });
  });
}

/** Open to the water on two sides: a counter, a kettle, and benches with red cloth on them. */
function teaHouse(b: PlaceBuilder): void {
  b.at(HOUSE.at[0], 0, HOUSE.at[1], HOUSE.yaw, () => {
    b.box(0, 0, 0, 9, 0.16, 8, paint(0x9a7a56));
    for (const x of [-4.2, -1.4, 1.4, 4.2])
      for (const z of [-3.7, 3.7]) b.box(x, 0.16, z, 0.2, 2.9, 0.2, TIMBER);
    for (const x of [-4.2, 4.2]) b.box(x, 0.16, 0, 0.2, 2.9, 0.2, TIMBER);
    for (const z of [-3.7, 3.7]) b.box(0, 2.7, z, 8.8, 0.24, 0.18, TIMBER);
    for (const x of [-4.2, 4.2]) b.box(x, 2.7, 0, 0.18, 0.24, 7.6, TIMBER);
    // Behind the counter, paper windows with the light on them.
    b.box(0, 0.16, -3.6, 8.4, 2.6, 0.08, DARK_WOOD);
    b.shining(() => {
      for (let i = -3; i <= 3; i += 1) b.box(i * 1.2, 0.9, -3.54, 1.02, 1.6, 0.04, paint(0xf4e6c4));
      for (const x of [-2.6, 2.6]) ball(b, x, 2.45, 0.6, [0.26, 0.34, 0.26], paint(0xffd08a), 7, 5);
    });
    for (let i = -3; i <= 3; i += 1) b.box(i * 1.2, 1.68, -3.5, 1.04, 0.04, 0.03, DARK_WOOD);
    b.box(0, 0.16, -2, 5, 0.92, 0.6, WOOD);
    b.box(0, 1.08, -2, 5.3, 0.06, 0.8, DARK_WOOD);
    b.tin(-1.7, 1.14, -2, 0.16, 0.13, 0.2, paint(0x2b2d2e), { sides: 8 });
    b.tin(-1.7, 1.34, -2, 0.05, 0.03, 0.07, paint(0x2b2d2e), { sides: 6 });
    for (let i = 0; i < 5; i += 1) b.tin(-0.8 + i * 0.3, 1.14, -2, 0.045, 0.06, 0.09, i % 2 === 0 ? paint(0x5e8a78) : WHITE, { sides: 7 }); // prettier-ignore
    for (const [x, z] of [
      [-3.2, 1.6],
      [0, 2.2],
      [3.2, 1.6],
    ] as const) {
      b.box(x, 0.16, z, 1.9, 0.36, 0.7, WOOD);
      b.box(x, 0.52, z, 2, 0.05, 0.8, VERMILION);
    }
    curledRoof(b, 0, 3.05, 0, { eaves: [5.7, 5.1], top: [3, 0.15], rise: 2.3, curl: 0.16, paint: BARK_ROOF, under: TIMBER, edge: TIMBER }); // prettier-ignore
    b.box(0, 5.28, 0, 6.6, 0.26, 0.4, TIMBER);
  });
}

function lantern(b: PlaceBuilder, x: number, z: number, s: number): void {
  b.at(x, 0, z, 0, () => {
    b.tin(0, 0, 0, 0.3 * s, 0.24 * s, 0.16 * s, DARK_STONE, { sides: 6 });
    b.tin(0, 0.16 * s, 0, 0.11 * s, 0.1 * s, 0.75 * s, PALE_STONE, { sides: 6 });
    b.tin(0, 0.9 * s, 0, 0.14 * s, 0.28 * s, 0.12 * s, DARK_STONE, { sides: 6 });
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) b.box(dx * 0.15 * s, 1.02 * s, dz * 0.15 * s, 0.07 * s, 0.26 * s, 0.07 * s, PALE_STONE); // prettier-ignore
    b.shining(() => { b.box(0, 1.04 * s, 0, 0.2 * s, 0.22 * s, 0.2 * s, LAMP); }); // prettier-ignore
    b.tin(0, 1.28 * s, 0, 0.42 * s, 0.08 * s, 0.24 * s, DARK_STONE, { sides: 6, under: DARK_STONE }); // prettier-ignore
    ball(b, 0, 1.56 * s, 0, [0.07 * s, 0.1 * s, 0.07 * s], PALE_STONE, 5, 3);
  });
}

function buddha(b: PlaceBuilder): void {
  const bronze = paint(0x5f6f58);
  b.at(BUDDHA[0], 0, BUDDHA[1], 0.7, () => {
    b.tin(0, 0, 0, 1.3, 1.1, 0.9, DARK_STONE, { sides: 8 });
    b.tin(0, 0.9, 0, 0.8, 1.05, 0.35, bronze, { sides: 10 });
    ball(b, 0, 1.45, 0.1, [0.95, 0.3, 0.7], bronze, 8, 4);
    b.tin(0, 1.4, -0.1, 0.55, 0.42, 1.15, bronze, { sides: 8 });
    ball(b, 0, 2.9, -0.05, [0.3, 0.38, 0.32], bronze, 8, 5);
    ball(b, 0, 3.26, -0.08, [0.13, 0.12, 0.13], bronze, 6, 3);
    strut(b, [0.5, 2.4, 0], [0.62, 1.75, 0.35], 0.24, bronze);
    strut(b, [0.62, 1.75, 0.35], [0.1, 1.72, 0.62], 0.2, bronze);
    strut(b, [-0.5, 2.4, 0], [-0.6, 1.95, 0.4], 0.24, bronze);
    strut(b, [-0.6, 1.95, 0.4], [-0.45, 2.55, 0.6], 0.18, bronze);
    b.tin(0, 2.7, -0.5, 0.75, 0.75, 0.06, bronze, { sides: 12 });
  });
}

/** A pine that has been cut and tied for a hundred years: a crooked stem with flat clouds on it. */
function cloudPine(b: PlaceBuilder, x: number, z: number, high: number, roll: () => number): void {
  const bark = paint(0x6a5140);
  const green = [0x35603a, 0x3f6d3f, 0x2f5636].map(paint);
  let from: Point = [x, 0, z];
  const lean = roll() * 6.28;
  for (let i = 1; i <= 4; i += 1) {
    const turn = lean + (i % 2 === 0 ? 1.9 : 0) + roll() * 0.6;
    const to: Point = [from[0] + Math.sin(turn) * high * 0.13, (high * i) / 4, from[2] + Math.cos(turn) * high * 0.13]; // prettier-ignore
    strut(b, from, to, 0.3 - i * 0.045, bark, 4);
    const out = high * (0.26 - i * 0.025);
    const cloud: Point = [to[0] + Math.sin(turn) * out, to[1] + 0.1, to[2] + Math.cos(turn) * out];
    strut(b, to, cloud, 0.1, bark, 3);
    const r = high * (0.3 - i * 0.035);
    ball(b, cloud[0], cloud[1] + 0.12, cloud[2], [r, r * 0.36, r], green[i % 3]!, 7, 4);
    from = to;
  }
  ball(b, from[0], from[1] + 0.1, from[2], [high * 0.2, high * 0.1, high * 0.2], green[1]!, 7, 4);
}

function tree(
  b: PlaceBuilder,
  x: number,
  z: number,
  high: number,
  wears: Paint,
  roll: () => number,
): void {
  // prettier-ignore
  const bark = paint(0x57453a);
  const top: Point = [x + roll() - 0.5, high * 0.5, z + roll() - 0.5];
  strut(b, [x, 0, z], top, 0.26, bark, 4);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * 6.28 + roll();
    const r = high * (0.24 + roll() * 0.08);
    const at: Point = [top[0] + Math.sin(a) * high * 0.3, high * (0.6 + roll() * 0.28), top[2] + Math.cos(a) * high * 0.3]; // prettier-ignore
    strut(b, top, at, 0.12, bark, 3);
    ball(b, at[0], at[1], at[2], [r, r * 0.62, r], wears, 6, 4);
  }
}

const CLOUDS = ([[-4481, 975, 4.2], [-4465, 994, 3.4], [-4447, 976, 3.8], [-4485, 998, 3], [-4466, 965, 3.2], [-4487, 961, 4.4], [-4513, 992, 4.6], [-4441, 988, 4]] as const).map(([x, z, h]) => [...here(x, z), h] as const); // prettier-ignore
const MAPLE = paint(0xa8382a);
const BLOSSOM = paint(0xf0bccb);
const GINKGO = paint(0xe2b83a);
// prettier-ignore
const TREES = ([[-4470, 960, 5, MAPLE], [-4447, 994, 5.4, BLOSSOM], [-4462, 1006, 4.4, MAPLE], [-4502, 1002, 6, BLOSSOM], [-4490, 982, 4.6, MAPLE], [-4440, 951, 5.6, BLOSSOM], [-4517, 985, 7, GINKGO], [-4482, 943, 5.4, BLOSSOM], [-4498, 962, 5, MAPLE]] as const)
  .map(([x, z, h, wears]) => [...here(x, z), h, wears] as const);

function* garden(
  b: PlaceBuilder,
  groundY: (x: number, z: number) => number,
  roll: () => number,
): Building<void> {
  // prettier-ignore
  for (const line of WALKS) laidPath(b, groundY, curved(line, 4), 1.9, GRAVEL);
  yield;
  // The arm of the pond that the drum bridge is over is too small for the map's own water.
  laidSheet(b, TEA_CHANNEL.map(([x, z]) => here(x, z)), (x, z) => groundY(x, z) + 0.045, paint(0x39758a)); // prettier-ignore
  // Boulders and clipped azaleas along the water.
  for (const ring of [POND, TEA_CHANNEL]) {
    for (let i = 0; i < ring.length; i += 1) {
      const [p, q] = [ring[i]!, ring[(i + 1) % ring.length]!];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = roll(); s < long; s += 1.1 + roll() * 1.5) {
        const [x, z] = here(p[0] + ((q[0] - p[0]) * s) / long, p[1] + ((q[1] - p[1]) * s) / long);
        if ([DRUM, LONG].some((one) => deckAt(one, x, z, 0.9) !== null)) continue;
        const r = 0.3 + roll() * 0.5;
        ball(b, x, r * 0.15, z, [r, r * 0.7, r * 0.85], [DARK_STONE, paint(0x77746c), paint(0x8b857a)][Math.floor(roll() * 3)]!, 5, 3); // prettier-ignore
      }
    }
    yield;
  }
  const flowers = [LEAF, DARK_LEAF, paint(0x5c8a44), paint(0xc4577e), paint(0x4d7d4a)];
  const isFree = (x: number, z: number): boolean =>
    WALKS.every((line) => curved(line, 3).every(([px, pz]) => Math.hypot(px - x, pz - z) > 1.9)) &&
    [DRUM, LONG].every((one) => deckAt(one, x, z, 1.4) === null) &&
    Math.hypot(x - PAGODA[0], z - PAGODA[1]) > 7 &&
    Math.hypot(x - HOUSE.at[0], z - HOUSE.at[1]) > 7.5 &&
    groundY(x, z) > -0.12;
  for (let i = 0; i < 130; i += 1) {
    const [x, z] = [-58 + roll() * 88, -36 + roll() * 84];
    if (!isFree(x, z)) continue;
    const r = 0.5 + roll() * 0.75;
    ball(b, x, groundY(x, z) + r * 0.3, z, [r, r * 0.78, r], flowers[Math.floor(roll() * 5)]!, 7, 4); // prettier-ignore
    if (i % 26 === 0) yield;
  }
  // Raked gravel with three stones in it, and round stones through the shallow water.
  const [zx, zz] = here(-4442, 940);
  b.box(zx, 0, zz, 9.4, 0.12, 6.4, DARK_WOOD);
  for (let i = 0; i < 12; i += 1) b.box(zx, 0.1, zz - 2.75 + i * 0.5, 9, 0.05, 0.47, i % 2 === 0 ? paint(0xe2dccb) : paint(0xd2cab6)); // prettier-ignore
  for (const [dx, dz, r] of [[-2.6, 0.6, 0.8], [1.2, -1, 1.1], [2.9, 1.2, 0.6]] as const) ball(b, zx + dx, 0.2, zz + dz, [r, r * 1.1, r * 0.8], DARK_STONE, 6, 4); // prettier-ignore
  for (const [x, z, s] of [[-4463, 979, 1.2], [-4476, 996, 1.5], [-4447, 964, 1.1], [-4489, 975, 1.3], [-4495, 1006, 1.2], [-4522, 977, 2.3], [-4438, 954, 1.1]] as const) lantern(b, ...here(x, z), s); // prettier-ignore
}

const kettle = (): Float32Array =>
  sound('park-tea', 1.3, () => {
    const hiss = noise(0.55);
    return (t) =>
      hiss() * Math.min(1, t * 5) * Math.exp(-t * 1.6) * (0.4 + 0.25 * Math.sin(t * 60 + t * t * 40)) + // prettier-ignore
      Math.sin(t * Math.PI * 2 * 1900) * Math.exp(-Math.max(0, t - 0.95) * 18) * (t > 0.95 ? 0.18 : 0); // prettier-ignore
  });
const TEA_COST = 4;
const INSIDE_M = 105;

const spotAt = (x: number, z: number, yaw: number, doing: Post['doing']): Post => ({ x, z, yaw, doing, when: 'day' }); // prettier-ignore
export const TEA_POSTS: readonly Post[] = Object.freeze([
  spotAt(-4460.4, 979.6, 2.6, 'look'),
  spotAt(-4451.4, 985, -1.7, 'look'),
  spotAt(-4500.6, 983.6, -2.5, 'look'),
  spotAt(-4462, 957, 0.2, 'stand'),
  spotAt(-4486.4, 1012.2, 2.8, 'look'),
  spotAt(-4476.4, 953.6, -2.5, 'look'),
  // On the benches of the tea house.
  ...(
    [
      [-3.2, 1.75],
      [0.5, 2.35],
      [3.4, 1.75],
    ] as const
  ).map(([x, z]) => {
    const [wx, wz] = layOut(TEA_GARDEN, 0).out(...HOUSE.at);
    const [px, pz] = layOut({ x: wx, y: AY, z: wz }, HOUSE.yaw).out(x, z);
    return { ...spotAt(px, pz, HOUSE.yaw, 'sit'), y: AY + 0.16 };
  }),
  // And whoever pours it.
  ...[[0.9, -2.8]].map(([x, z]) => {
    const [wx, wz] = layOut(TEA_GARDEN, 0).out(...HOUSE.at);
    const [px, pz] = layOut({ x: wx, y: AY, z: wz }, HOUSE.yaw).out(x!, z!);
    return { ...spotAt(px, pz, HOUSE.yaw, 'stand'), y: AY + 0.16 };
  }),
]);

function* build(host: WorldHost, tools: ParkTools): Building<ParkPlace> {
  const at = TEA_GARDEN;
  const roll = dice(1894);
  const groundY = (x: number, z: number): number => host.groundAt(at.x + x, at.z + z) - at.y;
  const b = new PlaceBuilder();
  // What lies behind the fence, which nobody sees who is not in the garden or at its gate.
  const low = new PlaceBuilder();
  yield* garden(low, groundY, roll);
  yield;
  bridge(low, DRUM, 18, paint(0x6b3423), paint(0x7c4430));
  bridge(low, LONG, 16, WOOD, paint(0x8a6846));
  pagoda(b);
  yield;
  gate(b, GATE.at, GATE.yaw, TIMBER, 3.6, 2);
  gate(b, SOUTH_GATE, 2.6, TIMBER, 2.7, 1.5);
  gate(b, TEMPLE_GATE.at, TEMPLE_GATE.yaw, VERMILION, 3.7, 2.1);
  yield;
  teaHouse(b);
  buddha(low);
  yield;
  for (const [x, z, high] of CLOUDS) cloudPine(b, x, z, high, roll);
  for (const [x, z, high, wears] of TREES) tree(b, x, z, high, wears, roll);
  yield;
  // The bamboo fence round it, open at both gates and where the drive comes by the back.
  const solids: Blocker[] = [];
  const edge = TEA_GARDEN_EDGE.map(([x, z]) => here(x, z));
  for (let i = 0; i < edge.length; i += 1) {
    const [p, q] = [edge[i]!, edge[(i + 1) % edge.length]!];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const pieces = Math.round(long / 2.6);
    for (let k = 0; k < pieces; k += 1) {
      const [t, u] = [k / pieces, (k + 1) / pieces];
      const [x0, z0, x1, z1] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; // prettier-ignore
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      if ([GATE.at, SOUTH_GATE].some(([gx, gz]) => Math.hypot(gx - mx, gz - mz) < 9)) continue;
      const [y0, y1] = [groundY(x0, z0), groundY(x1, z1)];
      const wears = BAMBOO[(i + k) % 3]!;
      b.quad([x0, y0, z0], [x1, y1, z1], [x1, y1 + 1.7, z1], [x0, y0 + 1.7, z0], wears);
      b.quad([x1, y1, z1], [x0, y0, z0], [x0, y0 + 1.7, z0], [x1, y1 + 1.7, z1], wears);
      strut(b, [x0, y0, z0], [x0, y0 + 1.85, z0], 0.12, DARK_WOOD, 3);
      strut(b, [x0, y0 + 1.7, z0], [x1, y1 + 1.7, z1], 0.1, BAMBOO[1]!, 3);
      solids.push(layOut(at, 0).fence(x0, z0, x1, z1, Math.max(y0, y1) + 1.8, 0.24));
    }
  }
  yield;
  const body = putUp(host, 'tea-garden', b.finish(), at);
  yield;
  const inside = putUp(host, 'tea-garden-in', low.finish(), at);
  yield;
  const waterY = at.y + 0.045;
  const shoal = createShoal(host, TEA_CHANNEL, waterY);
  yield;

  const block = (x: number, z: number, w: number, d: number, high: number): void => {
    solids.push(solid(at, x, z, w, d, high));
  };
  block(PAGODA[0], PAGODA[1], 8.4, 8.4, 9);
  block(BUDDHA[0], BUDDHA[1], 2.3, 2.3, 3);
  const laid = (spot: Spot2, yaw: number): ReturnType<typeof layOut> => layOut({ x: at.x + spot[0], y: at.y, z: at.z + spot[1] }, yaw); // prettier-ignore
  const house = laid(HOUSE.at, HOUSE.yaw);
  solids.push(house.solid(-2.7, -2.4, 2.7, -1.6, 1.2), house.solid(-4.3, -3.9, 4.3, -3.4, 3));
  for (const [x, z] of [[-3.2, 1.6], [0, 2.2], [3.2, 1.6]] as const) solids.push(house.solid(x - 1, z - 0.4, x + 1, z + 0.4, 0.55)); // prettier-ignore
  for (const [spot, yaw, half] of [
    [GATE.at, GATE.yaw, 2],
    [SOUTH_GATE, 2.6, 1.5],
    [TEMPLE_GATE.at, TEMPLE_GATE.yaw, 2.1],
  ] as const) {
    // prettier-ignore
    const place = laid(spot, yaw);
    for (const s of [1, -1]) {
      const [p, q] = [s * (half - 0.2), s * (half + 3.2)];
      solids.push(place.solid(Math.min(p, q), -0.3, Math.max(p, q), 0.3, 4));
    }
  }
  // Nobody goes over the side of a bridge.
  for (const span of [DRUM, LONG]) {
    const yaw = Math.atan2(span.to[0] - span.from[0], span.to[1] - span.from[1]);
    const long = Math.hypot(span.to[0] - span.from[0], span.to[1] - span.from[1]);
    const place = laid(span.from, yaw);
    for (const s of [1, -1]) {
      const x = s * (span.wide / 2 + 0.05);
      solids.push(place.fence(x, 0.2, x, long - 0.2, span.rise + 0.9, 0.14));
    }
  }

  let glow = 1;
  let isHigh = false;
  let sippedS = 99;
  const floorAt = (wx: number, wz: number): number | null => {
    const [x, z] = [wx - at.x, wz - at.z];
    for (const span of [DRUM, LONG]) {
      const y = deckAt(span, x, z);
      if (y !== null) return at.y + 0.07 + y;
    }
    const [hx, hz] = house.into(wx, wz);
    return Math.abs(hx) < 4.5 && Math.abs(hz) < 4 ? at.y + 0.16 : null;
  };
  const nearWater = (x: number, z: number): Spot2 | null => {
    // In front of him, at the nearest place that the fish can come to.
    let best: Spot2 | null = null;
    let away = 4.2;
    for (const [px, pz] of [
      [-4456, 971],
      [-4465, 973.4],
      [-4470, 979],
      [-4461, 971.6],
    ] as const) {
      // prettier-ignore
      const d = Math.hypot(px - x, pz - z);
      if (d < away) [best, away] = [[px, pz], d];
    }
    return best;
  };
  const buy: Spot = {
    prompt: `to have some tea, $${TEA_COST}`,
    run: () => {
      if (!host.wallet.spend(TEA_COST)) {
        host.note(`Tea is $${TEA_COST}`);
        return;
      }
      if (!host.inventory.add('coffee')) host.wallet.refund(TEA_COST);
      playSound(host.mixer, kettle(), 0.5);
      sippedS = 0;
    },
  };
  let feedAt: Spot2 = [0, 0];
  const feed: Spot = {
    prompt: 'to feed the koi',
    run: () => {
      const [x, z] = feedAt;
      tools.toss('crumbs', { x, y: waterY, z }, () => {
        shoal.feed(x, z);
      });
    },
  };
  return {
    meshes: [body.mesh, inside.mesh, shoal.puppets.mesh],
    solids,
    surface: 'pavement',
    landAt(x, z, y): number | null {
      const floor = floorAt(x, z);
      return floor === null || floor > y + 1.1 ? null : floor;
    },
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1.25, 2, now.deltaS);
      body.light(glow);
      inside.light(glow);
      sippedS += now.deltaS;
      const isNear = Math.hypot(now.x - at.x, now.z - at.z) < INSIDE_M;
      inside.mesh.visible = isNear;
      shoal.puppets.mesh.visible = isNear;
      if (isNear) shoal.step(now);
      const isUp = now.y > at.y + DRUM.rise - 0.35 && deckAt(DRUM, now.x - at.x, now.z - at.z) !== null; // prettier-ignore
      // From the top there is the whole garden, and a chime for having come up.
      if (isUp && !isHigh) host.mixer.cue('windChime', { strength: 0.5 });
      isHigh = isUp;
    },
    offer(now): Spot | null {
      if (!now.onFoot) return null;
      const [x, z] = house.into(now.x, now.z);
      if (Math.abs(x) < 2.6 && z > -1.7 && z < 0.4 && sippedS > 1.5) return buy;
      const water = nearWater(now.x, now.z);
      if (water === null) return null;
      feedAt = water;
      return feed;
    },
  };
}

export const TEA_GARDEN_SITE: ParkSite = Object.freeze({
  name: 'tea-garden',
  x: TEA_GARDEN.x - 10,
  z: TEA_GARDEN.z + 5,
  seenM: 240,
  build,
});

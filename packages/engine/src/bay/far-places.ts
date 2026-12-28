/**
 * What people put on the horizon of San Francisco: the two bridges, the mast on the hill, the port,
 * the bell tower, the lighthouse. Each in its own place and at its own height, in a few strokes.
 *
 * All of it is in the game's metres; the places were converted from the public maps that
 * `scripts/bay-round.mjs` names.
 */

import type { FarShape, Point } from './far-shape.js';

const ORANGE = 0xb8402c;
const STEEL = 0x8f979c;
const PALE = 0xd9d6cc;
const STONE = 0xcfc6b2;
const GLASS = 0x7f93a3;
const LAMP = 0xffd9a0;
const WHITE_LAMP = 0xfff1d6;
const RED_LAMP = 0xff3a28;

const between = (a: Point, b: Point, t: number, y?: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  y ?? a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** The cable between two tower tops, hanging down to just above the road, in straight pieces. */
function hung(shape: FarShape, a: Point, b: Point, lowY: number, wide: number, hex: number): void {
  const pieces = 7;
  const points = Array.from({ length: pieces + 1 }, (_, n) => {
    const t = n / pieces;
    const sag = 1 - (2 * t - 1) ** 2;
    const top = a[1] + (b[1] - a[1]) * t;
    return between(a, b, t, top - (top - lowY) * sag);
  });
  shape.path(points, wide, hex);
}

/** A tower of two legs across the road, with the cross pieces that hold them apart. */
function tower(
  shape: FarShape,
  at: Point,
  topY: number,
  across: Point,
  wide: number,
  hex: number,
): void {
  const leg = (side: number, y: number): Point => [
    at[0] + across[0] * side,
    y,
    at[2] + across[2] * side,
  ];
  for (const side of [-1, 1]) shape.stroke(leg(side, 0), leg(side, topY), wide, hex);
  for (const share of [0.36, 0.55, 0.73, 0.88, 0.99]) {
    shape.stroke(leg(-1, topY * share), leg(1, topY * share), wide * 0.75, hex);
  }
}

function goldenGate(shape: FarShape): void {
  const south: Point = [-5149, 67, -3909];
  const north: Point = [-5316, 67, -5190];
  const homeEnd = between(south, north, -0.29);
  const farEnd = between(south, north, 1.28);
  // The road runs nearly north, so its two sides are east and west of it.
  const across: Point = [13.5, 0, -1.8];
  shape.stroke(between(homeEnd, south, -0.35, 58), homeEnd, 9, ORANGE);
  shape.stroke(homeEnd, farEnd, 9, ORANGE);
  for (const at of [south, north]) {
    tower(shape, at, 227, across, 11, ORANGE);
    shape.lamp([at[0], 234, at[2]], RED_LAMP, 2.4, 2.6);
  }
  const top = (at: Point): Point => [at[0], 224, at[2]];
  for (const side of [-1, 1]) {
    const off = (at: Point): Point => [at[0] + across[0] * side, at[1], at[2] + across[2] * side];
    hung(shape, off(top(south)), off(top(north)), 71, 2.2, ORANGE);
    shape.stroke(off(homeEnd), off(top(south)), 2.2, ORANGE);
    shape.stroke(off(top(north)), off(farEnd), 2.2, ORANGE);
  }
  for (let n = 0; n <= 26; n += 1) shape.lamp(between(homeEnd, farEnd, n / 26, 72), LAMP, 1.5);
}

function bayBridge(shape: FarShape): void {
  const home: Point = [2751, 58, -1104];
  const island: Point = [4774, 58, -3494];
  const across: Point = [10.5, 0, 9];
  const at = (t: number, y: number): Point => between(home, island, t, y);
  // It comes down into the streets, where the houses of Rincon Hill hide the end of it.
  shape.stroke([2430, 26, -724], home, 10, STEEL);
  shape.stroke(home, island, 10, STEEL);
  shape.stroke(at(0.485, 0), at(0.485, 78), 26, PALE);
  for (const [a, b, start, end] of [
    [0.16, 0.37, 0.02, 0.485],
    [0.6, 0.81, 0.485, 0.98],
  ] as const) {
    for (const t of [a, b]) {
      tower(shape, at(t, 0), 158, across, 8, STEEL);
      shape.lamp(at(t, 164), RED_LAMP, 2.2, 2.1);
    }
    hung(shape, at(a, 156), at(b, 156), 64, 2.6, STEEL);
    shape.stroke(at(start, 62), at(a, 156), 2.6, STEEL);
    shape.stroke(at(b, 156), at(end, 62), 2.6, STEEL);
  }
  // The lights on its cables, which are all of it that there is to see at night.
  for (let n = 0; n <= 56; n += 1) {
    const t = n / 56;
    const [a, b] = t < 0.485 ? [0.16, 0.37] : [0.6, 0.81];
    const [start, end] = t < 0.485 ? [0.02, 0.485] : [0.485, 0.98];
    const mid = (2 * (t - a)) / (b - a) - 1;
    const y =
      t < a
        ? 62 + (94 * Math.max(0, t - start)) / (a - start)
        : t > b
          ? 62 + (94 * Math.max(0, end - t)) / (end - b)
          : 64 + 92 * mid * mid;
    shape.lamp(at(t, y), WHITE_LAMP, 1.8);
    if (n % 2 === 0) shape.lamp(at(t, 59), LAMP, 1.4);
  }
  // Beyond the island it is another bridge: one white mast, and then a long low road.
  const leaves: Point = [5141, 52, -3923];
  const mast: Point = [5337, 0, -4043];
  const low: Point = [7500, 16, -4746];
  const shore: Point = [8060, 7, -4830];
  shape.path([leaves, [5607, 47, -4256], [6119, 40, -4449], low, shore], 13, PALE);
  shape.stroke(mast, [mast[0], 160, mast[2]], 7, PALE);
  shape.stroke([mast[0], 158, mast[2]], [5141, 54, -3923], 2, PALE);
  shape.stroke([mast[0], 158, mast[2]], [5650, 48, -4270], 2, PALE);
  for (let n = 1; n < 9; n += 1) {
    const foot = between([5700, 44, -4290], low, n / 9);
    shape.stroke([foot[0], 0, foot[2]], foot, 10, STONE);
  }
  for (let n = 0; n <= 22; n += 1) shape.lamp(between([5607, 54, -4256], shore, n / 22), LAMP, 1.5);
}

/** A crane of the port: two legs, the arm over the water and the stay that holds it. */
function crane(shape: FarShape, x: number, z: number, armX: number, armZ: number): void {
  const at = (t: number, y: number): Point => [x + armX * t, y, z + armZ * t];
  shape.stroke(at(0, 0), at(0, 72), 4, PALE);
  shape.stroke(at(-0.45, 0), at(-0.45, 46), 4, PALE);
  shape.stroke(at(-0.75, 44), at(1, 48), 4.5, PALE);
  shape.stroke(at(0, 72), at(0.9, 48), 2, PALE);
  shape.stroke(at(0, 72), at(-0.7, 45), 2, PALE);
  shape.lamp(at(0, 76), RED_LAMP, 1.6, 1.7);
}

function port(shape: FarShape): void {
  for (let n = 0; n < 6; n += 1) crane(shape, 8480 + n * 190, -3480 + n * 24, -26, -58);
  for (let n = 0; n < 5; n += 1) crane(shape, 8760 + n * 330, -1760 + n * 20, -14, 60);
  for (let n = 0; n < 26; n += 1) {
    shape.lamp([8500 + ((n * 211) % 2600), 30, -3300 + ((n * 577) % 1500)], LAMP, 1.7);
  }
}

/** Tall houses as posts: where, how high, how wide. */
type Block = readonly [x: number, z: number, height: number, wide: number];
const OAKLAND: readonly Block[] = Object.freeze([
  [12780, -2960, 105, 44], [12850, -2840, 123, 40], [12930, -3010, 95, 48], [13010, -2860, 116, 36],
  [13080, -3080, 88, 50], [13230, -3300, 120, 62], [13330, -3420, 108, 44], [13150, -3420, 82, 40],
  [12700, -2760, 70, 46], [13060, -2660, 62, 54],
] as const); // prettier-ignore
const EMERYVILLE: readonly Block[] = Object.freeze([
  [10180, -6020, 92, 44], [10260, -6260, 78, 40], [10900, -5680, 52, 60],
] as const); // prettier-ignore
/** The towers of the city, for whoever looks back at them from the south. */
const DOWNTOWN: readonly Block[] = Object.freeze([
  [1955, -963, 326, 46], [1230, -1720, 237, 52], [1390, -1500, 180, 60], [1620, -1290, 170, 60],
  [1800, -1500, 165, 56], [2060, -830, 190, 40], [2200, -760, 185, 44], [1500, -900, 150, 60],
  [1100, -1200, 140, 64], [2340, -640, 170, 36], [820, -900, 130, 60], [1720, -620, 125, 60],
] as const); // prettier-ignore

function blocks(shape: FarShape, all: readonly Block[], hex: number, fromM = 0): void {
  for (const [x, z, height, wide] of all) {
    shape.stroke([x, 0, z], [x, height, z], wide, hex, fromM);
    if (fromM > 0) continue;
    for (let n = 0; n < 4; n += 1) {
      shape.lamp([x + ((n * 17) % wide) - wide / 2, height * (0.3 + 0.17 * n), z], LAMP, 1.5);
    }
  }
}

function sutroTower(shape: FarShape): void {
  const [x, z, foot, top] = [-2958, 2635, 238, 552];
  const legs = [0, 1, 2].map((n) => (n * 2 * Math.PI) / 3 + 0.5);
  const at = (angle: number, wide: number, y: number): Point => [
    x + Math.cos(angle) * wide,
    foot + (top - foot) * y,
    z + Math.sin(angle) * wide,
  ];
  // Wide at the foot, narrow at the waist, a little wider again at the top, and three masts on it.
  const waist = [
    [23, 0],
    [15, 0.3],
    [10.5, 0.55],
    [13, 0.76],
  ] as const;
  for (const angle of legs) {
    shape.path(
      waist.map(([wide, y]) => at(angle, wide, y)),
      5,
      0xc06a4a,
    );
    shape.stroke(at(angle, 13, 0.76), at(angle, 13, 1), 3, PALE);
  }
  for (const [n, [wide, y]] of waist.entries()) {
    if (n === 0) continue;
    legs.forEach((angle, i) => {
      shape.stroke(at(angle, wide, y), at(legs[(i + 1) % 3] ?? 0, wide, y), 4, 0xc06a4a);
    });
  }
  for (const y of [0.3, 0.55, 0.76, 1.01]) shape.lamp(at(0.5, 8, y), RED_LAMP, 2.6, 1.9);
}

function alcatraz(shape: FarShape): void {
  shape.stroke([-400, 48, -5350], [-250, 48, -5290], 20, STONE);
  shape.stroke([-225, 30, -5278], [-225, 66, -5278], 6, PALE);
  shape.stroke([-470, 28, -5400], [-430, 28, -5385], 16, STONE);
  shape.lamp([-225, 69, -5278], WHITE_LAMP, 3.2, 5);
}

/** What stands behind everything: `./far-land.ts` draws it before the world. */
export function drawFarTowns(shape: FarShape): void {
  blocks(shape, OAKLAND, GLASS);
  blocks(shape, EMERYVILLE, GLASS);
  port(shape);
  // The bell tower over Berkeley, and the clock face it has on every side.
  shape.stroke([14195, 60, -10381], [14195, 146, -10381], 11, PALE);
  shape.stroke([14195, 146, -10381], [14195, 158, -10381], 6, PALE);
  shape.lamp([14195, 138, -10381], WHITE_LAMP, 2.4);
}
export function drawDowntown(shape: FarShape): void {
  blocks(shape, DOWNTOWN, GLASS, 3400);
}
export function drawMast(shape: FarShape): void {
  sutroTower(shape);
}

/** What stands in the water, with the model's own houses before it and its water round it. */
export function drawBridges(shape: FarShape): void {
  goldenGate(shape);
  alcatraz(shape);
  bayBridge(shape);
}

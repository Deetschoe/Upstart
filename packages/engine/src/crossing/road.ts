/**
 * US 101 below the bridge as it is seen from there: eight lanes of worn concrete, a barrier
 * between them, a brown wall with a bank behind it in the west, the exit that climbs away in the
 * east and the planted slope up to San Bruno Avenue.
 */

import type { Building } from '../sights/scene.js';
import type { Point, Steel } from '../bridge/steel.js';
import { NODE, WALL_Z, type Cutting } from './ground.js';
import { PAINT } from './paint.js';
import {
  LAID,
  RAMP_HALF_M,
  RAMP_Z,
  ROAD,
  STATIONS,
  awayFromWay,
  headingAt,
  placeAt,
  rampAt,
} from './plan.js';

/** How far the drawn ground goes on under the city's, and how far down. */
const LIP_M = 0.7;
const LIP_DOWN_M = 0.35;
const EDGE_LINE_M = 0.15;
/** Posts every so many stations, on the side the numbers say. */
const LAMP_EVERY = 9;
const LAMP_HIGH_M = 10.5;
const LAMP_OUT_M = 3;
/** Nothing is planted nearer to the bridge than this. */
const CLEAR_M = 3.4;

/** A number from nought to one that is always the same for the same two. */
export function chance(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Strips of the road from the middle out: where each ends, and its paint. */
function strips(): readonly (readonly [to: number, hex: number, isDash: boolean])[] {
  const { barrierHalfM, laneFrom, laneM, lanes } = ROAD;
  const list: [number, number, boolean][] = [
    [barrierHalfM, PAINT.barrier, false],
    [laneFrom - EDGE_LINE_M, PAINT.shoulder, false],
    [laneFrom, PAINT.yellow, false],
  ];
  for (let lane = 0; lane < lanes; lane += 1) {
    const from = laneFrom + lane * laneM;
    list.push([from + 1.1, PAINT.concrete, false], [from + 2.3, PAINT.concreteWorn, false]);
    list.push([from + laneM - EDGE_LINE_M, PAINT.concrete, false]);
    list.push([from + laneM, lane + 1 < lanes ? PAINT.concrete : PAINT.line, lane + 1 < lanes]);
  }
  return list;
}

/** Where the lamps over the road are: at which cross section, and on which side. */
export const LAMPS: readonly { readonly i: number; readonly side: 1 | -1 }[] = Object.freeze(
  Array.from({ length: Math.floor((LAID.to - LAID.from) / LAMP_EVERY) }, (_, n) => ({
    i: LAID.from + 4 + n * LAMP_EVERY,
    side: n % 2 === 0 ? (1 as const) : (-1 as const),
  })).filter(({ i }) => Math.abs(i - 56) > 3),
);

export function* freeway(steel: Steel, cutting: Cutting): Building<void> {
  const at = (i: number, u: number, up = 0): Point => {
    const [x, z] = placeAt(i, u);
    return [x, cutting.heightOn({ s: i, u }) + up, z];
  };
  const shine = (x: number, _y: number, z: number): number => {
    let most = 0;
    for (const { i, side } of LAMPS) {
      const [lx, lz] = placeAt(i, side * (ROAD.east - LAMP_OUT_M));
      most = Math.max(most, 1 - Math.hypot(x - lx, z - lz) / 24);
    }
    return most * most * 0.62;
  };
  /** A piece of ground from one cross section to the next. */
  const band = (i: number, from: number, to: number, hex: number, up = 0): void => {
    steel.quad(at(i, from, up), at(i + 1, from, up), at(i + 1, to, up), at(i, to, up), hex);
  };
  const half = strips();
  for (let i = LAID.from; i < LAID.to; i += 1) {
    const section = cutting.sections[i - LAID.from];
    const next = cutting.sections[i + 1 - LAID.from];
    if (section === undefined || next === undefined) continue;
    const z = STATIONS[i]?.z ?? 0;
    steel.lit(shine, PAINT.lamplight, () => {
      for (const side of [-1, 1] as const) {
        let from = 0;
        const edge = side < 0 ? -ROAD.west : ROAD.east;
        for (const [to, hex, isDash] of [...half, [edge, PAINT.shoulder, false] as const]) {
          const ink = isDash && i % 3 === 0 ? PAINT.line : hex;
          if (side < 0) band(i, -to, -from, ink);
          else band(i, from, to, ink);
          from = to;
        }
      }
    });
    const node = (which: number, isNext: boolean, up = 0): Point => {
      const j = isNext ? i + 1 : i;
      const u = (isNext ? next : section).us[which] ?? 0;
      const [x, pz] = placeAt(j, u);
      return [x, ((isNext ? next : section).ys[which] ?? 0) + up, pz];
    };
    const face = (from: number, hex: number): void => {
      steel.quad(node(from, false), node(from, true), node(from + 1, true), node(from + 1, false), hex); // prettier-ignore
    };
    const isCut = z > 1750 && z < 2085;
    const green = (n: number): number => {
      const k = chance(i, n);
      // Shades of one lawn: any farther apart and it is a quilt.
      if (!isCut) return k < 0.5 ? PAINT.grassDry : PAINT.straw;
      return k < 0.34 ? PAINT.grassPale : k < 0.72 ? PAINT.grass : PAINT.grassDeep;
    };
    face(NODE.west, green(1));
    face(NODE.bank, green(2));
    face(NODE.wallTop, isCut ? PAINT.ivyDeep : PAINT.shoulder);
    exit(i, z, band);
    face(NODE.rampEast, isCut ? PAINT.barrierDeep : PAINT.soil);
    face(NODE.foot, green(3));
    face(NODE.slope, green(4));
    // Under the edge of the city, so that no line of sky shows between the two.
    const lip = (which: number, side: 1 | -1): void => {
      const far = (isNext: boolean): Point => {
        const u = ((isNext ? next : section).us[which] ?? 0) + side * LIP_M;
        const [x, pz] = placeAt(isNext ? i + 1 : i, u);
        return [x, ((isNext ? next : section).ys[which] ?? 0) - LIP_DOWN_M, pz];
      };
      const [a, b] = [node(which, false), node(which, true)];
      if (side < 0) steel.quad(far(false), far(true), b, a, PAINT.soil);
      else steel.quad(a, b, far(true), far(false), PAINT.soil);
    };
    lip(NODE.west, -1);
    lip(NODE.east, 1);
    if (i % 12 === 0) yield;
  }
  yield;
  barrier(steel, at);
  westWall(steel, at, cutting);
  yield;
  signs(steel, at);
  for (const lamp of LAMPS) lampPost(steel, at, lamp.i, lamp.side);
  yield;
  yield* planting(steel, cutting);
}

/** Exit 433A between the road and the slope: its lane, the gore, and a wall where it has risen. */
function exit(
  i: number,
  z: number,
  band: (i: number, from: number, to: number, hex: number, up?: number) => void,
): void {
  const outer = Math.max(ROAD.east + 0.3, rampAt(z) + RAMP_HALF_M);
  if (z <= RAMP_Z.from || z >= RAMP_Z.to) {
    band(i, ROAD.east, ROAD.east + 0.3, PAINT.shoulder);
    return;
  }
  const inner = Math.max(ROAD.east, rampAt(z) - RAMP_HALF_M);
  if (inner > ROAD.east + 0.05) band(i, ROAD.east, inner, i % 2 === 0 ? PAINT.line : PAINT.shoulder); // prettier-ignore
  band(i, inner, Math.max(inner + 0.1, outer - 0.6), PAINT.asphalt);
  band(i, Math.max(inner + 0.1, outer - 0.6), Math.max(inner + 0.2, outer - 0.45), PAINT.line);
  band(i, Math.max(inner + 0.2, outer - 0.45), outer, PAINT.asphalt);
}

/** The wedge between the two directions. */
function barrier(steel: Steel, at: (i: number, u: number, up?: number) => Point): void {
  const { barrierHalfM: w, barrierHighM: h } = ROAD;
  const rows: readonly (readonly [number, number])[] = [[-w, 0], [-w * 0.62, 0.3], [-w * 0.4, h], [w * 0.4, h], [w * 0.62, 0.3], [w, 0]]; // prettier-ignore
  for (let i = LAID.from; i < LAID.to; i += 1) {
    for (let n = 1; n < rows.length; n += 1) {
      const [a, b] = [rows[n - 1], rows[n]];
      if (a === undefined || b === undefined) continue;
      steel.quad(
        at(i, ...a),
        at(i + 1, ...a),
        at(i + 1, ...b),
        at(i, ...b),
        n === 3 ? PAINT.barrier : i % 2 === 0 ? PAINT.barrierDeep : PAINT.barrier,
      );
    }
  }
}

/** How high over the road the brown wall stands at a cross section. */
export function wallTopY(cutting: Cutting, i: number): number {
  const section = cutting.sections[i - LAID.from];
  if (section === undefined) return 0;
  const [bank = 0, road = 0] = [section.ys[NODE.wallTop], section.ys[NODE.road]];
  return Math.max(road + 2.3, bank + 0.55);
}
export const hasWall = (i: number): boolean => {
  const z = STATIONS[i]?.z ?? 0;
  return z > WALL_Z.from && z < WALL_Z.to;
};

function westWall(
  steel: Steel,
  at: (i: number, u: number, up?: number) => Point,
  cutting: Cutting,
): void {
  const [face, back] = [ROAD.west + 0.04, ROAD.west - 0.3];
  for (let i = LAID.from; i < LAID.to; i += 1) {
    if (!hasWall(i) || !hasWall(i + 1)) continue;
    const [ya, yb] = [wallTopY(cutting, i), wallTopY(cutting, i + 1)];
    const top = (j: number, u: number, y: number): Point => {
      const [x, z] = placeAt(j, u);
      return [x, y, z];
    };
    const mid = (j: number, y: number): Point => {
      const foot = at(j, face);
      return [foot[0], foot[1] + (y - foot[1]) * 0.5, foot[2]];
    };
    // Boards in two courses, so that a hundred metres of it are not one brown sheet.
    steel.quad(at(i + 1, face), at(i, face), mid(i, ya), mid(i + 1, yb), i % 2 === 0 ? PAINT.wall : PAINT.wallDeep); // prettier-ignore
    steel.quad(mid(i + 1, yb), mid(i, ya), top(i, face, ya), top(i + 1, face, yb), i % 2 === 0 ? PAINT.wallDeep : PAINT.wall); // prettier-ignore
    steel.quad(top(i, back, ya), top(i + 1, back, yb), top(i + 1, face, yb), top(i, face, ya), PAINT.wallCap); // prettier-ignore
    steel.quad(at(i, back, -0.3), at(i + 1, back, -0.3), top(i + 1, back, yb), top(i, back, ya), PAINT.wallDeep); // prettier-ignore
    const post = at(i, face + 0.05);
    steel.bar(post, [post[0], ya + 0.06, post[2]], 0.3, PAINT.wallCap, 4);
    if (!hasWall(i - 1) || !hasWall(i + 2)) {
      const j = hasWall(i - 1) ? i + 1 : i;
      const y = j === i ? ya : yb;
      const ends = [at(j, back, -0.3), at(j, face), top(j, face, y), top(j, back, y)] as const;
      steel.quad(...ends, PAINT.wallCap);
      steel.quad(ends[3], ends[2], ends[1], ends[0], PAINT.wallCap);
    }
  }
}

function lampPost(
  steel: Steel,
  at: (i: number, u: number, up?: number) => Point,
  i: number,
  side: 1 | -1,
): void {
  const foot = at(i, side * (side < 0 ? -ROAD.west - 0.45 : ROAD.east + 0.15));
  const head: Point = [foot[0], foot[1] + LAMP_HIGH_M, foot[2]];
  const over = at(i, side * (ROAD.east - LAMP_OUT_M));
  const end: Point = [over[0], foot[1] + LAMP_HIGH_M + 0.7, over[2]];
  steel.bar([foot[0], foot[1] - 0.6, foot[2]], head, 0.2, PAINT.steel, 6);
  steel.bar(head, end, 0.11, PAINT.steel, 4);
  steel.bar(end, [end[0] * 1.2 - head[0] * 0.2, end[1], end[2] * 1.2 - head[2] * 0.2], 0.34, PAINT.steel, 4, 0.16); // prettier-ignore
  const y = end[1] - 0.1;
  const [r, x, z] = [0.2, end[0] * 1.1 - head[0] * 0.1, end[2] * 1.1 - head[2] * 0.1];
  steel.quad([x - r, y, z - r], [x + r, y, z - r], [x + r, y, z + r], [x - r, y, z + r], PAINT.lamp, 1.5); // prettier-ignore
}

/** Strokes of the few letters there are, in a box one wide and two high from its foot up. */
const STROKES: Readonly<Record<string, readonly (readonly number[])[]>> = Object.freeze({
  E: [[0, 0, 0, 2], [0, 2, 1, 2], [0, 1, 0.8, 1], [0, 0, 1, 0]],
  X: [[0, 0, 1, 2], [0, 2, 1, 0]],
  I: [[0.5, 0, 0.5, 2]],
  T: [[0.5, 0, 0.5, 2], [0, 2, 1, 2]],
  A: [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.2, 0.7, 0.8, 0.7]],
  '4': [[0.75, 0, 0.75, 2], [0.75, 2, 0, 0.6], [0, 0.6, 1, 0.6]],
  '3': [[0, 2, 1, 2], [1, 2, 1, 0], [1, 0, 0, 0], [0.25, 1.05, 1, 1.05]],
  '>': [[0, 0, 1, 1.2], [1, 1.2, 0.35, 1.2], [1, 1.2, 1, 0.45]],
}); // prettier-ignore

/**
 * A board that faces somebody who comes the way `headingRad` looks, written on.
 *
 * @param middle Of its lower edge.
 */
function board(
  steel: Steel,
  middle: Point,
  headingRad: number,
  size: readonly [wide: number, high: number],
  lines: readonly (readonly [text: string, up: number, tall: number])[],
): void {
  const [sin, cos] = [Math.sin(headingRad), Math.cos(headingRad)];
  // To the right of whoever reads it, up, and towards them.
  const at = (right: number, up: number, near = 0): Point => [
    middle[0] - cos * right - sin * near,
    middle[1] + up,
    middle[2] + sin * right - cos * near,
  ];
  const [w, h] = [size[0] / 2, size[1]];
  steel.quad(at(-w, 0), at(w, 0), at(w, h), at(-w, h), PAINT.line);
  steel.quad(at(w, 0, -0.06), at(-w, 0, -0.06), at(-w, h, -0.06), at(w, h, -0.06), PAINT.signBack);
  const e = 0.09;
  steel.lit(() => 0.5, 0xffffff, () => {
    steel.quad(at(e - w, e, 0.02), at(w - e, e, 0.02), at(w - e, h - e, 0.02), at(e - w, h - e, 0.02), PAINT.sign); // prettier-ignore
  }); // prettier-ignore
  for (const [text, up, tall] of lines) {
    const k = tall / 2;
    const step = k * 1.55;
    const from = -((text.length - 1) * step + k) / 2;
    [...text].forEach((letter, n) => {
      for (const [ax = 0, ay = 0, bx = 0, by = 0] of STROKES[letter] ?? []) {
        const [px, py] = [from + n * step + ax * k, up + ay * k];
        const [qx, qy] = [from + n * step + bx * k, up + by * k];
        const long = Math.hypot(qx - px, qy - py) || 1;
        const t = tall * 0.075;
        const [nx, ny] = [(-(qy - py) / long) * t, ((qx - px) / long) * t];
        const [ex, ey] = [((qx - px) / long) * t, ((qy - py) / long) * t];
        steel.quad(
          at(px - nx - ex, py - ny - ey, 0.045),
          at(qx - nx + ex, qy - ny + ey, 0.045),
          at(qx + nx + ex, qy + ny + ey, 0.045),
          at(px + nx - ex, py + ny - ey, 0.045),
          PAINT.line,
          0.9,
        );
      }
    });
  }
}

function signs(steel: Steel, at: (i: number, u: number, up?: number) => Point): void {
  // Over the lane on the right, a little before the bridge.
  const near = STATIONS.findIndex(({ z }) => z >= 1893);
  const foot = at(near, ROAD.east + 0.7);
  const over = at(near, ROAD.east - 6.4);
  const beam = foot[1] + 7.3;
  steel.bar(
    [foot[0], foot[1] - 0.5, foot[2]],
    [foot[0], beam + 0.5, foot[2]],
    0.42,
    PAINT.steel,
    6,
  );
  for (const up of [-0.45, 0.45]) {
    steel.bar([foot[0], beam + up, foot[2]], [over[0], beam + up, over[2]], 0.16, PAINT.steel, 4);
  }
  const north = headingAt(near) + Math.PI;
  const middle = at(near, ROAD.east - 4);
  const [sin, cos] = [Math.sin(north), Math.cos(north)];
  board(steel, [middle[0] - sin * 0.2, beam - 1.35, middle[2] - cos * 0.2], north, [4.4, 2.7], [
    ['EXIT', 1.62, 0.66],
    ['433A', 0.6, 0.72],
  ]); // prettier-ignore
  // In the gore itself, and the yellow diamonds beside the exit.
  const gore = STATIONS.findIndex(({ z }) => z >= 1772);
  const stand = at(gore, ROAD.east + 0.35);
  for (const side of [-0.6, 0.6]) {
    steel.bar([stand[0] + side, stand[1], stand[2]], [stand[0] + side, stand[1] + 1.5, stand[2]], 0.1, PAINT.steel, 4); // prettier-ignore
  }
  board(steel, [stand[0], stand[1] + 1.4, stand[2]], headingAt(gore) + Math.PI, [1.9, 1.5], [
    ['EXIT', 0.82, 0.38],
    ['>', 0.24, 0.5],
  ]); // prettier-ignore
  for (const z of [1800, 1830]) {
    const i = STATIONS.findIndex((one) => one.z >= z);
    const post = at(i, rampAt(z) + RAMP_HALF_M + 0.5);
    const y = post[1] + 2.5;
    steel.bar(post, [post[0], y + 0.4, post[2]], 0.08, PAINT.steel, 4);
    const way = headingAt(i) + Math.PI;
    const [s, c] = [Math.sin(way), Math.cos(way)];
    const corner = (right: number, up: number, close: number): Point => [post[0] - c * right - s * close, y + up, post[2] + s * right - c * close]; // prettier-ignore
    const r = 0.62;
    steel.quad(corner(0, -r, 0.07), corner(r, 0, 0.07), corner(0, r, 0.07), corner(-r, 0, 0.07), PAINT.diamond); // prettier-ignore
    steel.quad(corner(-r, 0, 0.05), corner(0, r, 0.05), corner(r, 0, 0.05), corner(0, -r, 0.05), PAINT.signBack); // prettier-ignore
  }
}

/** A round bush: a drum with a cap, squeezed and turned so that no two are alike. */
export function bush(steel: Steel, at: Point, r: number, high: number, seed: number): void {
  const hex = [PAINT.bush, PAINT.bushDeep, PAINT.bushPale][Math.floor(chance(seed, 3) * 3)] ?? 0;
  const top = [PAINT.bushPale, PAINT.bush, PAINT.grass][Math.floor(chance(seed, 5) * 3)] ?? 0;
  const ring = (k: number, up: number, turn: number): Point[] =>
    Array.from({ length: 6 }, (_, n) => {
      const a = -((n + turn + chance(seed, n) * 0.35) / 6) * Math.PI * 2;
      const reach = r * k * (0.86 + chance(seed, n + 9) * 0.28);
      return [at[0] + Math.cos(a) * reach, at[1] + up * high, at[2] + Math.sin(a) * reach];
    });
  const [foot, belly, crown] = [ring(0.72, -0.12, 0), ring(1, 0.42, 0), ring(0.55, 0.86, 0)];
  steel.walls(foot, belly, hex);
  steel.walls(belly, crown, hex);
  steel.lid(
    crown.map(([x, y, z], n): Point => [x, y + (n % 2) * 0.1 * high, z]),
    top,
  );
}

function tree(steel: Steel, at: Point, high: number, seed: number): void {
  const lean = (chance(seed, 1) - 0.5) * 1.2;
  const crown: Point = [at[0] + lean, at[1] + high * 0.55, at[2] + lean * 0.4];
  steel.bar([at[0], at[1] - 0.5, at[2]], crown, 0.34, PAINT.trunk, 5);
  bush(steel, crown, high * 0.27, high * 0.42, seed + 1);
  bush(steel, [crown[0] + high * 0.16, crown[1] - high * 0.08, crown[2] + 0.6], high * 0.19, high * 0.3, seed + 2); // prettier-ignore
  bush(steel, [crown[0] - high * 0.15, crown[1] + high * 0.02, crown[2] - 0.7], high * 0.18, high * 0.3, seed + 3); // prettier-ignore
}

/** Where the trunks stand, for whoever walks into one. */
export const TREES: readonly { readonly i: number; readonly u: number; readonly high: number }[] =
  Object.freeze(
    [
      [36, 27.5, 8], [41, 30, 9.5], [46, 26, 7], [66, 30, 9], [71, 34, 10.5], [77, 29.5, 8.5],
      [84, 28, 9], [35, -29, 8.5], [40, -31.5, 7], [70, -23.6, 7.5], [76, -24.4, 8.5], [83, -23.2, 7],
    ].map(([i = 0, u = 0, high = 0]) => ({ i, u, high })),
  ); // prettier-ignore

function* planting(steel: Steel, cutting: Cutting): Building<void> {
  let seed = 0;
  for (let i = LAID.from + 22; i < LAID.to - 14; i += 1) {
    const section = cutting.sections[i - LAID.from];
    if (section === undefined) continue;
    const z = STATIONS[i]?.z ?? 0;
    const spots: number[] = [];
    const [foot = 0, east = 0] = [section.us[NODE.foot], section.us[NODE.east]];
    // Thick on the slope below San Bruno Avenue, a few on the bank in the west.
    for (let n = 0; n < 3; n += 1) spots.push(foot + 0.9 + chance(i, n + 20) * (east - foot - 2));
    const west = section.us[NODE.west] ?? 0;
    if (chance(i, 31) < 0.7 && z > 1786) spots.push(-20.6 - chance(i, 32) * Math.max(0, -west - 22.5)); // prettier-ignore
    for (const u of spots) {
      seed += 1;
      const [x, pz] = placeAt(i + chance(seed, 7) - 0.5, u);
      const y = cutting.heightAt(x, pz);
      if (y === null || awayFromWay(x, pz) < CLEAR_M) continue;
      const r = 0.7 + chance(seed, 8) * 1.1;
      bush(steel, [x, y, pz], r, r * (0.9 + chance(seed, 9) * 0.6), seed);
    }
    if (i % 10 === 0) yield;
  }
  for (const { i, u, high } of TREES) {
    const [x, z] = placeAt(i, u);
    const y = cutting.heightAt(x, z);
    if (y !== null && awayFromWay(x, z) > CLEAR_M) tree(steel, [x, y, z], high, i * 3 + 100);
  }
}

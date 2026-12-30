/**
 * The floating homes of Mission Creek: twenty of them in a row at one long dock, no two alike,
 * with flower pots, kayaks and washing out. Their places are the map's; the rest is made up.
 */

import {
  LAMP,
  paint,
  parkBuilder,
  putUp,
  railing,
  type ParkPlace,
  type ParkSite,
} from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, layOut, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { write } from './letters.js';
import { streetOf } from './track.js';

/**
 * The dock runs north-east, so all of it is measured along that and out from the north bank:
 * `x` of a place here is metres along, `z` is metres towards the south bank.
 */
const R = Math.SQRT1_2;
const worldOf = (along: number, out: number): readonly [number, number] => [
  (along + out) * R,
  (out - along) * R,
];

const DOCK_OUT = 1987;
const DOCK_HALF = 0.95;
const DOCK_FROM = 744;
const DOCK_TO = 1089;
const DOCK_UP = 0.2;
const WATER_UP = -0.35;

/** Along, how wide, and how far out its two ends are. */
// prettier-ignore
const HOMES: readonly (readonly [number, number, number, number])[] = [
  [750.6, 14, 1976.8, 1983.1], [766.5, 11.6, 1977, 1983.4], [781.3, 12.2, 1977, 1984], [796.4, 11.8, 1975.4, 1981.8],
  [821.8, 5.2, 1974.6, 1985], [832.4, 4.6, 1973.2, 1985.2], [843.5, 3.8, 1974, 1985.2], [863, 4.6, 1973.4, 1985.4],
  [876.1, 5.6, 1974.4, 1985.4], [892.9, 5, 1976, 1985.4], [915.1, 4.2, 1976.4, 1985.4], [935.1, 4.4, 1974.8, 1985.4],
  [962.8, 5.8, 1976.2, 1985.4], [982.4, 5.4, 1976.4, 1985.4], [1003.5, 6, 1971.6, 1985.4], [1020.1, 4.8, 1973.4, 1984.6],
  [1031.5, 4.6, 1973.4, 1985.2], [1043.2, 5.6, 1968.8, 1985.2], [1054.4, 5.4, 1968.4, 1985.4], [1067.6, 5, 1965.4, 1983.4],
];
/** The little docks between them. */
// prettier-ignore
const FINGERS: readonly (readonly [number, number])[] = [
  [807.6, 1973.2], [818.4, 1974], [829.4, 1974.2], [840.5, 1974.8], [850.3, 1974.6], [860, 1973.2], [869.8, 1974.4],
  [879.6, 1976.4], [889.3, 1979.4], [908.5, 1977.6], [918.4, 1978], [928, 1977.2], [938.1, 1978], [947.1, 1977.6],
  [955.9, 1977.6], [966.5, 1978.4], [975.5, 1977.6], [986, 1977.6], [995.9, 1978], [1009.6, 1975.6], [1027.1, 1971],
  [1039.5, 1969.6], [1050.6, 1967.8], [1064.2, 1970.4], [1074.5, 1976.4],
];
const GANGWAYS = [817.2, 930.5, 1024.2] as const;
const HALF_AT = 924;

const BOARDS = paint(0x8f8578);
const BOARD_EDGE = paint(0x5d554b);
const FLOAT = paint(0x6d6c68);
const TRIM = paint(0xf0ede3);
const PANE = paint(0x33434b);
const LIT = paint(0x6a6553);
const DOOR_PAINTS = [0xc8452f, 0x2f6d8a, 0xe0a72e, 0x3f7a52, 0x7c3f6b] as const;
// prettier-ignore
const WALLS = [0x7f9aa3, 0x8a5a3c, 0xc4b28c, 0x4e6b5c, 0xa8453a, 0xd9d3c2, 0x5b6f86, 0x9b7a55, 0xcf9a4a, 0x6e6257] as const;
const ROOFS = [0x59605f, 0x6b4b3a, 0x7d8a8a, 0x44505a] as const;
const BLOOMS = [0xd8486a, 0xe8b23a, 0xc75bb0, 0xe7e3da, 0xd8603a] as const;

const window = (
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  isLit: boolean,
): void => {
  // prettier-ignore
  b.panel(x, y - 0.07, z, w + 0.16, h + 0.14, TRIM);
  if (!isLit) b.panel(x, y, z + 0.012, w, h, PANE);
  else
    b.shining(() => {
      b.panel(x, y, z + 0.012, w, h, LIT);
    });
};

/** A storey with windows round it: four walls from `y`, `w` wide and `d` deep. */
function storey(
  b: PlaceBuilder,
  y: number,
  w: number,
  d: number,
  high: number,
  wall: Paint,
  roll: () => number,
): void {
  // prettier-ignore
  for (const [turn, wide, deep] of [[0, w, d], [Math.PI / 2, d, w], [Math.PI, w, d], [-Math.PI / 2, d, w]] as const) // prettier-ignore
    b.at(0, y, 0, turn, () => {
      b.quad([-wide / 2, 0, deep / 2], [wide / 2, 0, deep / 2], [wide / 2, high, deep / 2], [-wide / 2, high, deep / 2], wall); // prettier-ignore
      const many = Math.max(1, Math.floor(wide / 2.1));
      for (let i = 0; i < many; i += 1) {
        const x = ((i + 0.5) / many - 0.5) * wide;
        if (turn === 0 && y < 1 && Math.abs(x) < 0.9) continue;
        if (roll() < 0.14) continue;
        const h = roll() < 0.3 ? 1.5 : 1.05;
        window(b, x, high * 0.36 - (h > 1.2 ? 0.3 : 0), deep / 2 + 0.02, Math.min(1.2, wide / many - 0.6), h, roll() < 0.55); // prettier-ignore
      }
    });
}

function gable(
  b: PlaceBuilder,
  y: number,
  w: number,
  d: number,
  up: number,
  roof: Paint,
  wall: Paint,
): void {
  // prettier-ignore
  const [x, z, eave] = [w / 2 + 0.25, d / 2 + 0.35, -0.12];
  b.quad([x, y + eave, z], [x, y + eave, -z], [0, y + up, -z], [0, y + up, z], roof);
  b.quad([-x, y + eave, -z], [-x, y + eave, z], [0, y + up, z], [0, y + up, -z], roof);
  b.quad([0, y + up - 0.03, z], [0, y + up - 0.03, -z], [x, y + eave - 0.03, -z], [x, y + eave - 0.03, z], TRIM); // prettier-ignore
  b.quad([0, y + up - 0.03, -z], [0, y + up - 0.03, z], [-x, y + eave - 0.03, z], [-x, y + eave - 0.03, -z], TRIM); // prettier-ignore
  const top = up - 0.1;
  b.triangle([-w / 2, y, d / 2], [w / 2, y, d / 2], [0, y + top, d / 2], wall);
  b.triangle([w / 2, y, -d / 2], [-w / 2, y, -d / 2], [0, y + top, -d / 2], wall);
}

/** Half a barrel, as over the workshop of who builds boats. */
function barrel(
  b: PlaceBuilder,
  y: number,
  w: number,
  d: number,
  up: number,
  roof: Paint,
  wall: Paint,
): void {
  // prettier-ignore
  const n = 8;
  const at = (i: number, z: number, more = 0.2): Point => {
    const a = (i / n) * Math.PI;
    return [Math.cos(a) * (w / 2 + more), y + Math.sin(a) * (up + more * 0.5), z];
  };
  const z = d / 2 + 0.3;
  for (let i = 0; i < n; i += 1) {
    b.quad(at(i, z), at(i, -z), at(i + 1, -z), at(i + 1, z), roof);
    b.triangle([0, y, d / 2], at(i, d / 2, 0), at(i + 1, d / 2, 0), wall);
    b.triangle([0, y, -d / 2], at(i + 1, -d / 2, 0), at(i, -d / 2, 0), wall);
  }
}

function pot(b: PlaceBuilder, x: number, y: number, z: number, roll: () => number): void {
  b.tin(x, y, z, 0.15, 0.2, 0.32, paint(choose(roll, [0xa9583a, 0x3f6c86, 0x8b8f8a], 0xa9583a)), { sides: 6, top: paint(0x3b2c20) }); // prettier-ignore
  ball(b, x, y + 0.48, z, [0.24, 0.24, 0.24], paint(0x4b7a41), 5, 3);
  const bloom = paint(choose(roll, BLOOMS, 0xd8486a));
  for (let i = 0; i < 3; i += 1)
    b.box(x + Math.sin(i * 2.1) * 0.17, y + 0.58, z + Math.cos(i * 2.1) * 0.17, 0.1, 0.1, 0.1, bloom); // prettier-ignore
}

function kayak(b: PlaceBuilder, x: number, y: number, z: number, yaw: number, hex: number): void {
  b.at(x, y, z, yaw, () => {
    ball(b, 0, 0, 0, [0.3, 0.17, 1.75], paint(hex), 6, 6);
    b.box(0, 0.13, 0, 0.36, 0.05, 0.75, paint(0x23282a));
  });
}

const KAYAKS = [0xd8452f, 0xe3a92f, 0x2f8a8a, 0x3f7fc0, 0x86b23c] as const;

/** A plastic flamingo. There is always one. */
function flamingo(b: PlaceBuilder, x: number, y: number, z: number): void {
  const pink = paint(0xee7fa5);
  strut(b, [x, y, z], [x, y + 0.5, z], 0.025, paint(0x4a4a4a), 3);
  ball(b, x, y + 0.6, z, [0.12, 0.13, 0.22], pink, 6, 4);
  strut(b, [x, y + 0.65, z + 0.16], [x, y + 0.95, z + 0.24], 0.06, pink, 4);
  b.box(x, y + 0.92, z + 0.3, 0.07, 0.08, 0.16, pink);
}

/** One home, its door towards the dock at +z, with its middle at the origin. */
function home(b: PlaceBuilder, w: number, d: number, seed: number): void {
  const roll = dice(4100 + seed * 7);
  const wall = paint(WALLS[seed % WALLS.length]!);
  const roof = paint(choose(roll, ROOFS, ROOFS[0]));
  const floor = 0.3;
  // The raft of concrete it swims on, and a deck round the house.
  b.box(0, WATER_UP - 0.3, 0, w, floor - WATER_UP + 0.24, d, FLOAT);
  b.quad([-w / 2, floor, d / 2], [w / 2, floor, d / 2], [w / 2, floor, -d / 2], [-w / 2, floor, -d / 2], BOARDS); // prettier-ignore
  const isWide = w > d;
  const [hw, hd] = isWide ? [w - 3.4, d - 1.7] : [w - 1.1, d - 3];
  const back = isWide ? -0.35 : -0.5;
  const high = 2.45;
  const kind = seed % 5;
  b.at(0, 0, back, 0, () => {
    storey(b, floor, hw, hd, high, wall, roll);
    const front = hd / 2;
    // Its door, a lamp over it, and a number that is a fish on two of them.
    b.panel(0, floor, front + 0.02, 1.02, 2.02, TRIM);
    b.panel(0, floor, front + 0.035, 0.86, 1.92, paint(choose(roll, DOOR_PAINTS, DOOR_PAINTS[0])));
    b.shining(() => {
      b.panel(0, floor + 1.25, front + 0.045, 0.4, 0.42, LIT);
      b.box(0.72, floor + 1.85, front + 0.08, 0.13, 0.2, 0.13, LAMP);
    });
    const top = floor + high;
    if (kind === 0) gable(b, top, hw, hd, hw * 0.42 > 2 ? 2 : hw * 0.42, roof, wall);
    else if (kind === 1) barrel(b, top, hw, hd, Math.min(1.7, hw * 0.42), roof, wall);
    else {
      // A flat roof with an upper storey on part of it, and a terrace on the rest.
      b.box(0, top, 0, hw + 0.36, 0.16, hd + 0.36, TRIM);
      const upD = isWide ? hd - 0.4 : hd * 0.56;
      const upW = isWide ? hw * 0.5 : hw - 0.3;
      const [ox, oz] = isWide ? [-hw * 0.22, 0] : [0, -hd * 0.2];
      const other = paint(choose(roll, WALLS, WALLS[3]));
      b.at(ox, 0, oz, 0, () => {
        storey(b, top + 0.16, upW, upD, 2.25, kind === 3 ? wall : other, roll);
        const lid = top + 2.41;
        if (kind === 2) b.quad([-upW / 2 - 0.3, lid - 0.05, upD / 2 + 0.4], [upW / 2 + 0.3, lid - 0.05, upD / 2 + 0.4], [upW / 2 + 0.3, lid + 0.75, -upD / 2 - 0.3], [-upW / 2 - 0.3, lid + 0.75, -upD / 2 - 0.3], roof); // prettier-ignore
        if (kind === 2) {
          b.quad([upW / 2 + 0.3, lid - 0.06, upD / 2 + 0.4], [-upW / 2 - 0.3, lid - 0.06, upD / 2 + 0.4], [-upW / 2 - 0.3, lid + 0.74, -upD / 2 - 0.3], [upW / 2 + 0.3, lid + 0.74, -upD / 2 - 0.3], TRIM); // prettier-ignore
          for (const s of [1, -1]) {
            const [p, q, r]: [Point, Point, Point] = [[s * upW * 0.5, lid - 0.05, upD / 2], [s * upW * 0.5, lid - 0.05, -upD / 2], [s * upW * 0.5, lid + 0.72, -upD / 2]]; // prettier-ignore
            if (s > 0) b.triangle(p, q, r, other);
            else b.triangle(q, p, r, other);
          }
          b.quad([upW / 2, lid - 0.05, -upD / 2], [-upW / 2, lid - 0.05, -upD / 2], [-upW / 2, lid + 0.72, -upD / 2], [upW / 2, lid + 0.72, -upD / 2], other); // prettier-ignore
        } else if (kind === 3) barrel(b, lid, upW, upD, 0.9, roof, wall);
        else {
          b.box(0, lid, 0, upW + 0.3, 0.14, upD + 0.3, TRIM);
          // The sun does the rest of it.
          for (const s of [-1, 1]) b.quad([s * upW * 0.22 - upW * 0.19, lid + 0.2, upD * 0.32], [s * upW * 0.22 + upW * 0.19, lid + 0.2, upD * 0.32], [s * upW * 0.22 + upW * 0.19, lid + 0.75, -upD * 0.3], [s * upW * 0.22 - upW * 0.19, lid + 0.75, -upD * 0.3], paint(0x27405f)); // prettier-ignore
        }
      });
      // The terrace: a rail, a parasol, two chairs.
      const [tx, tz] = isWide ? [hw * 0.27, 0] : [0, hd * 0.3];
      const [ex, ez] = [hw / 2 + 0.1, hd / 2 + 0.1];
      const y = top + 0.16;
      const line: Point[] = isWide ? [[0.2, y, ez], [ex, y, ez], [ex, y, -ez], [0.2, y, -ez]] : [[-ex, y, hd * 0.1], [-ex, y, ez], [ex, y, ez], [ex, y, hd * 0.1]]; // prettier-ignore
      railing(b, line, 0.95, TRIM, 1.5);
      const shade = paint(choose(roll, [0xe8e2d2, 0xd8603a, 0x2f7f8a, 0xe8b23a], 0xe8e2d2));
      b.tin(tx, y, tz, 0.03, 0.03, 2.1, TRIM, { sides: 4, top: null });
      b.tin(tx, y + 1.85, tz, 1.05, 0.04, 0.42, shade, { sides: 8, top: null, under: shade });
      for (const s of [-1, 1]) {
        b.box(tx + s * 0.62, y + 0.32, tz, 0.46, 0.07, 0.5, paint(0x9b6b43));
        b.box(tx + s * 0.84, y + 0.38, tz, 0.07, 0.5, 0.5, paint(0x9b6b43));
      }
      pot(b, tx + (isWide ? 1.1 : hw * 0.35), y, tz + (isWide ? 1 : 0.4), roll);
    }
    // The stove's pipe.
    if (roll() < 0.6) {
      const [px, pz] = [hw * 0.3, -hd * 0.32];
      b.tin(px, floor + high, pz, 0.09, 0.09, 3.3, paint(0x3a3f40), { sides: 6 });
      b.tin(px, floor + high + 3.3, pz, 0.2, 0.05, 0.16, paint(0x3a3f40), { sides: 6 });
    }
  });
  // On the deck in front: pots, a kayak on the wall, a bicycle nobody has moved since spring.
  const z = d / 2 - 0.35;
  for (let i = 0; i < 3; i += 1) pot(b, (i === 1 ? 0.8 : i - 1) * (w / 2 - 0.4), floor, z - roll() * 0.4, roll); // prettier-ignore
  if (roll() < 0.6) kayak(b, w / 2 - 0.15, floor + 0.9, -0.6, 0, choose(roll, KAYAKS, KAYAKS[0]));
  if (seed % 6 === 2) flamingo(b, -w / 2 + 0.35, floor, z - 0.9);
  if (seed % 4 === 1) {
    // Washing.
    const [x0, x1, y, zz] = [-w / 2 + 0.2, w / 2 - 0.2, floor + 1.9, -d / 2 + 0.3];
    for (const x of [x0, x1]) b.tin(x, floor, zz, 0.03, 0.03, 1.95, TRIM, { sides: 4, top: null });
    strut(b, [x0, y, zz], [x1, y, zz], 0.02, TRIM, 3);
    for (let i = 0; i < 4; i += 1) {
      const [cx, cloth] = [x0 + ((i + 0.6) / 4.2) * (x1 - x0), paint(choose(roll, [0xf0ede3, 0xd8452f, 0x3f7fc0, 0xe8b23a], 0xf0ede3))]; // prettier-ignore
      const h = 0.45 + roll() * 0.4;
      for (const turn of [0, Math.PI]) b.at(cx, y - h, zz, turn, () => b.panel(0, 0, 0.005, 0.5, h, cloth)); // prettier-ignore
    }
  }
  // A plank over to the dock.
  const gap = 1.3;
  b.box(0, floor - 0.04, d / 2 + gap / 2, 0.8, 0.06, gap, BOARDS);
}

function* row(host: WorldHost, name: string, from: number, to: number): Building<ParkPlace> {
  const mid = (from + to) / 2;
  const [cx, cz] = worldOf(mid, DOCK_OUT);
  const at = { x: cx, y: 0, z: cz };
  const yaw = Math.PI / 4;
  const laid = layOut(at, yaw);
  const street = streetOf(host);
  const b = parkBuilder();
  const solids: Blocker[] = [];
  const [x0, x1] = [Math.max(from, DOCK_FROM) - mid, Math.min(to, DOCK_TO) - mid];
  // The dock, in lengths with a dark gap between, on piles that stand up out of the water.
  for (let x = x0; x < x1 - 0.1; x += 8) {
    const long = Math.min(8, x1 - x);
    b.box(x + long / 2, WATER_UP - 0.1, 0, long - 0.08, DOCK_UP - WATER_UP + 0.04, DOCK_HALF * 2, BOARD_EDGE); // prettier-ignore
    b.quad([x, DOCK_UP, DOCK_HALF], [x + long - 0.08, DOCK_UP, DOCK_HALF], [x + long - 0.08, DOCK_UP, -DOCK_HALF], [x, DOCK_UP, -DOCK_HALF], BOARDS); // prettier-ignore
    b.tin(x + 0.6, WATER_UP - 0.5, DOCK_HALF + 0.16, 0.16, 0.15, 2.7, BOARD_EDGE, { sides: 6, top: TRIM }); // prettier-ignore
    // A lamp no higher than a knee, for who comes home late.
    b.tin(x + 4, DOCK_UP, DOCK_HALF - 0.12, 0.05, 0.05, 0.62, paint(0x3a3f40), { sides: 4 });
    b.shining(() => {
      b.box(x + 4, DOCK_UP + 0.5, DOCK_HALF - 0.12, 0.14, 0.14, 0.14, LAMP);
    });
  }
  yield;
  for (const [along, out] of FINGERS) {
    if (along < from || along >= to) continue;
    const [z0, z1] = [out - DOCK_OUT, -DOCK_HALF];
    b.box(along - mid, WATER_UP - 0.1, (z0 + z1) / 2, 0.8, DOCK_UP - WATER_UP + 0.08, z1 - z0, BOARDS); // prettier-ignore
    b.tin(along - mid, WATER_UP - 0.5, z0 - 0.15, 0.13, 0.12, 2.5, BOARD_EDGE, { sides: 6, top: TRIM }); // prettier-ignore
  }
  yield;
  // Down to it from the bank, with a gate that has stood open since somebody lost the key.
  const ways: { x: number; toZ: number; topY: number }[] = [];
  for (const along of GANGWAYS) {
    if (along < from || along >= to) continue;
    let out = DOCK_OUT + 1;
    while (out < DOCK_OUT + 34 && street(...worldOf(along, out)) < 0.9) out += 0.5;
    out += 1.2;
    const [x, toZ, topY] = [along - mid, out - DOCK_OUT, street(...worldOf(along, out)) + 0.05];
    ways.push({ x, toZ, topY });
    const [z0, y0] = [DOCK_HALF - 0.1, DOCK_UP];
    b.quad([x - 0.75, topY, toZ], [x + 0.75, topY, toZ], [x + 0.75, y0, z0], [x - 0.75, y0, z0], BOARDS); // prettier-ignore
    b.quad([x + 0.75, topY - 0.2, toZ], [x - 0.75, topY - 0.2, toZ], [x - 0.75, y0 - 0.2, z0], [x + 0.75, y0 - 0.2, z0], BOARD_EDGE); // prettier-ignore
    for (const s of [-1, 1]) {
      const line: Point[] = [
        [x + s * 0.75, topY, toZ],
        [x + s * 0.75, y0, z0],
      ];
      railing(b, line, 1, paint(0x7d878a), 1.6);
      const [p, q] = [laid.out(x + s * 0.83, z0), laid.out(x + s * 0.83, toZ)];
      // In lengths, for one box round a slanting rail would stand across the way.
      for (let k = 0; k < 6; k += 1) {
        const [px, pz] = [p[0] + ((q[0] - p[0]) * (k + 0.5)) / 6, p[1] + ((q[1] - p[1]) * (k + 0.5)) / 6]; // prettier-ignore
        solids.push({ minX: px - 0.12, maxX: px + 0.12, minZ: pz - 0.12, maxZ: pz + 0.12, maxY: topY + 1.2 }); // prettier-ignore
      }
      b.box(x + s * 0.86, topY - 0.3, toZ - 0.1, 0.12, 2.5, 0.12, paint(0x4e6b5c));
    }
    b.box(x, topY + 2.15, toZ - 0.1, 1.84, 0.12, 0.14, paint(0x4e6b5c));
    b.at(x, topY + 2.3, toZ - 0.02, 0, () => {
      b.panel(0, 0, 0.02, 2.6, 0.42, paint(0x4e6b5c));
      write(b, 'MISSION CREEK HARBOR', 0.17, TRIM, 0.035);
    });
    // Letter boxes for all twenty.
    for (let i = 0; i < 5; i += 1)
      b.box(x + 1.35 + i * 0.3, topY + 0.85, toZ + 0.25, 0.26, 0.24, 0.36, paint(choose(dice(90 + i), DOOR_PAINTS, DOOR_PAINTS[1]))); // prettier-ignore
    b.box(x + 1.95, topY, toZ + 0.25, 0.12, 0.85, 0.12, BOARD_EDGE);
    yield;
  }
  for (const [i, [along, w, z0, z1]] of HOMES.entries()) {
    if (along < from || along >= to) continue;
    const middle = (z0 + z1) / 2 - DOCK_OUT;
    b.at(along - mid, 0, middle, 0, () => {
      home(b, w, z1 - z0, i);
    });
    solids.push(laid.solid(along - mid - w / 2, middle - (z1 - z0) / 2, along - mid + w / 2, middle + (z1 - z0) / 2, 8)); // prettier-ignore
    yield;
  }
  // A rack of the kayak club's, at the end where the map says so.
  if (from < 760) {
    const x = 746 - mid;
    for (let i = 0; i < 4; i += 1) kayak(b, x, DOCK_UP + 0.35 + i * 0.42, -1.6, Math.PI / 2, KAYAKS[i]!); // prettier-ignore
    for (const dx of [-0.9, 0.9]) b.box(x + dx, WATER_UP, -1.6, 0.1, 2.4, 0.7, BOARD_EDGE);
    lathe(b, x + 2.6, DOCK_UP, 0.5, [[0.35, 0], [0.35, 0.12], [0.2, 0.12]], paint(0xe8e2d2), 10); // prettier-ignore
  }
  const built = putUp(host, `homes-${name}`, b.finish(), at);
  built.mesh.rotation.y = yaw;
  return {
    meshes: [built.mesh],
    solids,
    surface: 'pavement',
    landAt(x, z): number | null {
      const [lx, lz] = laid.into(x, z);
      if (lx < x0 - 0.2 || lx > x1 + 0.2) return null;
      if (Math.abs(lz) <= DOCK_HALF + 0.1) return DOCK_UP;
      if (lz > 0) {
        const way = ways.find((one) => Math.abs(lx - one.x) < 0.85 && lz < one.toZ);
        if (way === undefined) return null;
        return DOCK_UP + ((way.topY - DOCK_UP) * (lz - DOCK_HALF)) / (way.toZ - DOCK_HALF);
      }
      const isOnFinger = FINGERS.some(
        ([along, out]) => Math.abs(along - mid - lx) < 0.5 && lz > out - DOCK_OUT,
      );
      return isOnFinger ? DOCK_UP - 0.02 : null;
    },
    step({ night, boost }): void {
      built.light(night ? boost * 1.6 : 1);
    },
  };
}

export const HOME_SITES: readonly ParkSite[] = Object.freeze(
  (
    [
      ['west', DOCK_FROM, HALF_AT],
      ['east', HALF_AT, DOCK_TO],
    ] as const
  ).map(([name, from, to]): ParkSite => {
    // prettier-ignore
    const [x, z] = worldOf((from + to) / 2, DOCK_OUT);
    return { name: `houseboats ${name}`, x, z, seenM: 340, build: (host) => row(host, name, from, to) }; // prettier-ignore
  }),
);

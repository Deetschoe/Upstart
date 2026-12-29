/**
 * Fort Mason Center as it stands: five long houses under red tiles, a shed on each of its three
 * piers, the lot between them with its cars and its trucks, and the bluff behind.
 *
 * All of it on the axes of the port (`PORT` in shore-plan.ts), with nought at the level of its tar.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { Building, Uv } from '../sights/scene.js';
import { solid, strut, type Laid } from '../sights/shapes.js';
import { DARK, IRON, lampPost, patch, slat, underneath, WARM } from '../wharf/decking.js';
import type { Rect, Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import {
  bays,
  block,
  board,
  CONCRETE,
  foodTruck,
  gableRoof,
  hipRoof,
  LINE,
  MAROON,
  painted,
  parkedCar,
  parkingRow,
  picnicTable,
  pole,
  quayRail,
  roadLamp,
  stringLights,
  STUCCO,
  TILES,
} from './kit.js';
import { ART, LETTERS } from './north-art.js';
import {
  BLUFF,
  BLUFF_EAST,
  FOUNDERS_DOOR,
  FOUNDERS_HOUSE,
  HOUSES,
  PIER_SHEDS,
  PORT_YARD,
  QUAY_Y,
  WATER_Y,
  type HouseName,
} from './shore-plan.js';

/** A loading dock runs along the long sides, this high and this deep, under a red awning. */
const DOCK = Object.freeze({ high: 1.05, deep: 2.6 });
const DOOR_GAP_M = 3.4;
const EAVES_M = 11.2;
const BAY_M = 4.2;

/** The lower two storeys of a bay, for the house that has no more. */
const lower = ([u0, v0, u1, v1]: Uv): Uv => [u0, v0, u1, v0 + ((v1 - v0) * 2) / 3];

const AWNING: Paint = Object.freeze({ uv: ART.tin, hex: 0xc4392c });
const RED_TIN: Paint = Object.freeze({ uv: ART.tin, hex: 0xb5452f });
const GREY_TIN: Paint = Object.freeze({ uv: ART.tin, hex: 0xaab0ae });

/** Stretches of a long side that have the dock: all of it but where the door of Founders is. */
function dockRuns(name: HouseName, side: 1 | -1, half: number): readonly Spot2[] {
  if (name !== FOUNDERS_HOUSE || side > 0) return [[-half + 1.5, half - 1.5]];
  const [, z0, , z1] = HOUSES[name];
  const at = FOUNDERS_DOOR.z - (z0 + z1) / 2;
  return [
    [-half + 1.5, at - DOOR_GAP_M],
    [at + DOOR_GAP_M, half - 1.5],
  ];
}

/** A stair of iron up the end of a house, from landing to landing. */
function fireStair(b: PlaceBuilder, z: number): void {
  const floors = [0, 3.7, 7.3] as const;
  floors.forEach((up, i) => {
    if (i > 0) {
      b.box(0, up - 0.08, z + 0.75, 6.4, 0.1, 1.3, MAROON);
      for (const high of [0.55, 1.05])
        slat(b, [-3.2, up + high, z + 1.4], [3.2, up + high, z + 1.4], 0.06, MAROON);
      for (const x of [-3.2, 0, 3.2])
        strut(b, [x, up, z + 1.4], [x, up + 1.05, z + 1.4], 0.06, MAROON, 3);
    }
    const next = floors[i + 1];
    if (next === undefined) return;
    const s = i % 2 === 0 ? 1 : -1;
    slat(b, [s * -2.6, up + 0.1, z + 1.2], [s * 2.4, next - 0.1, z + 1.2], 0.24, MAROON);
    slat(b, [s * -2.6, up + 0.1, z + 0.4], [s * 2.4, next - 0.1, z + 0.4], 0.24, MAROON);
    slat(b, [s * -2.6, up + 1.1, z + 1.2], [s * 2.4, next + 0.9, z + 1.2], 0.06, MAROON);
    for (let k = 1; k < 12; k += 1) {
      const [x, y] = [s * (-2.6 + (5 * k) / 12), up + 0.1 + ((next - up) * k) / 12];
      b.quad([x - 0.2, y, z + 1.2], [x + 0.2, y, z + 1.2], [x + 0.2, y, z + 0.4], [x - 0.2, y, z + 0.4], MAROON); // prettier-ignore
    }
  });
  for (const x of [-3.2, 3.2]) strut(b, [x, 0, z + 1.4], [x, 7.3, z + 1.4], 0.09, MAROON, 3);
}

/** One of the long houses, round the middle of its floor, its ridge along z. */
function house(b: PlaceBuilder, name: HouseName, night: boolean, roll: () => number): void {
  const [x0, z0, x1, z1] = HOUSES[name];
  const [wide, deep] = [x1 - x0, z1 - z0];
  const isLow = name === 'A';
  const high = isLow ? 6.6 : EAVES_M;
  const [day, lit] = isLow ? [lower(ART.bay), lower(ART.bayLit)] : [ART.bay, ART.bayLit];
  b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, 0, () => {
    for (let i = 0; i < 4; i += 1) {
      const isLong = i % 2 === 1;
      const [half, out] = isLong ? [deep / 2, wide / 2] : [wide / 2, deep / 2];
      b.at(0, 0, 0, (i * Math.PI) / 2, () => {
        bays(b, 0, out, [-half, half], high, BAY_M, [painted(day), painted(lit)], () =>
          night ? roll() < 0.4 : false,
        );
        b.box(0, high - 0.5, out + 0.05, half * 2 + 0.3, 0.42, 0.24, STUCCO);
        if (!isLong) {
          if (!isLow) fireStair(b, out);
          // Between the first window and the second.
          b.panel(-half + (half * 2) / Math.round((half * 2) / BAY_M), 5.4, out + 0.04, 1.5, 1.5, {
            uv: LETTERS[name],
          });
          return;
        }
        if (isLow) {
          // It was the garage of the port, and still has a door for every truck.
          for (let x = -half + 6; x < half - 4; x += 10.5)
            b.panel(x, 0, out + 0.04, 4.4, 4, { uv: ART.roller });
          return;
        }
        const side = i === 1 ? 1 : -1;
        // Looking at the side that faces -x, its own x runs the way z does; at the other, back.
        for (const [p, q] of dockRuns(name, side, half)) {
          const [from, to] = side < 0 ? [p, q] : [-q, -p];
          const mid = (from + to) / 2;
          b.box(mid, 0, out + DOCK.deep / 2, to - from, DOCK.high, DOCK.deep, CONCRETE);
          for (let x = from + 2.1; x < to - 1; x += BAY_M * 2)
            b.panel(x, DOCK.high, out + 0.05, 3.1, 2.9, { uv: ART.roller });
          const [near, far] = [out + 0.02, out + DOCK.deep + 0.7];
          const roof: readonly [Point, Point, Point, Point] = [
            [from, 4.1, far],
            [to, 4.1, far],
            [to, 4.75, near],
            [from, 4.75, near],
          ];
          patch(b, roof, (to - from) / 4, 1, AWNING);
          b.quad(roof[3], roof[2], roof[1], roof[0], { hex: 0x7c2a22 });
          b.panel(mid, 3.9, far, to - from, 0.24, MAROON);
          for (let x = from + 0.3; x <= to; x += (to - from - 0.6) / 5)
            strut(b, [x, 3.1, near], [x, 4.05, far - 0.2], 0.08, MAROON, 3);
        }
      });
    }
    hipRoof(b, high, wide, deep, isLow ? 2.9 : 3.5, 1.1);
    // The little houses that ride on the ridge, over the shafts of the lifts.
    const perches = isLow ? [-40, 12] : name === 'D' ? [-14, 13] : [-19, 1, 18];
    for (const z of perches) {
      b.at(0, high + (isLow ? 1.6 : 2.1), z, 0, () => {
        block(b, 0, 4.4, 2.7, 5.2, 3, STUCCO);
        b.panel(0, 1, 2.63, 1.6, 1.1, { uv: ART.clerestory });
        hipRoof(b, 2.7, 4.4, 5.2, 1.1, 0.4);
      });
    }
  });
}

/** A round-headed window of many panes over the doors of a pier. */
function pierWindow(b: PlaceBuilder, y: number, z: number, wide: number, night: boolean): void {
  const glass = painted(night ? ART.sashLit : ART.sash);
  const rise = wide * 0.24;
  const steps = 8;
  const top = (t: number): Point => [(t - 0.5) * wide, y + 2.6 + Math.sin(Math.PI * t) * rise, z];
  const frame = (): void => {
    for (let i = 0; i < steps; i += 1) {
      const [p, q] = [top(i / steps), top((i + 1) / steps)];
      const v = (h: number): number => (h - y) / (2.6 + rise);
      const [u0, u1] = [i / steps, (i + 1) / steps];
      b.triangle([p[0], y, z], [q[0], y, z], q, glass, [[u0, 0], [u1, 0], [u1, v(q[1])]]); // prettier-ignore
      b.triangle([p[0], y, z], q, p, glass, [[u0, 0], [u1, v(q[1])], [u0, v(p[1])]]); // prettier-ignore
    }
  };
  if (night) b.shining(frame);
  else frame();
  for (let i = 0; i < steps; i += 1) strut(b, top(i / steps), top((i + 1) / steps), 0.3, MAROON, 3);
}

function shed(b: PlaceBuilder, index: number, rect: Rect, night: boolean): Building<void> {
  return (function* (): Building<void> {
    const [x0, z0, x1, z1] = rect;
    const [wide, deep] = [x1 - x0, z1 - z0];
    const high = index === 0 ? 9.6 : 8.6;
    const tin = index === 2 ? GREY_TIN : RED_TIN;
    const inside = (build: () => void): void => {
      b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, 0, build);
    };
    inside(() => {
      for (let i = 0; i < 4; i += 1) {
        const isLong = i % 2 === 1;
        const [half, out] = isLong ? [deep / 2, wide / 2] : [wide / 2, deep / 2];
        b.at(0, 0, 0, (i * Math.PI) / 2, () => {
          if (isLong) {
            bays(b, 0, out, [-half, half], high, 10.4, [painted(ART.shed), painted(ART.shedLit)], (k) => night && k % 3 !== 1); // prettier-ignore
            b.box(0, high - 0.35, out + 0.08, half * 2, 0.3, 0.3, STUCCO);
            return;
          }
          // The end: a front that stands a little higher than the roof behind it, in steps.
          patch(b, [[-half, 0, out], [half, 0, out], [half, high, out], [-half, high, out]], half / 3, 2, STUCCO); // prettier-ignore
          for (const s of [-1, 1]) b.box(s * half, 0, out, 1.3, high + 1.1, 0.8, STUCCO);
          pierWindow(b, 4.9, out + 0.05, Math.min(12.5, wide * 0.52), night);
          for (const x of [-0.24, 0, 0.24])
            b.panel(x * wide, 0, out + 0.05, wide * 0.16, 4.2, { uv: ART.roller });
        });
      }
    });
    yield;
    inside(() => {
      const rise = wide * 0.11;
      gableRoof(b, high, wide, deep, rise, 0.5, 6, tin, STUCCO);
      // The lantern along the ridge that lets daylight into the middle of the shed.
      const [lw, ld] = [wide * 0.3, deep - 9];
      const [up, tall] = [high + rise * 0.66, 2.3];
      for (const yaw of [Math.PI / 2, -Math.PI / 2])
        b.at(0, up, 0, yaw, () => {
          const glass = painted(night ? ART.clerestoryLit : ART.clerestory);
          const face = (): void => {
            patch(b, [[-ld / 2, 0, lw / 2], [ld / 2, 0, lw / 2], [ld / 2, tall, lw / 2], [-ld / 2, tall, lw / 2]], ld / 9, 1, glass); // prettier-ignore
          };
          if (night) b.shining(face);
          else face();
        });
      for (const yaw of [0, Math.PI])
        b.at(0, up, 0, yaw, () => {
          b.panel(0, -0.5, ld / 2, lw, tall + 0.5, STUCCO);
        });
      gableRoof(b, up + tall, lw, ld, lw * 0.13, 0.4, 6, RED_TIN, STUCCO);
      if (index !== 1) return;
      // The whole south side of the middle pier makes electricity.
      for (const s of [1, -1])
        for (let k = 0; k < 20; k += 1) {
          const z = -deep / 2 + 8 + k * ((deep - 16) / 19);
          const at = (x: number): Point => [
            s * x,
            high + rise * (1 - x / (wide / 2 + 0.5)) + 0.14,
            0,
          ];
          const [inner, outer] = [at(lw / 2 + 1), at(wide / 2 - 0.6)];
          const [near, far] = [z - 3.6, z + 3.6];
          const four: readonly [Point, Point, Point, Point] =
            s > 0
              ? [[outer[0], outer[1], far], [outer[0], outer[1], near], [inner[0], inner[1], near], [inner[0], inner[1], far]] // prettier-ignore
              : [[outer[0], outer[1], near], [outer[0], outer[1], far], [inner[0], inner[1], far], [inner[0], inner[1], near]]; // prettier-ignore
          patch(b, four, 2, 1, painted(ART.solar));
        }
    });
  })();
}

/** The two small houses with tiled hats by the third pier, and the booth in the lot. */
const HUTS = Object.freeze([
  { x: -151, z: 82, wide: 13, deep: 11, high: 4.4 },
  { x: 1.5, z: -33, wide: 4.2, deep: 5.4, high: 3 },
  { x: 80, z: -100, wide: 9, deep: 7, high: 3.8 },
] as const);

export interface Truck {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}
/** The trucks stand round a square of tables between two of the houses. */
export const TRUCK_SPOTS: readonly Truck[] = Object.freeze([
  { x: -28.6, z: 26, yaw: Math.PI / 2 },
  { x: -28.6, z: 36, yaw: Math.PI / 2 },
  { x: -18, z: 47.5, yaw: Math.PI },
  { x: -7.5, z: 47.5, yaw: Math.PI },
]);
const TABLES: readonly (readonly [number, number, number])[] = Object.freeze([
  [-21, 24, 0.2],
  [-14, 26, -0.1],
  [-7, 24, 0.15],
  [-20, 33, -0.2],
  [-12.5, 35, 0.1],
  [-5, 33, 0],
]);
const LIGHT_POLES: readonly Spot2[] = Object.freeze([
  [-24, 19],
  [-1.5, 19],
  [-1.5, 42],
  [-24, 42],
]);

interface Parked {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly hex: number;
  readonly isTall: boolean;
}
/** Where there are places to park: the middle of a row, which way its cars point, and how many. */
const ROWS: readonly (readonly [x: number, z: number, yaw: number, count: number])[] =
  Object.freeze([
    [-2, -20, 0, 20],
    [6, -42, 0, 18],
    [6, -47.2, Math.PI, 18],
    [42, -68, 0, 8],
    [42, -73.2, Math.PI, 8],
    [46, -24, 0, 6],
    [-26, 4, Math.PI / 2, 9],
  ]);
const CARS: readonly Parked[] = (() => {
  const roll = dice(415);
  const hexes = [0xe8e8e4, 0xb9bec2, 0x2b2f34, 0x4a5058, 0x7b2a2a, 0x2d4a6b, 0xd8d2c2, 0x5c6b58];
  return ROWS.flatMap(([x, z, yaw, count]) =>
    Array.from({ length: count }, (_, i): Parked | null => {
      const at = (i - (count - 1) / 2) * 2.7;
      if (roll() > 0.62) return null;
      return {
        x: x + at * Math.cos(yaw),
        z: z - at * Math.sin(yaw),
        yaw: yaw + (roll() < 0.35 ? Math.PI : 0),
        hex: choose(roll, hexes, 0xe8e8e4),
        isTall: roll() < 0.45,
      };
    }).filter((one) => one !== null),
  );
})();

/** How far the ground is above the tar somewhere, on the axes of the port. */
type Rise = (x: number, z: number) => number;
/** Things that stand on the ground, which climbs from the lot to the gate. */
function standing(b: PlaceBuilder, rise: Rise, x: number, z: number, build: () => void): void {
  b.at(0, rise(x, z), 0, 0, build);
}
const GATE = Object.freeze({ posts: [36, 62], z: -103, under: 4.2 } as const);

/** Everything flat or low between the houses. */
function* lot(b: PlaceBuilder, night: boolean, rise: Rise): Building<void> {
  const y = 0.035;
  for (const [x, z, yaw, count] of ROWS) parkingRow(b, x, z, yaw, count, y, rise);
  for (const one of CARS)
    standing(b, rise, one.x, one.z, () => {
      parkedCar(b, one.x, one.z, one.yaw, one.hex, one.isTall);
    });
  yield;
  // The rails that once took freight out onto the piers.
  const track: readonly Spot2[] = [[50, -101], [54, -90.5], [58, -80], [60.3, -70], [62.7, -60], [65, -50], [67.6, -10], [68, 40], [68, 84]]; // prettier-ignore
  for (let i = 0; i + 1 < track.length; i += 1) {
    const [p, q] = [track[i] ?? [0, 0], track[i + 1] ?? [0, 0]];
    const [py, qy] = [rise(p[0], p[1]) + y, rise(q[0], q[1]) + y];
    for (const s of [-0.72, 0.72])
      b.quad([p[0] + s - 0.05, py, p[1]], [p[0] + s + 0.05, py, p[1]], [q[0] + s + 0.05, qy, q[1]], [q[0] + s - 0.05, qy, q[1]], IRON); // prettier-ignore
  }
  // The road along the water: a line down its middle, and stripes to walk over it on.
  for (let x = -90; x < 66; x += 6)
    b.quad([x, y, 71.08], [x + 3, y, 71.08], [x + 3, y, 70.92], [x, y, 70.92], { hex: 0xd9b13c });
  for (const [cx, cz] of [[-13, 71], [36, 71], [-50, 71]] as const) // prettier-ignore
    for (let k = -4; k <= 4; k += 1)
      b.quad([cx - 1.6, y, cz + k + 0.25], [cx + 1.6, y, cz + k + 0.25], [cx + 1.6, y, cz + k - 0.25], [cx - 1.6, y, cz + k - 0.25], LINE); // prettier-ignore
  const islands = [[-30.5, -20], [26.5, -20], [-20, -44.6], [31.8, -44.6], [28.6, -70.6], [55.6, -70.6]] as const; // prettier-ignore
  for (const [x, z] of islands)
    standing(b, rise, x, z, () => {
      b.box(x, 0, z, 1.6, 0.16, 6, { hex: 0xb1463a });
      b.box(x, 0.16, z, 1.2, 0.05, 5.4, { hex: 0x5c7a42 });
      b.tin(x, 0.2, z, 0.1, 0.07, 2.4, { hex: 0x6a5342 }, { sides: 5, top: null });
      b.tin(x, 2.2, z, 1.1, 1.5, 1.2, { hex: 0x4c6b3a }, { sides: 7 });
      b.tin(x, 3.4, z, 1.5, 0.5, 1.2, { hex: 0x557642 }, { sides: 7 });
    });
  yield;
  for (const hut of HUTS)
    b.at(hut.x, rise(hut.x, hut.z), hut.z, 0, () => {
      block(b, 0, hut.wide, hut.high, hut.deep, 4, STUCCO);
      for (let i = 0; i < 4; i += 1) {
        const out = i % 2 === 0 ? hut.deep / 2 : hut.wide / 2;
        b.at(0, 0, 0, (i * Math.PI) / 2, () => {
          b.panel(-0.8, 1.1, out + 0.04, 1.1, 1.5, { uv: night ? ART.paneLit : ART.pane });
          b.panel(0.8, 0, out + 0.04, 1, 2.2, MAROON);
        });
      }
      hipRoof(b, hut.high, hut.wide, hut.deep, Math.min(hut.wide, hut.deep) * 0.34, 0.6, 3);
    });
  for (const [x, z, yaw] of [
    [-32, -30, 0.6],
    [30, -30, -0.6],
    [18, -58, 0],
    [34, -84, 0.3],
    [-60, 60, Math.PI],
    [-20, 60, Math.PI],
    [34.6, 60, Math.PI],
    [66, 20, -1.57],
  ] as const)
    // prettier-ignore
    roadLamp(b, x, z, yaw, rise(x, z));
  // The gate, level from post to post however the road under it lies.
  const lintel = Math.max(...GATE.posts.map((x) => rise(x, GATE.z))) + GATE.under;
  for (const x of GATE.posts) {
    const foot = rise(x, GATE.z) - 0.5;
    b.at(x, foot, GATE.z, 0, () => {
      block(b, 0, 2.2, lintel + 0.8 - foot, 2.2, 3, STUCCO);
      hipRoof(b, lintel + 0.8 - foot, 2.2, 2.2, 0.8, 0.3, 2);
    });
  }
  b.at(49, lintel, GATE.z, Math.PI, () => {
    board(b, 0, 0, 0.1, 12.8, 1.6, ART.center, true);
    b.box(0, 1.75, 0, 24, 0.25, 0.3, MAROON);
    b.box(0, -0.35, 0, 24, 0.22, 0.3, MAROON);
  });
  b.at(49, lintel, GATE.z, 0, () => {
    board(b, 0, 0, 0.1, 12.8, 1.6, ART.center, true);
  });
}

/** The square with the trucks, which comes into its own when the bulbs over it do. */
function square(b: PlaceBuilder): void {
  TRUCK_SPOTS.forEach(({ x, z, yaw }, i) => {
    foodTruck(b, x, z, yaw, i);
  });
  for (const [x, z, yaw] of TABLES) picnicTable(b, x, z, yaw);
  const up = 5.4;
  for (const [x, z] of LIGHT_POLES) b.tin(x, 0, z, 0.1, 0.07, up + 0.2, IRON, { sides: 5 });
  const at = (i: number): Point => {
    const [x, z] = LIGHT_POLES[i % 4] ?? [0, 0];
    return [x, up, z];
  };
  for (let i = 0; i < 4; i += 1) stringLights(b, at(i), at(i + 1), 0.9);
  stringLights(b, at(0), at(2), 1.3);
  stringLights(b, at(1), at(3), 1.3);
}

const WALL_THICK = 0.5;
/** Pieces of the low wall along the foot of the bluff, each as high as the ground behind it. */
function footWall(line: readonly Spot2[], rise: Rise) {
  return line.slice(1).flatMap((q, i) => {
    const p = line[i] ?? q;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const pieces = Math.max(1, Math.round(long / 6));
    let yaw = Math.atan2(q[1] - p[1], -(q[0] - p[0]));
    // The lot is on the side of the middle of the port.
    if (Math.sin(yaw) * -(p[0] + q[0]) + Math.cos(yaw) * (20 - p[1] - q[1]) < 0) yaw += Math.PI;
    return Array.from({ length: pieces }, (_, k) => {
      const at = (t: number): Spot2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const [from, to, [x, z]] = [at(k / pieces), at((k + 1) / pieces), at((k + 0.5) / pieces)];
      const behind = [from, to].map(([ex, ez]) => rise(ex - Math.sin(yaw), ez - Math.cos(yaw)));
      return { from, to, x, z, yaw, long: long / pieces, high: Math.max(0.7, ...behind) + 0.45 };
    });
  });
}

/** It keeps the grass off the tar, with green spilling over it. */
function bluff(b: PlaceBuilder, line: readonly Spot2[], rise: Rise): void {
  for (const { x, z, yaw, long, high } of footWall(line, rise)) {
    b.at(x, 0, z, yaw, () => {
      b.box(0, -1, 0, long + 0.1, high + 1, WALL_THICK, { hex: 0xa39c8c });
      b.box(0, high, 0, long + 0.1, 0.16, WALL_THICK + 0.24, CONCRETE);
      b.box(-long / 2, -1, 0.1, 0.5, high + 1.24, WALL_THICK + 0.16, CONCRETE);
      const hex = Math.round(x) % 2 === 0 ? 0x55703a : 0x486434;
      b.tin(long * 0.1, high - 0.45, -0.1, 0.35, 0.95, 0.8, { hex }, { sides: 5 });
    });
  }
}

/** Which corners of `PORT_YARD` have the bay below them. */
const QUAY_FROM = 8;
const QUAY_TO = 17;

export function* raisePort(b: PlaceBuilder, night: boolean, rise: Rise): Building<void> {
  const roll = dice(77);
  for (const name of ['A', 'B', 'C', 'D', 'E'] as const) {
    house(b, name, night, roll);
    yield;
  }
  for (const [i, rect] of PIER_SHEDS.entries()) {
    yield* shed(b, i, rect, night);
    yield;
  }
  yield* lot(b, night, rise);
  yield;
  square(b);
  bluff(b, BLUFF, rise);
  bluff(b, BLUFF_EAST, rise);
  yield;
  underneath(b, PORT_YARD, QUAY_FROM - 1, QUAY_TO, WATER_Y - QUAY_Y);
  for (let i = QUAY_FROM - 1; i < QUAY_TO; i += 1) {
    const [p, q] = [PORT_YARD[i], PORT_YARD[i + 1]];
    if (p !== undefined && q !== undefined) quayRail(b, inward(p), inward(q));
  }
  yield;
  for (const [x, z] of QUAY_LAMPS) lampPost(b, x, z, 0, 4.4);
  for (const [x, z, high] of FLAG_POLES) pole(b, x, rise(x, z), z, high);
  // By the door people wait for, two pots and the name in plain letters over it.
  const [fx, fz] = [FOUNDERS_DOOR.x, FOUNDERS_DOOR.z];
  b.at(fx - 0.12, 5.35, fz, -Math.PI / 2, () => {
    board(b, 0, 0, 0, 7.6, 1.42, ART.founders, true);
    for (const x of [-3, 0, 3]) {
      strut(b, [x, 1.7, 0], [x, 1.95, 0.7], 0.05, IRON, 3);
      b.shining(() => {
        b.tin(x, 1.78, 0.7, 0.2, 0.06, 0.2, WARM, { sides: 6 });
      });
    }
  });
  b.box(fx - 0.4, 0, fz + 2.9, 0.9, 0.7, 0.9, DARK);
  b.box(fx - 0.4, 0, fz - 2.9, 0.9, 0.7, 0.9, DARK);
  for (const s of [-2.9, 2.9])
    b.tin(fx - 0.4, 0.7, fz + s, 0.35, 0.05, 1.5, { hex: 0x4a6a3a }, { sides: 6 });
  b.at(0, 0, 0, 0, () => {
    // Under the tiles of the smallest roofs nothing is left to be seen through.
    b.box(-151, 4.3, 82, 12, 0.1, 10, TILES);
  });
}

/** The rail stands back from the edge, and the middle of the port is where back is. */
function inward([x, z]: Spot2): Spot2 {
  const by = 0.5;
  const pier = PIER_SHEDS.find(([x0, , x1]) => x > x0 - 9 && x < x1 + 9);
  const middle = z > 90 && pier !== undefined ? (pier[0] + pier[2]) / 2 : x;
  return [x + Math.sign(middle - x) * by, z - by];
}

const QUAY_LAMPS: readonly Spot2[] = Object.freeze([
  [-88, 83],
  [-62, 83],
  [-44, 83],
  [18, 83],
  [34, 83],
  [52, 83],
  [2.6, 130],
  [2.6, 180],
  [2.6, 230],
]);
export const FLAG_POLES: readonly (readonly [number, number, number])[] = Object.freeze([
  [33, -99, 11],
  [27, 80, 9],
  [30, 80, 9],
]);

/** What of all this can be bumped into. `laid` is the port's own axes. */
export function portSolids(laid: Laid, rise: Rise): readonly Blocker[] {
  const box = ([x0, z0, x1, z1]: Rect, high: number): Blocker => laid.solid(x0, z0, x1, z1, high);
  const round = (x: number, z: number, wide: number, deep: number, high: number): Blocker =>
    box([x - wide / 2, z - deep / 2, x + wide / 2, z + deep / 2], high);
  const docks = (['B', 'C', 'D', 'E'] as const).flatMap((name) => {
    const [x0, z0, x1, z1] = HOUSES[name];
    const mid = (z0 + z1) / 2;
    return ([-1, 1] as const).flatMap((side) =>
      dockRuns(name, side, (z1 - z0) / 2).map(([p, q]) =>
        side < 0
          ? box([x0 - DOCK.deep, mid + p, x0, mid + q], DOCK.high)
          : box([x1, mid + p, x1 + DOCK.deep, mid + q], DOCK.high),
      ),
    );
  });
  const walls = [BLUFF, BLUFF_EAST].flatMap((line) =>
    footWall(line, rise).map(({ from, to, high }) =>
      laid.fence(from[0], from[1], to[0], to[1], high + 0.2, WALL_THICK),
    ),
  );
  const rails = PORT_YARD.slice(QUAY_FROM - 1, QUAY_TO).map((from, i) => {
    const [p, q] = [inward(from), inward(PORT_YARD[QUAY_FROM + i] ?? from)];
    return laid.fence(p[0], p[1], q[0], q[1], 0.95, 0.16);
  });
  return [
    ...Object.values(HOUSES).map((rect) => box(rect, 14)),
    ...docks,
    ...PIER_SHEDS.map((rect) => box(rect, 12)),
    ...HUTS.map((one) => round(one.x, one.z, one.wide, one.deep, 5 + rise(one.x, one.z))),
    ...CARS.map((one) =>
      Math.abs(Math.sin(one.yaw)) > 0.5
        ? round(one.x, one.z, 4.6, 1.8, 1.4 + rise(one.x, one.z))
        : round(one.x, one.z, 1.8, 4.6, 1.4 + rise(one.x, one.z)),
    ),
    ...TRUCK_SPOTS.map((one) =>
      Math.abs(Math.sin(one.yaw)) > 0.5
        ? round(one.x, one.z, 2.3, 6.8, 3.2)
        : round(one.x, one.z, 6.8, 2.3, 3.2),
    ),
    ...TABLES.map(([x, z]) => round(x, z, 1.9, 1.7, 0.75)),
    ...LIGHT_POLES.map(([x, z]) => round(x, z, 0.25, 0.25, 5)),
    ...GATE.posts.map((x) => round(x, GATE.z, 2.2, 2.2, 5 + rise(x, GATE.z))),
    ...walls,
    ...rails,
  ];
}

/** On top of a loading dock, for whoever has got up there. */
export function dockTop(x: number, z: number, feet: number): number | null {
  if (feet < DOCK.high - 0.35) return null;
  for (const name of ['B', 'C', 'D', 'E'] as const) {
    const [x0, z0, x1, z1] = HOUSES[name];
    const side = x < x0 && x > x0 - DOCK.deep ? -1 : x > x1 && x < x1 + DOCK.deep ? 1 : 0;
    if (side === 0) continue;
    const at = z - (z0 + z1) / 2;
    if (dockRuns(name, side, (z1 - z0) / 2).some(([p, q]) => at > p && at < q)) return DOCK.high;
  }
  return null;
}

/** Kept here because the shape of a blocker wants a world place: a post by itself. */
export const post = (x: number, z: number, high = 3): Blocker =>
  solid({ x: 0, y: QUAY_Y, z: 0 }, x, z, 0.4, 0.4, high);

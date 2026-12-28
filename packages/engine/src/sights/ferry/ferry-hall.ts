/**
 * Inside the ferry building: the long nave of the market, with steel arches under a glass ridge,
 * a seal in the floor, and shops behind the arches on both sides that let you taste.
 */

import type { Mesh } from 'three';

import { PlaceBuilder, type Bake, type Paint, type Point } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import type { StagedPerson } from '../../runtime/world-layer.js';
import { createTasting, type Morsel } from '../bite.js';
import { innerDoor } from '../inner-door.js';
import type { Building, Hall, SightHost, Spot } from '../scene.js';
import {
  archedWall,
  archPoint,
  armThrough,
  ball,
  meshesOf,
  solid,
  strut,
  type Arch,
  type Origin,
} from '../shapes.js';
import { createEcho, createMurmur } from '../sounds.js';
import {
  boardUv,
  FERRY_ART,
  shelfUv,
  SHOP_KINDS,
  signUv,
  TRADES,
  type ShopKind,
} from './ferry-art.js';
import { HALF_LONG, NAVE, WAY_HALF } from './ferry-plan.js';

const { bay, bays, near, far, deep, spring, rise, gallery, eaves, ridge, back } = NAVE;
const MIDDLE = (near + far) / 2;
const STEEL: Paint = Object.freeze({ hex: 0x3d4a46 });
const CREAM: Paint = Object.freeze({ hex: 0xf1ead8 });
const STONE: Paint = Object.freeze({ hex: 0xd8cfba });
const BRASS: Paint = Object.freeze({ hex: 0xc99a3f });
const COUNTER_M = 0.95;
/** Builders are closed this often: turning a very big one into a mesh is a long frame. */
const PIECES = 5;

/** Who sells what where: the arch, counted from the middle, and the side of the nave. */
interface Shop {
  readonly kind: ShopKind;
  readonly bay: number;
  /** `-1` is the street's side, `1` the water's. */
  readonly side: -1 | 1;
}

/** The six that give tastes are the ones nearest the way in. */
const TASTES: readonly Shop[] = Object.freeze([
  { kind: 'bread', bay: -1, side: -1 },
  { kind: 'coffee', bay: 1, side: -1 },
  { kind: 'oysters', bay: -1, side: 1 },
  { kind: 'flowers', bay: 1, side: 1 },
  { kind: 'cheese', bay: 2, side: 1 },
  { kind: 'mushrooms', bay: -2, side: 1 },
]);

function shopAt(at: number, side: -1 | 1): ShopKind {
  const here = TASTES.find((one) => one.bay === at && one.side === side);
  if (here !== undefined) return here.kind;
  const index = (Math.abs(at) * 3 + (side > 0 ? 5 : 0) + (at > 0 ? 2 : 0)) % SHOP_KINDS.length;
  return SHOP_KINDS[index] ?? 'books';
}

/** Where a counter's front edge is, and which way a customer looks. */
const counterZ = (side: -1 | 1): number => (side < 0 ? near + 0.35 : far - 0.35);

const PROMPTS: Partial<Record<ShopKind, string>> = Object.freeze({
  bread: 'to taste the bread',
  coffee: 'to taste the coffee',
  oysters: 'to try an oyster',
  flowers: 'to smell the flowers',
  cheese: 'to taste the cheese',
  mushrooms: 'to taste a mushroom',
});

/** Daylight falls in at the ridge and the big windows; after dark it is the lamps of the shops. */
function bakeFor(night: boolean): Bake {
  return ([, y, z], [, ny], out) => {
    const inNave = z > near - 0.1 && z < far + 0.1;
    const middle = 1 - Math.min(1, Math.abs(z - MIDDLE) / 8);
    const high = Math.min(1, Math.max(0, (y - 4) / 8));
    // Nothing is as dark as where a wall meets a floor.
    const foot = Math.min(1, 0.72 + Math.max(0, y) * 0.35);
    let level = inNave ? 0.74 + high * 0.2 : 0.62;
    if (inNave && ny > 0.5 && y < 1) level = 0.8 + middle * 0.3;
    if (ny < -0.5) level *= 0.86;
    if (!inNave) {
      // The lamp over each counter, warm, and the shelves behind in half of it.
      const lamp = Math.max(0, 1 - Math.abs(y - 1.4) / 3.4);
      level += lamp * 0.34;
    }
    const warm = inNave ? (night ? 0.16 : 0.03) : 0.14;
    const dim = night ? (inNave ? 0.66 - high * 0.2 : 0.95) : 1;
    out.r = level * dim * (ny > 0.5 && y < 0.2 ? 1 : foot) * (1 + warm);
    out.g = level * dim * (ny > 0.5 && y < 0.2 ? 1 : foot);
    out.b = level * dim * (ny > 0.5 && y < 0.2 ? 1 : foot) * (1 - warm * 1.25);
  };
}

/** What lies on a counter, in metres from its middle. `x` runs along it. */
function goods(b: PlaceBuilder, kind: ShopKind, y: number, roll: () => number): void {
  const row = (count: number, wide: number, one: (x: number, i: number) => void): void => {
    for (let i = 0; i < count; i += 1) one(((i + 0.5) / count - 0.5) * wide, i);
  };
  switch (kind) {
    case 'bread':
      row(7, 3.4, (x, i) => {
        const hex = [0xc98a45, 0xb8732f, 0xd9a35c][i % 3] ?? 0xc98a45;
        b.box(x, y, 0.05, 0.42, 0.06, 0.5, { hex: 0x9a7447 });
        ball(b, x, y + 0.14, 0.05, [0.19, 0.11, 0.17 + roll() * 0.06], { hex });
      });
      for (let i = 0; i < 5; i += 1) {
        const x = 1.75 + i * 0.07;
        strut(b, [x, y, -0.2], [x + 0.06, y + 0.62, -0.28 + roll() * 0.1], 0.075, {
          hex: 0xcf9550,
        });
      }
      b.tin(1.88, y, -0.22, 0.2, 0.24, 0.3, { hex: 0x8a6a3f }, { top: null });
      break;
    case 'cheese':
      row(5, 3.2, (x, i) => {
        const hex = [0xf0c95a, 0xf5e3a4, 0xe39a3b, 0xefe8d6, 0xc9532f][i] ?? 0xf0c95a;
        b.tin(x, y, 0, 0.26, 0.25, 0.16, { hex }, { sides: 12 });
        b.tin(x + 0.05, y + 0.16, -0.02, 0.18, 0.18, 0.12, { hex: 0xf3e6b8 }, { sides: 10 });
      });
      b.triangle([1.75, y + 0.1, 0.2], [2.1, y + 0.1, 0.1], [1.9, y + 0.1, -0.2], {
        hex: 0xf5d878,
      });
      break;
    case 'oysters':
      // On crushed ice, in a tray that leans towards whoever is looking.
      b.quad(
        [-1.8, y + 0.04, 0.42],
        [1.8, y + 0.04, 0.42],
        [1.8, y + 0.26, -0.3],
        [-1.8, y + 0.26, -0.3],
        {
          hex: 0xe8f3f7,
        },
      );
      for (let i = 0; i < 18; i += 1) {
        const [x, t] = [-1.65 + (i % 9) * 0.41, i < 9 ? 0.28 : 0.68];
        ball(
          b,
          x,
          y + 0.07 + t * 0.22,
          0.42 - t * 0.72,
          [0.13, 0.03, 0.08],
          { hex: 0x8d989a },
          6,
          2,
        );
        ball(
          b,
          x,
          y + 0.09 + t * 0.22,
          0.42 - t * 0.72,
          [0.09, 0.025, 0.055],
          { hex: 0xefe9db },
          5,
          2,
        );
      }
      for (const x of [-0.9, 0.2, 1.3])
        ball(b, x, y + 0.2, 0, [0.07, 0.06, 0.06], { hex: 0xf7d13f }, 6, 3);
      break;
    case 'coffee':
      b.box(-0.9, y, -0.1, 0.95, 0.5, 0.5, { hex: 0xb9bfc2 });
      b.box(-0.9, y + 0.5, -0.1, 1.02, 0.07, 0.56, { hex: 0x8a3b2a });
      for (const x of [-1.15, -0.68])
        b.tin(x, y + 0.1, 0.24, 0.05, 0.06, 0.1, { hex: 0xf4efe4 }, { sides: 7 });
      row(4, 1.7, (x) => {
        const at = x + 0.95;
        b.tin(
          at,
          y,
          0.05,
          0.06,
          0.085,
          0.2,
          { hex: 0xf4efe4 },
          { sides: 8, top: { hex: 0x3a2113 } },
        );
        b.tin(
          at,
          y + 0.34,
          0.05,
          0.05,
          0.13,
          0.13,
          { hex: 0xe8e2d4 },
          { sides: 8, top: { hex: 0x4a2c1a } },
        );
      });
      b.box(0.95, y + 0.3, 0.05, 1.8, 0.035, 0.24, { hex: 0x7a5534 });
      break;
    case 'mushrooms':
      row(5, 3.4, (x, i) => {
        b.box(x, y, 0, 0.58, 0.13, 0.66, { hex: 0x9a7447 });
        const hex = [0xe6d5b8, 0xc78f55, 0x8d5a3a, 0xf0e8da, 0xd9a441][i] ?? 0xe6d5b8;
        for (let k = 0; k < 5; k += 1) {
          const [px, pz] = [x + (roll() - 0.5) * 0.4, (roll() - 0.5) * 0.46];
          b.tin(px, y + 0.1, pz, 0.03, 0.025, 0.09, { hex: 0xf2ead9 }, { sides: 3, top: null });
          ball(b, px, y + 0.19, pz, [0.085, 0.05, 0.085], { hex }, 6, 3);
        }
      });
      break;
    case 'flowers':
      row(6, 3.5, (x, i) => {
        const hexes = [0xf4a6bf, 0xf7d154, 0xe8553d, 0xffffff, 0xa87bd1, 0xf08a3c];
        b.tin(x, y, 0, 0.13, 0.19, 0.28, { hex: 0x9aa7a6 }, { sides: 8, top: { hex: 0x2f4a35 } });
        for (let k = 0; k < 8; k += 1) {
          const [px, pz, up] = [(roll() - 0.5) * 0.4, (roll() - 0.5) * 0.4, 0.34 + roll() * 0.24];
          // Every third stem: between so many heads the others cannot be seen.
          if (k % 3 === 0)
            strut(b, [x + px * 0.3, y + 0.25, pz * 0.3], [x + px, y + up, pz], 0.016, {
              hex: 0x4f8f52,
            });
          ball(
            b,
            x + px,
            y + up,
            pz,
            [0.06, 0.045, 0.06],
            { hex: hexes[(i + (k % 4 === 0 ? 1 : 0)) % 6] ?? 0xffffff },
            5,
            3,
          );
        }
      });
      break;
    case 'books':
      row(9, 3.4, (x, i) => {
        const hex = [0xb0432f, 0x2d5f82, 0xe0c27a, 0x3f7a4c, 0x6a4a82][i % 5] ?? 0xb0432f;
        for (let k = 0; k <= i % 3; k += 1) b.box(x, y + k * 0.05, 0, 0.26, 0.045, 0.36, { hex });
      });
      break;
    case 'honey':
      row(11, 3.4, (x, i) => {
        b.tin(
          x,
          y,
          i % 2 === 0 ? 0.12 : -0.12,
          0.09,
          0.09,
          0.2,
          { hex: [0xe8a020, 0xc9741a][i % 2] ?? 0xe8a020 },
          { sides: 7, top: { hex: 0xf7efdc } },
        );
      });
      break;
  }
}

/** One shop behind its arch, seen from the nave: local +z is towards the customer. */
function shop(b: PlaceBuilder, kind: ShopKind, roll: () => number, index: number): void {
  const trade = TRADES[kind];
  const w = bay - 0.5;
  // Its room: a floor, shelves at the back, a wall to the next one on either side, a ceiling.
  b.tiledFloor(0, 0.005, -2.2, w, 4.4, 1.6, { region: 'tile', hex: 0xb9ad98 });
  b.panel(0, 0.9, -3.4, w, 2.55, { uv: shelfUv(kind) });
  b.quad([-w / 2, 0, -3.41], [w / 2, 0, -3.41], [w / 2, 0.92, -3.41], [-w / 2, 0.92, -3.41], {
    hex: trade.hex,
  });
  b.quad(
    [-w / 2, 3.45, -3.41],
    [w / 2, 3.45, -3.41],
    [w / 2, 4.6, -3.41],
    [-w / 2, 4.6, -3.41],
    CREAM,
  );
  for (const side of [-1, 1]) {
    const x = (side * w) / 2;
    const [from, to] = side < 0 ? [0, -3.41] : [-3.41, 0];
    b.quad([x, 0, from], [x, 0, to], [x, 4.6, to], [x, 4.6, from], { hex: 0xe3d8c0 });
  }
  b.quad(
    [-w / 2, 4.55, -3.41],
    [w / 2, 4.55, -3.41],
    [w / 2, 4.55, -0.5],
    [-w / 2, 4.55, -0.5],
    CREAM,
  );
  // The counter stands in the arch, with its wares on it and its price on a board.
  const [cw, cy] = [4.6, COUNTER_M];
  b.box(0, 0, -0.15, cw, cy - 0.06, 0.95, { hex: trade.hex }, { region: 'tile', hex: trade.hex });
  b.box(0, cy - 0.06, -0.15, cw + 0.12, 0.06, 1.06, { hex: 0xe9e2d2 });
  b.at(0, 0, -0.12, 0, () => {
    goods(b, kind, cy, roll);
  });
  b.at(-1.95, cy, 0.18, 0.35, () => {
    b.panel(0, 0, 0, 0.42, 0.56, { uv: boardUv(SHOP_KINDS.indexOf(kind)) });
  });
  // Its name hangs in the arch, lit from behind, and two lamps under it.
  b.box(0, spring + 0.02, 0.14, 3.5, 0.62, 0.1, { hex: 0x2b3038 });
  b.panel(0, spring + 0.05, 0.2, 3.4, 0.56, { uv: signUv(kind), glow: 1.35 });
  for (const x of [-1.4, 1.4]) {
    strut(b, [x, spring, -0.3], [x, 2.45, -0.3], 0.02, STEEL);
    b.tin(
      x,
      2.2,
      -0.3,
      0.2,
      0.05,
      0.24,
      { hex: trade.hex },
      { sides: 8, under: { hex: 0xffe2a6, glow: 1.9 } },
    );
  }
  void index;
}

/** The arch of the ground floor, the gallery over it and the great windows over that. */
function bayWall(b: PlaceBuilder, night: boolean, isWay: boolean): void {
  const arch: Arch = {
    wall: bay,
    top: gallery - 0.3,
    wide: isWay ? WAY_HALF * 2 : 5.2,
    spring,
    rise,
    deep: 0.5,
    steps: 8,
  };
  archedWall(b, arch, CREAM, STONE, { paint: STONE, wide: 0.2, out: 0.07 });
  for (const side of [-1, 1]) {
    // Half a pier on either side, which the next bay completes.
    b.box(side * (bay / 2 - 0.18), 0, 0.06, 0.36, gallery - 0.3, 0.14, STONE);
    b.box(side * (bay / 2 - 0.2), 0, 0.1, 0.42, 0.5, 0.22, { hex: 0x8f8d86 });
  }
  // The gallery: its edge, its floor, and a glass rail with a bar on it.
  b.box(0, gallery - 0.3, -0.1, bay, 0.34, 0.5, STONE);
  b.quad(
    [-bay / 2, gallery + 0.04, 0.14],
    [bay / 2, gallery + 0.04, 0.14],
    [bay / 2, gallery + 0.04, -back],
    [-bay / 2, gallery + 0.04, -back],
    { hex: 0xb8ae9a },
  );
  b.box(0, gallery + 1.02, 0.06, bay, 0.06, 0.07, BRASS);
  for (let i = 0; i <= 3; i += 1)
    b.box(-bay / 2 + (i * bay) / 3.001 + 0.03, gallery, 0.06, 0.05, 1.04, 0.05, STEEL);
  b.quad(
    [-bay / 2, gallery + 0.12, 0.03],
    [bay / 2, gallery + 0.12, 0.03],
    [bay / 2, gallery + 0.2, 0.03],
    [-bay / 2, gallery + 0.2, 0.03],
    BRASS,
  );
  // The upper wall, and in it a window as wide as the shop is.
  const window: Arch = {
    wall: bay,
    top: eaves - gallery,
    wide: 4.7,
    spring: 2.1,
    rise: 2.35,
    deep: 0.3,
    steps: 8,
  };
  b.at(0, gallery, -back, 0, () => {
    archedWall(b, window, CREAM, STONE, { paint: STONE, wide: 0.16, out: 0.06 });
    const pane: Paint = {
      uv: FERRY_ART.lattice,
      ...(night ? { hex: 0x2a3a55, glow: 0.8 } : { glow: 1.12 }),
    };
    const [u0, v0, u1, v1] = FERRY_ART.lattice;
    b.quad(
      [-2.35, 0, -0.3],
      [2.35, 0, -0.3],
      [2.35, 2.1, -0.3],
      [-2.35, 2.1, -0.3],
      pane,
      [0, 0, 1, 0.47],
    );
    for (let i = 0; i < 8; i += 1) {
      const [x0, y0] = archPoint(window, i / 8);
      const [x1, y1] = archPoint(window, (i + 1) / 8);
      const [left, right] = [x0 / 4.7 + 0.5, x1 / 4.7 + 0.5];
      const [low, up] = [0.47, 0.47 + ((y0 + y1) / 2 - 2.1) / 4.7];
      const cut = {
        ...pane,
        uv: [
          u0 + (u1 - u0) * left,
          v0 + (v1 - v0) * low,
          u0 + (u1 - u0) * right,
          v0 + (v1 - v0) * up,
        ] as const,
      };
      b.quad([x0, 2.1, -0.3], [x1, 2.1, -0.3], [x1, y1, -0.3], [x0, y0, -0.3], cut);
    }
  });
}

/** An arch of steel lattice over the nave, foot to foot. */
function truss(b: PlaceBuilder, x: number): void {
  const [z0, z1] = [near - back + 0.12, far + back - 0.12];
  const steps = 10;
  const at = (t: number, drop: number): Point => {
    const angle = Math.PI * (1 - t);
    const half = (z1 - z0) / 2 - drop;
    return [
      x,
      8.2 + Math.sin(angle) * (ridge - 8.2 - 0.35 - drop),
      MIDDLE + Math.cos(angle) * half,
    ];
  };
  for (let i = 0; i < steps; i += 1) {
    const [a, c] = [i / steps, (i + 1) / steps];
    strut(b, at(a, 0), at(c, 0), 0.16, STEEL);
    strut(b, at(a, 0.62), at(c, 0.62), 0.12, STEEL);
    if (i % 2 === 0) strut(b, at(a, 0), at(c, 0.62), 0.06, STEEL);
    else strut(b, at(a, 0.62), at(c, 0), 0.06, STEEL);
  }
  for (const z of [z0, z1]) strut(b, [x, gallery, z], [x, 8.3, z], 0.2, STEEL);
}

/** Boards up to the ridge, and there nothing but bars: the sky over the nave is the real one. */
function roof(b: PlaceBuilder, x: number, w: number): void {
  const glass = 2.6;
  const [z0, z1] = [near - back, far + back];
  const reach = MIDDLE - z0 - glass;
  const low = eaves + (ridge - eaves) * 0.78;
  for (const side of [-1, 1]) {
    // From below, the left of each strip is at the higher x on the street's side.
    const s = (-side * w) / 2;
    const at = (i: number): readonly [y: number, z: number] => [
      eaves + ((low - eaves) * i) / 3,
      side < 0 ? z0 + (reach * i) / 3 : z1 - (reach * i) / 3,
    ];
    for (let i = 0; i < 3; i += 1) {
      const [[ya, za], [yb, zb]] = [at(i), at(i + 1)];
      b.quad([x - s, ya, za], [x + s, ya, za], [x + s, yb, zb], [x - s, yb, zb], {
        uv: FERRY_ART.ceiling,
      });
    }
    const zLow = MIDDLE + side * glass;
    for (let i = 0; i <= 2; i += 1) {
      const bar = x - w / 2 + (i * w) / 3;
      strut(b, [bar, low, zLow], [bar, ridge, MIDDLE], 0.07, STEEL);
    }
    strut(b, [x - w / 2, low, zLow], [x + w / 2, low, zLow], 0.16, STEEL);
  }
  strut(b, [x - w / 2, ridge, MIDDLE], [x + w / 2, ridge, MIDDLE], 0.14, STEEL);
}

/** The end of the nave: a great half round of glass over a pair of closed doors. */
function endWall(b: PlaceBuilder, night: boolean): void {
  const wide = far - near + back * 2;
  const arch: Arch = {
    wall: wide,
    top: ridge + 0.4,
    wide: 11,
    spring: 6.4,
    rise: 5.2,
    deep: 0,
    steps: 14,
  };
  archedWall(b, arch, CREAM, CREAM, { paint: STONE, wide: 0.4, out: 0.12 });
  b.quad([-5.5, 0, 0], [5.5, 0, 0], [5.5, 5.2, 0], [-5.5, 5.2, 0], CREAM);
  const pane: Paint = {
    uv: FERRY_ART.lattice,
    ...(night ? { hex: 0x2a3a55, glow: 0.8 } : { glow: 1.12 }),
  };
  b.quad([-5.5, 5.2, -0.05], [5.5, 5.2, -0.05], [5.5, 11.7, -0.05], [-5.5, 11.7, -0.05], pane);
  for (const x of [-1.05, 1.05]) {
    b.box(x, 0, 0.04, 2, 3.1, 0.08, { hex: 0x3a5a50 });
    b.panel(x, 1.3, 0.09, 1.5, 1.5, pane);
  }
  b.box(0, 3.1, 0.06, 4.6, 0.3, 0.16, STONE);
}

/** Shelves on wheels in the middle of the nave, with things on both sides. */
const CARTS: readonly { readonly x: number; readonly z: number; readonly kind: ShopKind }[] =
  Object.freeze([
    { x: -9.6, z: MIDDLE - 1.4, kind: 'flowers' },
    { x: 9.6, z: MIDDLE + 1.4, kind: 'bread' },
    { x: 22.4, z: MIDDLE - 1.2, kind: 'mushrooms' },
    { x: -22.4, z: MIDDLE + 1.2, kind: 'books' },
    { x: 41.6, z: MIDDLE, kind: 'honey' },
    { x: -41.6, z: MIDDLE, kind: 'cheese' },
  ]);
const BENCHES = Object.freeze([-35.2, -16, 16, 35.2]);

function cart(b: PlaceBuilder, kind: ShopKind, roll: () => number): void {
  b.box(0, 0.72, 0, 4.1, 0.1, 1.3, { region: 'wood', hex: 0xd8c4a4 });
  for (const x of [-1.8, 1.8]) for (const z of [-0.5, 0.5]) b.box(x, 0, z, 0.1, 0.72, 0.1, STEEL);
  b.box(0, 0.25, 0, 3.7, 0.05, 1.1, { region: 'wood', hex: 0xb09a78 });
  for (const yaw of [0, Math.PI]) {
    b.at(0, 0, 0, yaw, () => {
      b.at(0, 0, 0.32, 0, () => {
        goods(b, kind, 0.82, roll);
      });
    });
  }
  // A striped cloth over it on two poles.
  for (const x of [-1.95, 1.95]) strut(b, [x, 0.8, 0], [x, 2.6, 0], 0.06, STEEL);
  const { hex } = TRADES[kind];
  for (let i = 0; i < 8; i += 1) {
    const [x0, x1] = [-2.1 + i * 0.525, -2.1 + (i + 1) * 0.525];
    const paint: Paint = { hex: i % 2 === 0 ? hex : 0xf4eedd };
    for (const [z, s] of [
      [0.95, 1],
      [-0.95, -1],
    ] as const) {
      const [l, r] = s > 0 ? [x0, x1] : [x1, x0];
      b.quad([l, 2.35, z], [r, 2.35, z], [r, 2.75, 0], [l, 2.75, 0], paint);
      b.quad([r, 2.35, z], [l, 2.35, z], [l, 2.75, 0], [r, 2.75, 0], paint);
      b.quad([l, 2.15, z], [r, 2.15, z], [r, 2.35, z], [l, 2.35, z], paint);
    }
  }
}

/** The way through from the street, or to the water: a passage with a bright door at its end. */
function wayThrough(b: PlaceBuilder, night: boolean): void {
  // Local z runs from the nave (0) back to the door in the outer wall (-near).
  const w = WAY_HALF;
  const top = 4.9;
  // The pier of the arch comes first: the passage starts behind it, or the two would flicker.
  const from0 = -0.52;
  const long = near + from0;
  for (const side of [-1, 1]) {
    const x = side * w;
    for (let i = 0; i < 6; i += 1) {
      const [p, q] = [from0 - (long * i) / 6, from0 - (long * (i + 1)) / 6];
      const [from, to] = side < 0 ? [p, q] : [q, p];
      b.quad([x, 0, from], [x, 0, to], [x, 1.1, to], [x, 1.1, from], { hex: 0x4d6b62 });
      b.quad([x, 1.1, from], [x, 1.1, to], [x, top, to], [x, top, from], CREAM);
    }
    b.box(x - side * 0.03, 1.1, from0 - long / 2, 0.08, 0.08, long, BRASS);
    b.at(x - side * 0.02, 1.55, -near / 2, (-side * Math.PI) / 2, () => {
      for (const [px, one] of [
        [-2.7, 0],
        [0, side < 0 ? 2 : 4],
        [2.7, 5],
      ] as const) {
        b.box(px, 0.12, 0.02, 0.8, 1.04, 0.05, { hex: 0x4a3626 });
        b.panel(px, 0.16, 0.05, 0.72, 0.96, { uv: boardUv(one) });
      }
    });
  }
  b.quad([-w, top, -near], [w, top, -near], [w, top, 0], [-w, top, 0], CREAM);
  for (const z of [-2.5, -6]) b.box(0, top - 0.06, z, 1.1, 0.06, 1.1, { hex: 0xffe9bd, glow: 1.6 });
  b.at(0, 0, -near, 0, () => {
    innerDoor(b, { half: w, top, paint: CREAM, mat: 0x17495c }, night);
  });
}

const MORSELS: Partial<Record<ShopKind, Pick<Morsel, 'how' | 'crumbs'>>> = Object.freeze({
  bread: { how: 'bite', crumbs: 0xd9a35c },
  cheese: { how: 'bite', crumbs: 0xf5d878 },
  mushrooms: { how: 'bite', crumbs: 0xe6d5b8 },
  oysters: { how: 'sip', crumbs: 0xdfeef0 },
  coffee: { how: 'sip', crumbs: 0x6a4630 },
  flowers: { how: 'smell', crumbs: 0xf4a6bf },
});

function morsel(kind: ShopKind): Morsel {
  const b = new PlaceBuilder();
  switch (kind) {
    case 'bread':
      ball(b, 0, 0, 0, [0.11, 0.05, 0.08], { hex: 0xb8732f }, 8, 5);
      ball(b, 0.02, 0.012, 0, [0.095, 0.045, 0.082], { hex: 0xf1dcae }, 8, 5);
      break;
    case 'cheese':
      b.box(0, -0.03, 0, 0.14, 0.05, 0.09, { hex: 0xf5d878 });
      b.box(0, -0.045, 0, 0.17, 0.016, 0.12, { hex: 0xc98a45 });
      break;
    case 'oysters':
      ball(b, 0, 0, 0, [0.1, 0.03, 0.07], { hex: 0x7f8b8e }, 8, 3);
      ball(b, 0, 0.014, 0, [0.075, 0.025, 0.05], { hex: 0xefe9db }, 8, 3);
      break;
    case 'coffee':
      b.tin(
        0,
        -0.07,
        0,
        0.045,
        0.06,
        0.13,
        { hex: 0xf4efe4 },
        { sides: 9, top: { hex: 0x3a2113 } },
      );
      break;
    case 'flowers':
      strut(b, [0, -0.22, 0], [0, 0, 0], 0.014, { hex: 0x4f8f52 });
      for (let i = 0; i < 6; i += 1) {
        const turn = (i / 6) * Math.PI * 2;
        ball(
          b,
          Math.cos(turn) * 0.05,
          0,
          Math.sin(turn) * 0.05,
          [0.035, 0.022, 0.035],
          { hex: 0xf4a6bf },
          6,
          3,
        );
      }
      ball(b, 0, 0.012, 0, [0.026, 0.02, 0.026], { hex: 0xf7d154 }, 6, 3);
      break;
    default:
      b.tin(0, -0.07, 0, 0.018, 0.015, 0.08, { hex: 0xf2ead9 }, { sides: 6, top: null });
      ball(b, 0, 0.02, 0, [0.07, 0.045, 0.07], { hex: 0xc78f55 }, 8, 4);
  }
  return { shape: b.build(), ...(MORSELS[kind] ?? { how: 'bite', crumbs: 0xffffff }) };
}

function peopleOf(at: Origin): readonly StagedPerson[] {
  const seller = (
    id: StagedPerson['id'],
    one: number,
    side: -1 | 1,
    says: string,
  ): StagedPerson => ({
    id,
    at: {
      x: at.x + one * bay + 0.9,
      z: at.z + counterZ(side) + side * 1.05,
      headingRad: side < 0 ? 0 : Math.PI,
    },
    y: at.y,
    says: [says],
  });
  const buyer = (
    id: StagedPerson['id'],
    x: number,
    z: number,
    headingRad: number,
    says: string,
  ): StagedPerson => ({
    id,
    at: { x: at.x + x, z: at.z + z, headingRad },
    y: at.y,
    says: [says],
  });
  return [
    seller('optimist', -1, -1, 'Still warm. The sour ones sell first.'),
    seller('fogWatcher', -1, 1, 'Opened a minute ago. Lemon?'),
    seller('plantDealer', 1, 1, 'Put your nose in. That is what they are for.'),
    buyer('tourist', -5.4, near + 1.7, Math.PI, 'I came for one loaf. I have four.'),
    buyer('dogWalker', 5, far - 1.7, 0, 'These are for somebody. Probably me.'),
    buyer('funemployed', 12.6, MIDDLE - 1.6, 0.5, 'Lunch is free if you walk slowly.'),
    buyer('nimby', -11.4, MIDDLE + 1.7, Math.PI, 'It was better when it was a ferry station.'),
  ];
}

/** Whether the camera can be at a point of the hall. */
function isOpen(x: number, y: number, z: number): boolean {
  if (Math.abs(x) > HALF_LONG - 0.4 || y < 0.15) return false;
  if (z > near + 0.25 && z < far - 0.25) return y < eaves - 0.2;
  // Over the gallery, and in the way through.
  if (z > near - back + 0.4 && z < far + back - 0.4 && y > gallery + 1.3) return y < eaves - 0.4;
  return Math.abs(x) < WAY_HALF - 0.3 && y < 4.4 && z > 0.3 && z < deep - 0.3;
}

export function* ferryHall({ host }: SightHost, at: Origin, night: boolean): Building<Hall> {
  const bake = bakeFor(night);
  const roll = dice(77);
  const meshes: Mesh[] = [];
  const first = -(bays - 1) / 2;
  const each = Math.ceil(bays / PIECES);
  for (let piece = 0; piece < PIECES; piece += 1) {
    const b = new PlaceBuilder(bake);
    for (let i = piece * each; i < Math.min(bays, (piece + 1) * each); i += 1) {
      const index = first + i;
      const x = index * bay;
      const isWay = index === 0;
      for (const side of [-1, 1] as const) {
        b.at(x, 0, side < 0 ? near : far, side < 0 ? 0 : Math.PI, () => {
          bayWall(b, night, isWay);
          if (isWay) wayThrough(b, night);
          else shop(b, shopAt(index, side), roll, i);
        });
        yield;
      }
      truss(b, x - bay / 2);
      roof(b, x, bay);
      b.tiledFloor(x, 0, MIDDLE, bay, far - near - 1.6, 3.2, { uv: FERRY_ART.terrazzo });
      for (const z of [near + 0.4, far - 0.4])
        b.tiledFloor(x, 0, z, bay, 0.8, 1.6, { uv: FERRY_ART.border });
      // Lamps on long rods, one between every two arches of steel.
      strut(b, [x, 13.8, MIDDLE], [x, 8.6, MIDDLE], 0.04, STEEL);
      b.tin(
        x,
        7.9,
        MIDDLE,
        0.42,
        0.16,
        0.7,
        { hex: 0xfff0cc, glow: night ? 2 : 1.15 },
        { sides: 10, under: { hex: 0xfff0cc, glow: night ? 2 : 1.15 } },
      );
      if (isWay) {
        b.tiledFloor(0, 0, near / 2, WAY_HALF * 2, near, 3.2, { uv: FERRY_ART.terrazzo });
        b.tiledFloor(0, 0, deep - near / 2, WAY_HALF * 2, near, 3.2, { uv: FERRY_ART.terrazzo });
        b.quad(
          [-3.6, 0.012, MIDDLE + 3.6],
          [3.6, 0.012, MIDDLE + 3.6],
          [3.6, 0.012, MIDDLE - 3.6],
          [-3.6, 0.012, MIDDLE - 3.6],
          { uv: FERRY_ART.seal },
        );
      }
      yield;
    }
    for (const one of CARTS) {
      const on = Math.floor((one.x / bay - first + 0.5) / each);
      if (on !== piece) continue;
      b.at(one.x, 0, one.z, 0, () => {
        cart(b, one.kind, roll);
      });
    }
    for (const x of BENCHES) {
      if (Math.floor((x / bay - first + 0.5) / each) !== piece) continue;
      for (const z of [MIDDLE - 0.28, MIDDLE + 0.28])
        b.box(x, 0.42, z, 2.6, 0.07, 0.46, { region: 'wood', hex: 0xcaa87c });
      for (const side of [-1, 1]) b.box(x + side * 1.05, 0, MIDDLE, 0.12, 0.42, 0.9, STEEL);
    }
    if (piece === 0 || piece === PIECES - 1) {
      const side = piece === 0 ? -1 : 1;
      b.at(side * HALF_LONG, 0, MIDDLE, (-side * Math.PI) / 2, () => {
        endWall(b, night);
      });
    }
    yield;
    meshes.push(...meshesOf(host, `sight-ferry-hall${String(piece)}`, b.finish(), at));
    yield;
  }

  const tasting = createTasting(host, 'sight-ferry');
  const morsels = new Map(TASTES.map(({ kind }) => [kind, morsel(kind)] as const));
  yield;
  const spots = TASTES.map(({ kind, bay: index, side }) => {
    const x = at.x + index * bay;
    const z = at.z + counterZ(side) - side * 0.95;
    const spot: Spot = {
      prompt: PROMPTS[kind] ?? '',
      run(): void {
        const taste = morsels.get(kind);
        if (taste !== undefined) tasting.start(taste, [x, at.y + 1.15, at.z + counterZ(side)]);
      },
    };
    return { x, z, spot };
  });
  const echo = createEcho(host.mixer, 0.16);
  const murmur = createMurmur(host.mixer, [
    ['ambTerminal', 1],
    ['ambCafe', 0.7],
  ]);
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    solid(at, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0);
  const blockers = [
    ...[
      [0, near + 0.42],
      [far - 0.42, deep],
    ].flatMap(([z0 = 0, z1 = 0]) => [
      wall(-HALF_LONG, -WAY_HALF, z0, z1),
      wall(WAY_HALF, HALF_LONG, z0, z1),
    ]),
    wall(-WAY_HALF, WAY_HALF, -1, 0),
    wall(-WAY_HALF, WAY_HALF, deep, deep + 1),
    wall(-HALF_LONG - 1, -HALF_LONG, near, far),
    wall(HALF_LONG, HALF_LONG + 1, near, far),
    ...CARTS.map(({ x, z }) => solid(at, x, z, 4.2, 1.7)),
    ...BENCHES.map((x) => solid(at, x, MIDDLE, 2.7, 1.1, 0.5)),
  ];

  return {
    meshes: [...meshes, ...tasting.meshes],
    people: peopleOf(at),
    light: { sky: 2.55, sun: 0.7 },
    farM: HALF_LONG * 2 + 25,
    room: {
      id: 'ferry-building',
      floorAt: () => at.y,
      blockers,
      armClear: (from, to) =>
        armThrough(from, to, (x, y, z) => isOpen(x - at.x, y - at.y, z - at.z)),
    },
    exits: [
      { x: at.x, z: at.z, headingRad: Math.PI, door: 0 },
      { x: at.x, z: at.z + deep, headingRad: 0, door: 1 },
    ],
    step(now): void {
      murmur.start();
      tasting.step(now);
      echo(now);
    },
    offer(now): Spot | null {
      if (tasting.busy) return null;
      return spots.find(({ x, z }) => Math.hypot(x - now.x, z - now.z) < 1.5)?.spot ?? null;
    },
    leave(): void {
      murmur.stop();
      tasting.stop();
    },
  };
}

/** The village on the pier: its houses, shops, stairs and upper walks, and the gate at the land end. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building } from '../sights/scene.js';
import { ball, strut, type Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import {
  bench,
  DARK,
  IRON,
  lampPost,
  lay,
  patch,
  planter,
  railing,
  slat,
  TIMBER,
  underneath,
  WARM,
  WHITE,
} from './decking.js';
import { chimney, dining, dormer, dressed, EAVES_M, hangOut, lantern, PITCH } from './fronts.js';
import {
  AQUARIUM,
  BRIDGES,
  GAP_RAILS,
  GATE,
  HOUSES,
  STAIRS,
  STEPS,
  UPPER_RAILS,
  UPPER_Y,
  WALK_E,
  WALK_W,
  type House,
  type Rail,
} from './village-plan.js';
import { ART, shopUv, signUv, TRADES, type Trade } from './wharf-art.js';
import { DECK, DECK_Y, WATER_Y, type Rect, type Spot2 } from './wharf-plan.js';

const AWNINGS = [0xc23b32, 0x2f5f94, 0x2f7a5c, 0xd9a032, 0x8c3f66] as const;
const TILE_M = 5;

export interface Wall {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly wide: number;
}
/** The four walls of a house as {@link House.shops} numbers them. */
export function wallsOf([x0, z0, x1, z1]: Rect): readonly [Wall, Wall, Wall, Wall] {
  const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
  return [
    { x: x0, z, yaw: -Math.PI / 2, wide: d },
    { x: x1, z, yaw: Math.PI / 2, wide: d },
    { x, z: z0, yaw: Math.PI, wide: w },
    { x, z: z1, yaw: 0, wide: w },
  ];
}

/** A stretch of wall covered in one picture, its foot in the middle at the point given. */
export function clad(b: PlaceBuilder, wide: number, y0: number, y1: number, paint: Paint): void {
  const [l, r] = [-wide / 2, wide / 2];
  patch(
    b,
    [
      [l, y0, 0],
      [r, y0, 0],
      [r, y1, 0],
      [l, y1, 0],
    ],
    wide / TILE_M,
    (y1 - y0) / TILE_M,
    paint,
  );
}

/** A roof with four slopes and a ridge along the longer side, standing out over the walls. */
export function hipRoof(
  b: PlaceBuilder,
  [x0, z0, x1, z1]: Rect,
  y: number,
  paint: Paint,
  over = EAVES_M,
): void {
  const [l, r, n, f] = [x0 - over, x1 + over, z0 - over, z1 + over];
  const half = Math.min(r - l, f - n) / 2;
  const top = y + half * PITCH;
  const isLong = f - n > r - l;
  const [p, q]: readonly [Point, Point] = isLong
    ? [
        [(l + r) / 2, top, n + half],
        [(l + r) / 2, top, f - half],
      ]
    : [
        [l + half, top, (n + f) / 2],
        [r - half, top, (n + f) / 2],
      ];
  const [a, c, d, e]: readonly [Point, Point, Point, Point] = [
    [l, y, f],
    [r, y, f],
    [r, y, n],
    [l, y, n],
  ];
  const up = Math.max(1, Math.round((half * 1.13) / 5));
  const across = (from: Point, to: Point): number =>
    Math.hypot(to[0] - from[0], to[2] - from[2]) / 6;
  const [nearRidge, farRidge] = isLong ? [q, q] : [q, p];
  patch(b, [a, c, nearRidge, farRidge], across(a, c), up, paint);
  patch(b, [c, d, isLong ? p : q, q], across(c, d), up, paint);
  patch(b, [d, e, p, isLong ? p : q], across(d, e), up, paint);
  patch(b, [e, a, isLong ? q : p, p], across(e, a), up, paint);
  // The gutter, and the underside that is seen from the planks.
  b.quad([l, y, n], [r, y, n], [r, y, f], [l, y, f], { hex: 0x8d877b });
  for (const { x, z, yaw, wide } of wallsOf([l, n, r, f]))
    b.at(x, y - 0.22, z, yaw, () => {
      b.panel(0, 0, 0.01, wide, 0.26, WHITE);
    });
}

/** One shop: a door, a window full of what it sells, its name and a blind over both. */
export function shopFront(
  b: PlaceBuilder,
  x: number,
  y: number,
  wide: number,
  trade: Trade,
  blind: number,
): void {
  const [l, r] = [x - wide / 2, x + wide / 2];
  b.box(r - 0.14, y, 0.09, 0.28, 3.6, 0.18, WHITE);
  b.shining(() => {
    b.panel(x + 0.62, y + 0.5, 0.05, wide - 1.75, 1.95, { uv: shopUv(trade), hex: 0xf2ede2 });
  });
  b.panel(x + 0.62, y, 0.05, wide - 1.75, 0.5, { hex: blind });
  b.panel(l + 0.85, y + 0.02, 0.06, 1.05, 2.4, { uv: ART.sashLit, hex: 0xd8c4a4 });
  b.shining(() => {
    b.panel(x, y + 2.86, 0.12, Math.min(wide - 0.5, 3.7), 0.74, { uv: signUv(trade) });
  });
  const [low, high] = [y + 2.34, y + 2.86];
  patch(
    b,
    [
      [l + 0.25, low, 1.15],
      [r - 0.25, low, 1.15],
      [r - 0.25, high, 0.06],
      [l + 0.25, high, 0.06],
    ],
    wide / 2,
    1,
    { uv: ART.stripe, hex: blind },
  );
  b.quad(
    [r - 0.25, low, 1.15],
    [l + 0.25, low, 1.15],
    [l + 0.25, high, 0.06],
    [r - 0.25, high, 0.06],
    {
      hex: blind,
    },
  );
}

export function raiseHouse(
  b: PlaceBuilder,
  one: House,
  index: number,
  night: boolean,
  wares: () => Trade,
): void {
  const wall: Paint = { uv: ART.clap, hex: one.walls };
  const shingle: Paint = { uv: ART.shingle, hex: one.roof };
  const [x0, z0, x1, z1] = one.at;
  /** How far in the ridge is. */
  const deep = Math.min(x1 - x0, z1 - z0) / 2 + EAVES_M;
  wallsOf(one.at).forEach(({ x, z, yaw, wide }, side) => {
    b.at(x, 0, z, yaw, () => {
      clad(b, wide, 0, one.high, wall);
      const rows = [
        ...(one.shops.includes(side) ? [0] : []),
        ...(one.upper?.includes(side) === true ? [UPPER_Y] : []),
      ];
      b.flush = true;
      for (const s of [-1, 1])
        b.box((s * wide) / 2 - s * 0.12, 0, 0.05, 0.26, one.high, 0.1, WHITE);
      for (const y of rows) {
        const count = Math.max(1, Math.round((wide - 0.6) / 4.9));
        const each = (wide - 0.6) / count;
        for (let i = 0; i < count; i += 1) {
          const blind = AWNINGS[(index * 2 + i + side) % AWNINGS.length] ?? AWNINGS[0];
          const trade = wares();
          const right = -wide / 2 + 0.3 + each * (i + 1);
          shopFront(b, right - each / 2, y, each, trade, blind);
          if (y > 0) continue;
          lantern(b, right - 0.14, 2.95);
          // Over the boards of the shops, for beside them it would hide the next one's name.
          if (one.high > 6 && rows.length === 1) hangOut(b, right - each, 4.05, trade);
        }
      }
      if (one.dines !== undefined) dining(b, wide, one.dines);
      // A board where one floor ends and the next begins.
      if (one.high > 6) b.panel(0, 3.74, 0.05, wide, 0.2, WHITE);
      b.flush = false;
      // Windows wherever there is no shop.
      const isOpen = rows.length > 0 || one.dines !== undefined;
      const from = isOpen ? (rows.at(-1) ?? 0) + 4.9 : 1.1;
      const count = Math.max(1, Math.floor(wide / 3.1));
      for (let y = from; y + 2 < one.high; y += 3.5) {
        for (let i = 0; i < count; i += 1) {
          const isLit = night && (i * 7 + index * 3 + side) % 5 < 3;
          dressed(b, ((i + 0.5) / count - 0.5) * wide, y, index, isLit);
        }
      }
      if (rows.length === 0 || one.high < 6) return;
      const gables = Math.floor((wide - 8) / 8);
      for (let i = 0; i < gables; i += 1) {
        const x = (i - (gables - 1) / 2) * 8;
        dormer(b, x, one.high, deep, wall, shingle, night && (i + index) % 2 === 0);
      }
    });
  });
  hipRoof(b, one.at, one.high, shingle);
  if (index % 2 === 0 || one.dines !== undefined)
    chimney(b, (x0 + x1) / 2 + 0.9, (z0 + z1) / 2 + 2.6, one.high + deep * PITCH);
}

/** Both upper walks with their posts, the bridges, and the stairs up. */
function walks(b: PlaceBuilder): void {
  const board: Paint = { uv: ART.planks, hex: 0xf0e8da };
  for (const [x0, z0, x1, z1] of [WALK_W, WALK_E, ...BRIDGES]) {
    const pieces = Math.max(1, Math.round((z1 - z0) / 8));
    for (let i = 0; i < pieces; i += 1) {
      const [n, f] = [z0 + ((z1 - z0) * i) / pieces, z0 + ((z1 - z0) * (i + 1)) / pieces];
      const cut = [0, 0, Math.min(1, (x1 - x0) / 8), Math.min(1, (f - n) / 8)] as const;
      const wide = x1 - x0 > 8 ? ([0, 0, 1, cut[3]] as const) : cut;
      b.quad([x0, UPPER_Y, f], [x1, UPPER_Y, f], [x1, UPPER_Y, n], [x0, UPPER_Y, n], board, wide);
    }
    b.quad(
      [x0, UPPER_Y - 0.3, z0],
      [x1, UPPER_Y - 0.3, z0],
      [x1, UPPER_Y - 0.3, z1],
      [x0, UPPER_Y - 0.3, z1],
      TIMBER,
    );
    for (const { x, z, yaw, wide } of wallsOf([x0, z0, x1, z1]))
      b.at(x, UPPER_Y - 0.3, z, yaw, () => {
        b.panel(0, 0, 0.01, wide, 0.32, WHITE);
      });
  }
  for (const [x, [, z0, , z1]] of [
    [-21.3, WALK_W],
    [-32.1, WALK_E],
  ] as const)
    for (let z = z0 + 0.4; z < z1; z += 5.2) {
      b.box(x, 0, z, 0.2, UPPER_Y - 0.3, 0.2, WHITE);
      strut(b, [x, UPPER_Y - 1, z], [x, UPPER_Y - 0.32, z + 0.7], 0.12, WHITE);
    }
  for (const [from, to] of [...UPPER_RAILS, ...GAP_RAILS])
    railing(b, from, to, UPPER_Y, UPPER_Y, WHITE);
  STAIRS.forEach((one, index) => {
    const [x, wide] = [(one.x0 + one.x1) / 2, one.x1 - one.x0];
    const each = (one.z1 - one.z0) / STEPS;
    for (let i = 0; i < STEPS; i += 1) {
      const y = ((i + 1) / STEPS) * UPPER_Y;
      const z = one.z0 + each * (i + 0.5);
      // The first flight is a keyboard, and plays.
      const tread: Paint =
        index === 0 ? (i % 7 === 2 || i % 7 === 5 ? DARK : WHITE) : { hex: 0xa3937f };
      b.quad(
        [x - wide / 2, y, z + each / 2],
        [x + wide / 2, y, z + each / 2],
        [x + wide / 2, y, z - each / 2],
        [x - wide / 2, y, z - each / 2],
        tread,
      );
      b.at(x, 0, z - each / 2, Math.PI, () => {
        b.panel(0, y - UPPER_Y / STEPS, 0, wide, UPPER_Y / STEPS, TIMBER);
      });
    }
    b.box(x, UPPER_Y - 0.3, (one.z1 + one.landing) / 2, wide, 0.3, one.landing - one.z1, TIMBER);
    for (const side of [one.x0, one.x1]) {
      strut(b, [side, -0.1, one.z0], [side, UPPER_Y - 0.1, one.z1], 0.34, TIMBER);
      railing(b, [side, one.z0], [side, one.z1], 0, UPPER_Y, WHITE);
      // Closed below, so that nobody walks in under it.
      b.at(side, 0, 0, side === one.x0 ? -Math.PI / 2 : Math.PI / 2, () => {
        const s = side === one.x0 ? 1 : -1;
        const [near, far] = [s * one.z0, s * one.z1];
        const [bl, br] = s > 0 ? [near, far] : [far, near];
        b.triangle([bl, 0, 0.02], [br, 0, 0.02], [far, UPPER_Y - 0.15, 0.02], { hex: 0xb8aa94 });
      });
    }
  });
}

/** Two towers and the name between them. */
function gate(b: PlaceBuilder): void {
  const { x, z, half } = GATE;
  for (const s of [-1, 1]) {
    b.at(x + s * half, 0, z, 0, () => {
      for (const { x: wx, z: wz, yaw, wide } of wallsOf([-1.1, -1.1, 1.1, 1.1]))
        b.at(wx, 0, wz, yaw, () => {
          b.panel(0, 0, 0, wide, 4, { uv: ART.clap, hex: 0xe7dfcb });
          b.panel(0, 4, 0, wide, 4, { uv: ART.clap, hex: 0xe7dfcb });
          b.panel(0, 5.4, 0.04, 0.95, 1.5, { uv: ART.sash });
          b.panel(0, 0, 0.05, wide, 0.7, TIMBER);
        });
      hipRoof(b, [-1.1, -1.1, 1.1, 1.1], 8, { uv: ART.shingle, hex: 0x5f6f78 }, 0.5);
      for (const wx of [-1.4, 1.4]) {
        strut(b, [wx * 0.8, 3.7, -1.1], [wx * 0.8, 3.7, -1.6], 0.07, IRON);
        b.shining(() => {
          b.tin(wx * 0.8, 3.1, -1.6, 0.14, 0.2, 0.5, WARM, { sides: 6 });
        });
      }
    });
  }
  // The beam it hangs from.
  for (const y of [4.7, 7.7]) b.box(x, y, z, half * 2 - 2, 0.32, 0.5, TIMBER);
  for (let i = -3; i <= 3; i += 1) b.box(x + i * 2.3, 4.9, z, 0.2, 2.9, 0.3, TIMBER);
  b.box(x, 5.05, z, 11.2, 2.6, 0.42, WHITE);
  b.shining(() => {
    for (const s of [-1, 1])
      b.at(x, 5.02, z + s * 0.24, s > 0 ? 0 : Math.PI, () => {
        b.panel(0, 0, 0, 10.6, 2.65, { uv: ART.pier });
      });
  });
}

/** The crab in front of it, three metres across and as red as they come out of the pot. */
function crabStatue(b: PlaceBuilder, x: number, z: number): void {
  const red: Paint = { hex: 0xc4452a };
  const pale: Paint = { hex: 0xe39a6b };
  b.tin(x, -0.1, z, 1.7, 1.5, 0.8, { hex: 0xb9b2a4 }, { sides: 10 });
  b.at(x, 0.7, z, 2.6, () => {
    ball(b, 0, 0.95, 0, [1.25, 0.42, 0.85], red, 10, 6);
    ball(b, 0, 0.82, 0.05, [1.1, 0.36, 0.8], pale, 8, 4);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        const [ox, oz] = [s * (0.95 + 0.1 * (i % 2)), 0.45 - i * 0.36];
        const knee: Point = [s * 1.75, 1.35, oz * 1.7];
        strut(b, [ox, 0.95, oz], knee, 0.17, red);
        strut(b, knee, [s * 2.1, 0, oz * 2.2], 0.11, red);
      }
      const elbow: Point = [s * 1.7, 1.25, 1.1];
      strut(b, [s * 0.9, 1, 0.55], elbow, 0.26, red);
      ball(b, s * 1.35, 1.6, 1.75, [0.34, 0.46, 0.56], red, 7, 5);
      strut(b, elbow, [s * 1.4, 1.5, 1.5], 0.22, red);
      for (const k of [-1, 1])
        strut(b, [s * 1.35 + k * 0.16, 1.8, 2.1], [s * 1.35 + k * 0.04, 2.1, 2.7], 0.17, pale);
      strut(b, [s * 0.3, 1.1, 0.8], [s * 0.34, 1.42, 0.92], 0.07, red);
      ball(b, s * 0.34, 1.47, 0.93, [0.1, 0.1, 0.1], DARK, 5, 4);
    }
  });
}

/** Bulbs on a wire from one row of houses to the other, sagging. */
function lights(b: PlaceBuilder): void {
  for (let z = 104; z < 226; z += 9.4) {
    const [from, to]: readonly [Point, Point] = [
      [-19.2, 7.5, z],
      [-34.2, 7.5, z + 4.7],
    ];
    let before = from;
    for (let i = 1; i <= 8; i += 1) {
      const t = i / 8;
      const next: Point = [
        from[0] + (to[0] - from[0]) * t,
        from[1] - Math.sin(t * Math.PI) * 0.9,
        from[2] + (to[2] - from[2]) * t,
      ];
      slat(b, before, next, 0.035, DARK);
      if (i < 8) {
        b.shining(() => {
          ball(b, next[0], next[1] - 0.12, next[2], [0.1, 0.13, 0.1], WARM, 4, 2);
        });
      }
      before = next;
    }
  }
}

/** The railing round the planks, open wherever a gangway goes down. */
export function deckRails(gaps: readonly Spot2[]): readonly Rail[] {
  const rails: Rail[] = [];
  for (let i = 1; i < 27; i += 1) {
    const [p, q]: readonly [Spot2, Spot2] = [DECK[i] ?? [0, 0], DECK[i + 1] ?? [0, 0]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const at = (m: number): Spot2 => [
      p[0] + ((q[0] - p[0]) * m) / long,
      p[1] + ((q[1] - p[1]) * m) / long,
    ];
    const open = gaps
      .map(([x, z]) => {
        const along = ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / long;
        const [nx, nz] = at(along);
        return { along, off: Math.hypot(nx - x, nz - z) };
      })
      // One that comes down by a corner needs the rails on both sides of it open.
      .filter(({ along, off }) => off < 3 && along > -0.8 && along < long + 0.8)
      .sort((one, two) => one.along - two.along);
    let from = 0;
    for (const { along } of open) {
      if (along - 1 > from) rails.push([at(from), at(along - 1)]);
      from = along + 1;
    }
    if (from < long) rails.push([at(from), q]);
  }
  return rails;
}

export function* raiseVillage(
  b: PlaceBuilder,
  night: boolean,
  rails: readonly Rail[],
): Building<void> {
  yield* lay(b, DECK, 8, { uv: ART.planks });
  underneath(b, DECK, 0, 28, WATER_Y - DECK_Y);
  yield;
  for (const [from, to] of rails) railing(b, from, to);
  yield;
  const roll = dice(5);
  let next = 0;
  const wares = (): Trade => {
    next += 1 + Math.floor(roll() * 2);
    return TRADES[next % TRADES.length] ?? 'sweets';
  };
  for (const [i, one] of HOUSES.entries()) {
    raiseHouse(b, one, i, night, wares);
    yield;
  }
  walks(b);
  yield;
  gate(b);
  crabStatue(b, 9, 8);
  yield;
  lights(b);
  yield;
  // The aquarium, plain walls and one whole side of fish.
  wallsOf(AQUARIUM).forEach(({ x, z, yaw, wide }, side) => {
    b.at(x, 0, z, yaw, () => {
      clad(b, wide, 0, 11, { uv: ART.steel, hex: 0xc9d3d3 });
      if (side === 1 || side === 2)
        b.shining(() => {
          for (const k of [-0.25, 0.25])
            b.panel(k * wide, 3.6, 0.08, wide * 0.46, 6.2, { uv: ART.lapis });
        });
      b.panel(0, 0, 0.06, wide * 0.8, 2.8, { hex: 0x2c4450 });
    });
  });
  const [ax, az, bx, bz] = AQUARIUM;
  b.quad([ax, 11, bz], [bx, 11, bz], [bx, 11, az], [ax, 11, az], { hex: 0x9aa0a0 });
  yield;
  for (const [x, z] of LAMPS) lampPost(b, x, z);
  for (const [x, z, hex] of FLOWERS) planter(b, x, z, hex);
  for (const [x, z, yaw] of BENCHES) bench(b, x, z, yaw);
}

const LAMPS: readonly Spot2[] = Object.freeze([
  [-6, 14],
  [-46, 8],
  [-24, 60],
  [-33, 94],
  [16.2, 252],
  [18.6, 270],
  [17.6, 288],
  [-2, 306],
  [-24, 310],
  [-52, 312],
  [-74, 308],
  [-30, 231],
  [-49, 250],
  [-52, 290],
] as const);
const FLOWERS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-13.4, 32, 0xe8553d],
  [-35.4, 31, 0xf2b134],
  [-28, 66, 0xf4a6bf],
  [-32, 84, 0xe8553d],
  [-24, 145, 0xf2b134],
  [-29.4, 160, 0xf4a6bf],
  [-24.2, 172, 0xe8553d],
  [-29.2, 184, 0xffffff],
  [-25, 200, 0xf2b134],
  [-23.6, 238, 0xf4a6bf],
  [-38, 262, 0xe8553d],
  [-29, 292, 0xf2b134],
] as const);
/** The seats look over the water, or at whoever comes by. */
const BENCHES: readonly (readonly [number, number, number])[] = Object.freeze([
  [14.4, 256, Math.PI / 2],
  [15.4, 281, Math.PI / 2],
  [-10, 306, 0],
  [-64, 312, 0],
  [-20.4, 236, -Math.PI / 2],
  [-24.6, 152, -Math.PI / 2],
  [-29, 172, Math.PI / 2],
] as const);

/** What stands in the way on the pier, by how high the feet are that want past. */
export interface PierSolids {
  readonly always: readonly Blocker[];
  readonly below: readonly Blocker[];
  readonly above: readonly Blocker[];
}

export function pierSolids(pier: Laid, rails: readonly Rail[]): PierSolids {
  const rail = ([x0, z0]: Spot2, [x1, z1]: Spot2, y: number): Blocker =>
    pier.fence(x0, z0, x1, z1, y + 1.12, 0.24);
  const thing = (x: number, z: number, r: number, high: number): Blocker =>
    pier.solid(x - r, z - r, x + r, z + r, high);
  const posts: Blocker[] = [];
  for (const [x, [, z0, , z1]] of [
    [-21.3, WALK_W],
    [-32.1, WALK_E],
  ] as const)
    for (let z = z0 + 0.4; z < z1; z += 5.2) posts.push(thing(x, z, 0.14, 3.6));
  return {
    always: [
      ...rails.map(([from, to]) => rail(from, to, 0)),
      ...HOUSES.map(({ at: [x0, z0, x1, z1], high }) =>
        pier.solid(x0 - 0.2, z0 - 0.2, x1 + 0.2, z1 + 0.2, high),
      ),
      pier.solid(...AQUARIUM, 11),
      ...[-1, 1].map((s) => thing(GATE.x + s * GATE.half, GATE.z, 1.2, 8)),
      ...STAIRS.flatMap((one) =>
        [one.x0, one.x1].map((x) => pier.fence(x, one.z0 + 0.3, x, one.z1, UPPER_Y + 1.1, 0.16)),
      ),
      thing(9, 8, 1.6, 1.6),
      ...LAMPS.map(([x, z]) => thing(x, z, 0.18, 4)),
      ...FLOWERS.map(([x, z]) => thing(x, z, 0.5, 0.75)),
      ...BENCHES.map(([x, z, yaw]) => {
        const isAcross = Math.abs(Math.sin(yaw)) > 0.5;
        const [w, d] = isAcross ? [0.3, 1] : [1, 0.3];
        return pier.solid(x - w, z - d, x + w, z + d, 0.45);
      }),
    ],
    below: [
      ...posts,
      ...STAIRS.map((one) => pier.solid(one.x0, one.z1 - 3, one.x1, one.landing, 3.6)),
    ],
    above: [...UPPER_RAILS, ...GAP_RAILS].map(([from, to]) => rail(from, to, UPPER_Y)),
  };
}

/**
 * The ground floors of Chinatown and what grows out of the storeys over them. Everything stands a
 * hand's breadth out from the walls of the city's own houses, whose painted shops it covers.
 */

import type { Post } from './people.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import { strut } from '../sights/shapes.js';
import { slab, turned, type Site } from '../squares/kit.js';

import { boardOf, bladeOf, CRATES, crateOf, paint, piece, viewOf } from './page.js';
import type { Spot2, StreetName, Wall } from './plan.js';
import { GILT, IMPERIAL, JADE, LACQUER, roof } from './roofs.js';
import { HANGINGS, NAMES, type Trade } from './words.js';

/** The shaders of the city paint shops this high, and storeys of about this height over them. */
const SHOP_M = 4.1;
const STOREY_M = 2.7;
const OUT_M = 0.3;

const TILES = [0xa3221b, 0x14603f, 0xe9dfc6, 0x7fae98, 0x8c5a34, 0xc9a24a, 0x33524f];
const CLOTHS = [0xc2241c, 0x1b6b4a, 0xe8a92c, 0x2b5b9b, 0xd9cdb0];

/** What is sold where, the likeliest most often. */
const SOLD: Readonly<Record<StreetName, readonly Trade[]>> = Object.freeze({
  grant: ['gifts', 'gifts', 'tea', 'gold', 'dining', 'china', 'lanterns', 'bakery', 'gifts', 'herbs', 'gold', 'books', 'woks'],
  stockton: ['grocer', 'fish', 'grocer', 'herbs', 'roast', 'grocer', 'bakery', 'fish', 'grocer', 'noodles', 'tea', 'grocer', 'woks'],
  waverly: ['temple', 'hair', 'dining', 'tea', 'temple', 'herbs', 'hair', 'books'],
  ross: ['hair', 'temple', 'tea', 'herbs'],
  cross: ['noodles', 'dining', 'herbs', 'grocer', 'roast', 'tea', 'bakery', 'hair', 'dining', 'gifts'],
}); // prettier-ignore

/** Counts what has been used, so that the same board does not hang twice in a row. */
export interface Signs {
  board(trade: Trade): number;
  blade(trade: Trade): number;
}
export function newSigns(): Signs {
  const used = new Map<string, number>();
  const next = (key: string, from: readonly number[]): number => {
    const n = used.get(key) ?? 0;
    used.set(key, n + 1);
    return from[n % from.length] ?? 0;
  };
  const of = (list: readonly number[], isIt: (n: number) => boolean): readonly number[] =>
    list.filter(isIt);
  const boards = NAMES.map((_, n) => n);
  const blades = HANGINGS.map((_, n) => n);
  return {
    board: (trade) =>
      next(
        `b${trade}`,
        of(boards, (n) => NAMES[n]?.trade === trade),
      ),
    blade: (trade) => next(`h${trade}`, of(blades, (n) => HANGINGS[n]?.trades.includes(trade) === true)), // prettier-ignore
  };
}

export interface Shop {
  readonly trade: Trade;
  readonly at: Spot2;
  readonly yaw: number;
  readonly w: number;
}

export interface Fronts {
  readonly street: StreetName;
  readonly signs: Signs;
  /** Doors of others that stay as they are, and how much wall belongs to each. */
  readonly keep: readonly (readonly [x: number, z: number, halfM: number])[];
  /** Whoever stands by the crates, to be added to. */
  readonly sellers: Post[];
  /** The storeys over the shops are somebody else's. */
  readonly isBare?: boolean;
}

const pick = <T>(roll: () => number, from: readonly T[]): T => from[Math.floor(roll() * from.length)]!; // prettier-ignore

/** All shops of one wall, a step each. */
export function* dressWall(site: Site, wall: Wall, on: Fronts): Generator<undefined, void> {
  const { b, ground, roll } = site;
  const count = Math.max(1, Math.round(wall.w / (on.street === 'ross' ? 9 : 6.4)));
  const w = wall.w / count;
  for (let i = 0; i < count; i += 1) {
    const along = -wall.w / 2 + w * (i + 0.5);
    const [x, z] = turned([wall.x, wall.z], wall.yaw, along, 0);
    if (on.keep.some(([kx, kz, half]) => Math.hypot(kx - x, kz - z) < half + w / 2)) continue;
    const under = [-0.5, 0, 0.5].map((e) => {
      const [gx, gz] = turned([wall.x, wall.z], wall.yaw, along + e * w, 0.5);
      return ground(gx, gz);
    });
    const [g, low] = [Math.max(...under), Math.min(...under)];
    // A street this steep has steps in front of its doors, not shops.
    if (g - low > 1.9) continue;
    const trade = pick(roll, SOLD[on.street]);
    b.at(x, g, z, wall.yaw, () => {
      b.flush = true;
      shop(b, w, g - low, wall.foot + SHOP_M - g, trade, on, roll);
      b.flush = false;
    });
    yield;
    const hasRoom = wall.road >= 4 && on.street !== 'waverly' && on.street !== 'ross';
    if (hasRoom && on.street !== 'grant') goods(site, [x, z], wall.yaw, w, trade, on.sellers);
    else if (hasRoom && trade === 'gifts') rack(site, [x, z], wall.yaw, w);
  }
  if (on.isBare !== true) storeys(site, wall, on.street);
  yield;
}

function shop(
  b: PlaceBuilder,
  w: number,
  drop: number,
  /** How high the painted shop behind it goes: that much has to be covered. */
  coverM: number,
  trade: Trade,
  { street, signs }: Fronts,
  roll: () => number,
): void {
  const tone = paint(pick(roll, TILES));
  const post = paint(pick(roll, [LACQUER, LACQUER, 0x14603f, 0x2a211d]));
  const face = OUT_M;
  const isLane = street === 'waverly' || street === 'ross';
  const doorAt = pick(roll, [-1, 1]) * (w / 2 - 1.05);
  const glassW = w - 2.1;
  const glassAt = -Math.sign(doorAt) * 0.9;
  const foot = -drop - 0.2;

  // The step wall under the window, the window, and the door beside it.
  b.box(glassAt, foot, 0, glassW, 0.6 - foot, face * 2, tone);
  b.shining(() => {
    const panes = Math.max(1, Math.round(glassW / 2.7));
    for (let n = 0; n < panes; n += 1)
      b.panel(glassAt - glassW / 2 + (glassW / panes) * (n + 0.5), 0.6, 0.16, glassW / panes - 0.07, 1.75, viewOf(trade)); // prettier-ignore
  });
  b.panel(doorAt, foot, 0.1, 1.5, 0.3 - foot, tone);
  b.panel(doorAt, -0.02, 0.12, 1.15, 2.37, piece('door'));
  for (const side of [-1, 1])
    b.panel(doorAt + side * 0.66, 0.5, 0.17, 0.2, 1.6, piece(side < 0 ? 'coupletB' : 'coupletA'));
  // Over both: fretwork, and the board.
  b.box(
    0,
    2.35,
    0,
    w,
    0.55,
    face * 2,
    post,
    piece('rail', pick(roll, [0xd9a441, 0x7fc0a0, 0xe05a44])),
  );
  const board = boardOf(signs.board(trade));
  const boardW = Math.min(w - 0.3, 5.4);
  b.box(0, 2.9, 0, w, 0.95, face * 2, tone);
  b.shining(() => {
    b.panel(0, 2.95, face + 0.03, boardW, boardW / 6.2, board);
  });
  const top = Math.max(3.85, coverM);
  if (top - 3.85 > 0.25) {
    // Where the street falls away the shop grows taller than its neighbour.
    b.box(0, 3.85, 0, w, top - 3.85, face * 1.4, tone);
    if (top - 3.85 > 1.1) b.panel(0, 4.05, face * 0.7 + 0.03, w - 1, top - 4.25, piece('rail', 0x7fc0a0)); // prettier-ignore
  }
  for (const side of [-1, 1])
    b.box(side * (w / 2 - 0.13), foot, 0, 0.26, top - foot, face * 2 + 0.12, post);

  const wears = roll();
  // Side streets are plainer than the two that people come for.
  const isMain = street === 'grant' || street === 'stockton';
  if (street !== 'ross' && wears < (isMain ? 0.45 : 0.3)) {
    roof(b, 0, top, 0, { eaves: [w / 2, 1.05], top: [w / 2 - 0.35, 0.1], high: 0.62, lift: 0.3, tiles: roll() < 0.6 ? JADE : IMPERIAL, isLeanTo: true }); // prettier-ignore
    lamps(b, w, top - 0.5);
  } else if (!isLane && wears < 0.8) awning(b, w, pick(roll, CLOTHS));
  else if (isMain || roll() < 0.4) lamps(b, w, 2.2);

  if (street !== 'ross' && roll() < 0.62) {
    const high = 2.9;
    const y = top + 0.55;
    const blade = bladeOf(signs.blade(trade));
    b.at(-Math.sign(doorAt) * (w / 2 - 0.35), y, 0, 0, () => {
      b.shining(() => {
        for (const side of [-1, 1])
          b.at(side * 0.09, 0, 0.72, (side * Math.PI) / 2, () => {
            b.panel(0, 0, 0, high * 0.274, high, blade);
          });
      });
      b.box(0, -0.06, 0.72, 0.17, high + 0.12, 0.86, paint(0x2a211d));
      for (const up of [0.4, high - 0.3]) strut(b, [0, up, 0], [0, up, 0.32], 0.06, paint(0x2a211d), 3); // prettier-ignore
    });
  }
}

function lamps(b: PlaceBuilder, w: number, y: number): void {
  for (const side of [-1, 1]) lantern(b, side * (w / 2 - 0.5), y, 0.75, 0.21);
}

/** A round paper lantern, its middle at `y`. */
export function lantern(b: PlaceBuilder, x: number, y: number, z: number, r: number): void {
  const SIDES = 5;
  const ring = (i: number, wide: number, up: number): readonly [number, number, number] => {
    const turn = (i / SIDES) * Math.PI * 2;
    return [x + Math.sin(turn) * wide, y + up, z + Math.cos(turn) * wide];
  };
  b.shining(() => {
    const paper = piece('lantern');
    for (let i = 0; i < SIDES; i += 1) {
      const [left, right] = i % 2 === 0 ? [0, 0.5] : [0.5, 1];
      b.quad(ring(i, r * 0.5, -r * 0.85), ring(i + 1, r * 0.5, -r * 0.85), ring(i + 1, r, 0), ring(i, r, 0), paper, [left, 0, right, 0.5]); // prettier-ignore
      b.quad(ring(i, r, 0), ring(i + 1, r, 0), ring(i + 1, r * 0.5, r * 0.85), ring(i, r * 0.5, r * 0.85), paper, [left, 0.5, right, 1]); // prettier-ignore
    }
  });
  strut(b, [x, y + r * 0.8, z], [x, y + r * 1.15, z], r * 0.8, paint(GILT), 3);
  strut(b, [x, y - r * 0.8, z], [x, y - r * 2, z], r * 0.3, paint(IMPERIAL), 3);
}

function awning(b: PlaceBuilder, w: number, hex: number): void {
  const strips = Math.max(4, Math.round(w / 1.05));
  const step = (w - 0.1) / strips;
  for (let i = 0; i < strips; i += 1) {
    const x = -w / 2 + 0.05 + i * step;
    const wears = paint(i % 2 === 0 ? hex : 0xf0e8d2);
    const [y, z] = [2.3, 1.5];
    b.quad([x, y, z], [x + step, y, z], [x + step, 2.85, OUT_M], [x, 2.85, OUT_M], wears);
    b.quad([x, y - 0.2, z], [x + step, y - 0.2, z], [x + step, y, z], [x, y, z], wears);
  }
  const [l, r] = [-w / 2 + 0.05, w / 2 - 0.05];
  b.quad([l, 2.83, OUT_M], [r, 2.83, OUT_M], [r, 2.28, 1.5], [l, 2.28, 1.5], paint(0xd9cdb0));
}

const HEAPS: Readonly<Partial<Record<Trade, readonly number[]>>> = Object.freeze({
  grocer: [0, 1, 2, 3, 4, 5, 6],
  roast: [1, 6],
  herbs: [7, 5, 7],
  fish: [],
  tea: [7],
});

/** Crates on the pavement, close to the window: greens at the front, fruit in heaps behind. */
function goods(site: Site, at: Spot2, yaw: number, w: number, trade: Trade, sellers: Post[]): void {
  const { b, ground, roll } = site;
  const heaps = HEAPS[trade];
  if (heaps === undefined) return;
  // The door stays free: it is at one end or the other, so the crates keep to the middle.
  const long = Math.min(w - 3.6, 3.2);
  if (long < 1.1) return;
  const [x, z] = turned(at, yaw, 0, OUT_M + 0.55);
  const y = ground(x, z);
  const [x0, z0] = turned(at, yaw, -long / 2, OUT_M + 0.55);
  const [x1, z1] = turned(at, yaw, long / 2, OUT_M + 0.55);
  const low = Math.min(y, ground(x0, z0), ground(x1, z1)) - 0.1;
  b.at(x, y, z, yaw, () => {
    const count = Math.max(1, Math.round(long / 0.75));
    const step = long / count;
    b.box(0, low - y, 0, long, 0.55 + y - low, 0.86, paint(0x6b4a2a));
    for (let i = 0; i < count; i += 1) {
      const cx = -long / 2 + step * (i + 0.5);
      if (trade === 'fish') {
        tank(b, cx, 0.55, step - 0.05);
        continue;
      }
      for (const row of [0, 1]) {
        const wares = crateOf((pick(roll, heaps) + row) % CRATES);
        crate(b, cx, 0.55 + row * 0.2, 0.22 - row * 0.44, step - 0.04, 0.42, wares);
      }
    }
  });
  slab(site, [x, z], yaw, long, 0.86, 1.1);
  // One of them to every other shop: the rest are inside, where it is warm.
  if (sellers.length > 0 && Math.min(...sellers.map((one) => Math.hypot(one.x - x, one.z - z))) < 15) return; // prettier-ignore
  const [sx, sz] = turned(at, yaw, long / 2 + 0.36, OUT_M + 0.5);
  const seed = 200 + (Math.round(Math.abs(sx * 7 + sz * 3)) % 97);
  sellers.push({ x: sx, z: sz, y: ground(sx, sz), yaw, doing: 'sell', seed });
}

function crate(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  wares: Paint,
): void {
  // prettier-ignore
  b.box(x, y - 0.02, z, w, 0.16, d, paint(0xb58a52));
  const [l, r, f, k] = [x - w / 2 + 0.03, x + w / 2 - 0.03, z + d / 2 - 0.03, z - d / 2 + 0.03];
  const [low, high] = [y + 0.13, y + 0.27];
  // Heaped, and tipped towards who is meant to buy it.
  b.quad(
    [l, low, f],
    [r, low, f],
    [r, high, z - 0.05],
    [l, high, z - 0.05],
    wares,
    [0, 0, 1, 0.62],
  );
  b.quad([l, high, z - 0.05], [r, high, z - 0.05], [r, low + 0.08, k], [l, low + 0.08, k], wares, [0, 0.62, 1, 1]); // prettier-ignore
}

function tank(b: PlaceBuilder, x: number, y: number, w: number): void {
  b.box(x, y, 0, w, 0.08, 0.7, paint(0x2d3a3e));
  b.shining(() => {
    b.box(x, y + 0.08, 0, w - 0.04, 0.52, 0.64, piece('tank'));
  });
  b.box(x, y + 0.6, 0, w, 0.05, 0.7, paint(0x2d3a3e));
}

/** Postcards, fans and T-shirts by the door, on wheels. */
function rack(site: Site, at: Spot2, yaw: number, w: number): void {
  const { b, ground, roll } = site;
  const side = roll() < 0.5 ? -1 : 1;
  const [x, z] = turned(at, yaw, side * (w * 0.16), OUT_M + 0.5);
  b.at(x, ground(x, z), z, yaw, () => {
    b.box(0, 0, 0, 0.5, 0.08, 0.5, paint(0x2a2a2e));
    for (const turn of [0, 1, 2, 3])
      b.at(0, 0, 0, (turn * Math.PI) / 2, () => {
        b.panel(0, 0.25, 0.22, 0.44, 1.35, piece('cards'));
      });
    b.box(0, 1.6, 0, 0.48, 0.05, 0.48, paint(LACQUER));
  });
  slab(site, [x, z], yaw, 0.5, 0.5, 1.7);
}

/** Balconies, loggias and roofs over the shops. */
function storeys({ b, roll }: Site, wall: Wall, street: StreetName): void {
  const { w, foot, top, x, z, yaw } = wall;
  const walls = top - Math.min(0.95, (top - foot) * 0.2) - foot;
  const upper = walls - SHOP_M;
  if (upper < STOREY_M) return;
  const floors = Math.max(1, Math.floor(upper / STOREY_M));
  const storey = upper / floors;
  const kind = roll();
  // The narrow lanes are where the balconies are; the side streets have them now and then.
  const hasBalconies = street === 'waverly' ? kind < 0.7 : street === 'grant' ? kind < 0.4 : kind < 0.26; // prettier-ignore
  const hasRoof = street === 'cross' ? kind < 0.3 : kind < 0.72;
  const iron = pick(roll, [0xc23a2c, 0x2f8a63, 0xd9a02c, 0x2f6f9a]);
  const span = Math.min(w - 1, 9.5);
  if (w < 5 || floors > 5) return;
  b.at(x, foot + SHOP_M, z, yaw, () => {
    b.flush = true;
    if (hasBalconies)
      for (let n = 0; n < Math.min(floors, 4); n += 1) {
        balcony(b, n * storey, span, storey, iron, n === Math.min(floors, 4) - 1);
      }
    if (hasRoof)
      roof(b, 0, top - foot - SHOP_M - 0.55, 0, { eaves: [w / 2 + 0.05, 1.15], top: [w / 2 - 0.2, 0.02], high: 0.95, lift: 0.5, tiles: roll() < 0.65 ? JADE : IMPERIAL, isLeanTo: true, crest: true }); // prettier-ignore
    b.flush = false;
  });
}

function balcony(
  b: PlaceBuilder,
  y: number,
  w: number,
  storey: number,
  iron: number,
  isTop: boolean,
): void {
  const deep = 0.95;
  b.box(0, y - 0.14, deep / 2, w, 0.16, deep, paint(0xd9cdb0));
  const rail = piece('rail', iron);
  const parts = Math.max(1, Math.round(w / 3));
  for (let i = 0; i < parts; i += 1)
    b.panel(-w / 2 + (w / parts) * (i + 0.5), y + 0.02, deep, w / parts, 0.92, rail);
  for (const side of [-1, 1])
    b.at((side * w) / 2, y, deep / 2, (side * Math.PI) / 2, () => {
      b.panel(0, 0.02, 0, deep, 0.92, rail);
    });
  b.box(0, y + 0.92, deep - 0.03, w + 0.06, 0.06, 0.1, paint(0x2a211d));
  const posts = Math.max(2, Math.round(w / 3) + 1);
  for (let i = 0; i < posts; i += 1) {
    const px = -w / 2 + 0.08 + ((w - 0.16) / (posts - 1)) * i;
    strut(b, [px, y, deep - 0.1], [px, y + storey - 0.14, deep - 0.1], 0.16, paint(LACQUER), 3);
  }
  if (!isTop) return;
  // The best floor is the top one: a beam of dragons, and lanterns from it.
  const beams = Math.max(1, Math.round(w / 5));
  for (let i = 0; i < beams; i += 1)
    b.panel(-w / 2 + (w / beams) * (i + 0.5), y + storey - 0.62, deep, w / beams, 0.6, piece('frieze')); // prettier-ignore
  b.box(0, y + storey - 0.06, deep / 2, w + 0.1, 0.12, deep + 0.1, paint(GILT));
  for (const side of [-1, 1]) lantern(b, side * (w / 2 - 0.9), y + storey - 0.95, deep - 0.3, 0.24);
}

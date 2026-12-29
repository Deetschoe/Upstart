/**
 * Draws the south Mission, one tile at a time and a little at a time.
 *
 * Each tile is one buffer: what is worth drawing from far away first, then the paint, the awnings,
 * the trees and the lamps, so that a distant tile is the same buffer drawn shorter.
 */

import { hash2 } from '../airport/hash.js';
import type { HeightGrid } from '../airport/land.js';
import { lineWidth } from '../airport/lettering.js';
import { Shape, SKIN, type Lay, type Plan } from '../airport/shape.js';
import { writeOn } from '../airport/signs.js';
import { drawHome } from '../home/facade.js';

import {
  ALLEY, CROSSINGS, inPark, REGION, STRETCHES, toPlan, toWorld, TURN_RAD, VALENCIA,
  VALENCIA_U, yardsOf, type Street, type Stretch, type Yard,
} from './plan.js'; // prettier-ignore
import { palms } from './park-plan.js';
import { deckOf, drawParklet, parklets } from './parklets.js';
import { rampOf, type House, type Place } from './place.js';
import { palmTree, planeTree, streetTree } from './planting.js';
import { nameOver } from './shop-names.js';
import { isBeforeDoor, isTaken } from '../valencia/fronts.js';

export const TILE_COLS = 3;
export const TILE_ROWS = 3;
const TILE_X = (REGION.maxX - REGION.minX) / TILE_COLS;
const TILE_Z = (REGION.maxZ - REGION.minZ) / TILE_ROWS;

const TAR = 0x3a3b3e;
const PAVING = 0xa5a196;
const GRASS = 0x69976c;
const LAWN = 0x6f9f63;
/** What shows between two yards, where the fence is, and behind a house without one. */
const EARTH = 0x6d6048;
const BEDS = 0x5c6b45;
/** Nobody mows much here: some lawns, and as many yards of slabs, boards, gravel or bushes. */
const YARDS: readonly number[] = Object.freeze([
  0x74905a, 0x9d978b, 0x8b6f52, 0x67824f, 0xa89f8c, 0x55703f, 0x8f8a80, 0x7f9263, 0x9c7a5a,
  0x6b5e4b,
]);
const FLOORS: readonly number[] = Object.freeze([0x9d978b, 0x8b6f52, 0xa89f8c, 0x8f8a80]);
const PAINT = 0xe6e4da;
const BIKE_GREEN = 0x3f8f63;
const STEEL = 0x4b5054;
const LAMP = 0xffe2ad;

const CLOTH: readonly number[] = Object.freeze([
  0xb8412f, 0x2f6f6a, 0xe0b13c, 0x37508c, 0x7a3b5e, 0x3f7a45, 0xe8dfc8, 0xd9713a,
]);
const pick = <T>(list: readonly T[], n: number, spare: T): T => list[n % list.length] ?? spare;

export interface TileGeometry {
  readonly shape: Shape;
  /** Vertices that are worth drawing from far away. */
  readonly farCount: number;
}

function tileAt(x: number, z: number): number {
  const i = Math.min(TILE_COLS - 1, Math.max(0, Math.floor((x - REGION.minX) / TILE_X)));
  const j = Math.min(TILE_ROWS - 1, Math.max(0, Math.floor((z - REGION.minZ) / TILE_Z)));
  return j * TILE_COLS + i;
}

/** The middle of a tile, which its corners are measured from. */
export function tileOrigin(tile: number): readonly [number, number] {
  return [
    REGION.minX + ((tile % TILE_COLS) + 0.5) * TILE_X,
    REGION.minZ + (Math.floor(tile / TILE_COLS) + 0.5) * TILE_Z,
  ];
}

/** A rectangle of the plan, turned with the streets. */
const oblong = (minU: number, maxU: number, minV: number, maxV: number): Plan => [
  toWorld(minU, maxV),
  toWorld(maxU, maxV),
  toWorld(maxU, minV),
  toWorld(minU, minV),
];

function layOf(street: Street, at = street.at, half = street.half): Lay {
  const [x, z] = street.axis === 'ns' ? toWorld(at, 0) : toWorld(0, at);
  const [ox, oz] = toWorld(0, 0);
  const [ux, uz] = street.axis === 'ns' ? toWorld(0, 1) : toWorld(1, 0);
  return { x, z, dx: ux - ox, dz: uz - oz, half };
}

export function* buildTile(place: Place, tile: number): Generator<void, TileGeometry> {
  const [x0, z0] = tileOrigin(tile);
  const far = new Shape(x0, 0, z0);
  const near = new Shape(x0, 0, z0);
  const { grid } = place;
  const mine = (u: number, v: number): boolean => tileAt(...toWorld(u, v)) === tile;

  /** Where something may stand: on ground of ours, and clear of its rim. */
  const inOurs = (x: number, z: number): boolean =>
    x > grid.x0 + 1 &&
    x < grid.x0 + grid.cols * grid.dx - 1 &&
    z > REGION.minZ + 4 &&
    z < REGION.maxZ &&
    place.isHere(x, z);

  // --- Bare ground -------------------------------------------------------------------------------
  for (let j = 0; j < grid.rows; j += 1) {
    for (let i = 0; i < grid.cols; i += 1) {
      const west = grid.x0 + i * grid.dx;
      const north = grid.z0 + j * grid.dz;
      const midX = west + grid.dx / 2;
      const midZ = north + grid.dz / 2;
      if (tileAt(midX, midZ) !== tile) continue;
      if (!place.isHere(midX, midZ) && !place.isHere(midX - grid.dx, midZ) && !place.isHere(midX, midZ + grid.dz)) continue; // prettier-ignore
      cell(far, grid, i, j);
    }
    if (j % 18 === 17) yield;
  }

  /** Over our own ground, and over everybody else's where a street runs out on it. */
  const lay = (shape: Shape, plan: Plan, hex: number, skin: number, how: Lay, over = 0): void => {
    for (const piece of place.cut(plan)) {
      shape.drape(grid, piece, (z) => place.lift(z) + over, hex, skin, how);
    }
    if (place.ramp !== null) shape.drape(place.ramp, rampOf(plan), () => over, hex, skin, how);
  };

  // --- Streets -----------------------------------------------------------------------------------
  for (const stretch of STRETCHES) {
    for (const part of halves(stretch)) {
      const { street, from, to } = part;
      const middle = (from + to) / 2;
      // A street runs on for hundreds of metres past the last corner; it is cut off at the edge.
      const [px, pz] = street.axis === 'ns' ? [street.at, middle] : [middle, street.at];
      if (!mine(px, pz)) continue;
      strips(part);
      yield;
    }
  }

  function strips(part: Part): void {
    const { street, from, to, crossing } = part;
    const across = (a: number, b: number, start = from, end = to): Plan =>
      street.axis === 'ns'
        ? oblong(street.at + a, street.at + b, start, end)
        : oblong(start, end, street.at + a, street.at + b);
    const cross = crossing === null ? {} : { crossAt: crossing.at, crossHalf: crossing.half };
    const { half, pave, median } = street;
    if (median === undefined) {
      lay(far, across(-half, half), TAR, SKIN.road, { ...layOf(street), ...cross });
    } else {
      const lane = (half - median) / 2;
      for (const side of [-1, 1]) {
        const at = side * (median + lane);
        const how = { ...layOf(street, street.at + at, lane), ...cross };
        lay(far, across(at - lane, at + lane), TAR, SKIN.road, how);
      }
      greenStrip(part, across);
    }
    // Along the cross streets the pavement stops short of the corner, which belongs to the other.
    const gapA = street.axis === 'ew' && part.starts !== null ? part.starts.pave : 0;
    const gapB = street.axis === 'ew' && part.ends !== null ? part.ends.pave : 0;
    const how = { ...layOf(street), kerb: half, ...cross };
    for (const side of [-1, 1]) {
      const a = side < 0 ? -half - pave : half;
      lay(far, across(a, a + pave, from + gapA, to - gapB), PAVING, SKIN.pavement, how);
    }
    if (street.at === VALENCIA_U && street.axis === 'ns') bikeLanes(part, across);
    furnish(part);
  }

  function greenStrip(
    part: Part,
    across: (a: number, b: number, start: number, end: number) => Plan,
  ): void {
    const { street, from, to } = part;
    const median = street.median ?? 0;
    const start = part.starts === null ? from : from + 5.4;
    const end = part.ends === null ? to : to - 5.4;
    const how = layOf(street);
    if (start > from) lay(far, across(-median, median, from, start), TAR, SKIN.tar, how);
    if (end < to) lay(far, across(-median, median, end, to), TAR, SKIN.tar, how);
    // Kerbs and grass side by side: the ground skin is tested behind whatever it is laid on.
    lay(far, across(-median, -median + 0.3, start, end), PAVING, SKIN.plain, how, 0.1);
    lay(far, across(median - 0.3, median, start, end), PAVING, SKIN.plain, how, 0.1);
    lay(far, across(-median + 0.3, median - 0.3, start, end), GRASS, SKIN.ground, how, 0.1);
  }

  /** Between the parked cars and the traffic, green where it meets a crossing. */
  function bikeLanes(
    part: Part,
    across: (a: number, b: number, start: number, end: number) => Plan,
  ): void {
    const { street, from, to, crossing } = part;
    const how = layOf(street);
    const nearIsStart = crossing !== null && crossing.at < from;
    const start = part.starts === null ? from : from + 5;
    const end = part.ends === null ? to : to - 5;
    for (const side of [-1, 1]) {
      const band = (a: number, b: number): readonly [number, number] =>
        side < 0 ? [-b, -a] : [a, b];
      lay(near, across(...band(3.42, 3.56), start, end), PAINT, SKIN.plain, how, 0.02);
      if (crossing === null) continue;
      const [a, b] = nearIsStart ? [start, start + 13] : [end - 13, end];
      lay(near, across(...band(3.62, 5), a, b), BIKE_GREEN, SKIN.plain, how, 0.02);
      // Its other edge, and a dash of green now and then on the way to the next crossing.
      lay(near, across(...band(5.04, 5.14), a, b), PAINT, SKIN.plain, how, 0.02);
      for (let k = 1; k * 9 + 13 < end - start; k += 1) {
        const at = nearIsStart ? start + 13 + k * 9 : end - 13 - k * 9;
        lay(near, across(...band(3.62, 5), at - 1.5, at + 1.5), BIKE_GREEN, SKIN.plain, how, 0.02);
      }
    }
  }

  /** Lamps and trees along both kerbs. */
  function furnish(part: Part): void {
    const { street, from, to } = part;
    const place2 = (along: number, off: number): readonly [number, number] =>
      street.axis === 'ns' ? toWorld(street.at + off, along) : toWorld(along, street.at + off);
    const quiet = street.lane === true;
    const main = street.at === VALENCIA_U && street.axis === 'ns';
    const step = main ? 12.5 : 19;
    let n = 0;
    for (let along = from + 9; along < to - 6; along += step / 2) {
      n += 1;
      const side = n % 2 === 0 ? 1 : -1;
      const [x, z] = place2(along, side * (street.half + 0.75));
      if (!inOurs(x, z)) continue;
      const chance = hash2(Math.round(along), Math.round(street.at) + side);
      const y = place.groundAt(x, z) + place.lift(z);
      if (n % (quiet ? 8 : 5) === 0) {
        lamp(x, y, z, street.axis === 'ns' ? -side : 0, street.axis === 'ns' ? 0 : -side);
      } else if (main && chance < 0.84) {
        if (!isBeforeDoor(side, along)) planeTree(near, x, y, z, chance);
      } else if (!main && chance < 0.42 && !(street.median !== undefined && chance > 0.3)) {
        streetTree(near, x, y, z, 0.8 + chance * 0.7, chance);
      } else if (main && chance > 0.9) {
        cabinet(x, y, z, chance);
      }
    }
  }

  function lamp(x: number, y: number, z: number, armU: number, armV: number): void {
    near.box(x, y - 0.1, z, 0.15, 6.6, 0.15, STEEL, SKIN.plain, TURN_RAD);
    const [ox, oz] = toWorld(0, 0);
    const [ax, az] = toWorld(armU, armV);
    const wide = 0.3 + Math.abs(armU) * 1.2;
    const deep = 0.3 + Math.abs(armV) * 1.2;
    const [mx, mz] = [x + (ax - ox) * 0.7, z + (az - oz) * 0.7];
    near.box(mx, y + 6.4, mz, wide, 0.13, deep, LAMP, SKIN.sign, TURN_RAD, true);
  }

  /** The signal box at a corner, which somebody has painted. */
  function cabinet(x: number, y: number, z: number, seed: number): void {
    const n = Math.floor(seed * 977);
    const base = pick(CLOTH, n, 0x2f6f6a);
    near.box(x, y, z, 0.62, 1.42, 0.5, base, SKIN.plain, TURN_RAD);
    near.box(x, y + 0.35 + seed * 0.2, z, 0.64, 0.24, 0.52, pick(CLOTH, n + 3, 0xe0b13c), SKIN.plain, TURN_RAD); // prettier-ignore
    near.box(x, y + 0.85, z, 0.64, 0.16, 0.52, pick(CLOTH, n + 5, 0xe8dfc8), SKIN.plain, TURN_RAD);
    near.box(x, y + 1.42, z, 0.7, 0.06, 0.58, STEEL, SKIN.plain, TURN_RAD);
  }

  // --- Junctions ---------------------------------------------------------------------------------
  for (const { ns, ew, north, south, west, east } of CROSSINGS) {
    if (!mine(ns.at, ew.at)) continue;
    const { half: h, pave: p } = ns;
    const { half: k, pave: q } = ew;
    const plain = layOf(ns);
    lay(far, oblong(ns.at - h, ns.at + h, ew.at - k, ew.at + k), TAR, SKIN.tar, plain);
    const alongNs = { ...plain, kerb: h };
    const alongEw = { ...layOf(ew), kerb: k };
    // Where a street ends against another, that one's pavement goes on past it.
    if (!west)
      lay(far, oblong(ns.at - h - p, ns.at - h, ew.at - k, ew.at + k), PAVING, SKIN.pavement, alongNs); // prettier-ignore
    if (!east)
      lay(far, oblong(ns.at + h, ns.at + h + p, ew.at - k, ew.at + k), PAVING, SKIN.pavement, alongNs); // prettier-ignore
    if (!north)
      lay(far, oblong(ns.at - h - p, ns.at + h + p, ew.at - k - q, ew.at - k), PAVING, SKIN.pavement, alongEw); // prettier-ignore
    if (!south)
      lay(far, oblong(ns.at - h - p, ns.at + h + p, ew.at + k, ew.at + k + q), PAVING, SKIN.pavement, alongEw); // prettier-ignore
  }
  yield;

  // --- The painted lane, and the palms -------------------------------------------------------------
  if (mine((ALLEY.minU + ALLEY.maxU) / 2, ALLEY.v)) {
    const [x, z] = toWorld(ALLEY.minU, ALLEY.v);
    const [ex, ez] = toWorld(ALLEY.minU + 1, ALLEY.v);
    const how: Lay = { x, z, dx: ex - x, dz: ez - z, half: ALLEY.half };
    lay(far, oblong(ALLEY.minU, ALLEY.maxU, ALLEY.v - ALLEY.half, ALLEY.v + ALLEY.half), PAVING, SKIN.pavement + 1, how); // prettier-ignore
  }
  for (const { u, v, seed } of palms(-4, 1090)) {
    const [x, z] = toWorld(u, v);
    if (!mine(u, v) || !inOurs(x, z) || place.kind(x, z) !== 'median') continue;
    if (CROSSINGS.some(({ ew }) => Math.abs(ew.at - v) < ew.half + 8)) continue;
    palmTree(near, x, place.groundAt(x, z) + 0.2, z, seed);
  }
  yield;

  for (const parklet of parklets()) {
    const u = VALENCIA_U + parklet.side * 6.3;
    if (!mine(u, parklet.v) || !inOurs(...toWorld(u, parklet.v))) continue;
    lay(near, deckOf(parklet), 0xa9794c, SKIN.plain, layOf(VALENCIA), 0.03);
    drawParklet(near, parklet, (x, z) => place.groundAt(x, z) + place.lift(z));
  }
  yield;

  for (const yard of yardsOf()) {
    const { minU, maxU, minV, maxV, seed } = yard;
    const [u, v] = [(minU + maxU) / 2, (minV + maxV) / 2];
    if (!mine(u, v)) continue;
    const [x, z] = toWorld(u, v);
    if (!inOurs(x, z)) continue;
    garden(yard);
    if (seed > 0.76) {
      const [tx, tz] = toWorld(u + (seed - 0.88) * 18, v + (seed - 0.88) * 14);
      streetTree(near, tx, place.groundAt(tx, tz), tz, 0.8 + (seed - 0.76) * 2, (seed * 9.7) % 1);
    }
  }
  yield;

  /** One yard: whatever they like on it, a hard floor at one end, and a shed for some. */
  function garden({ minU, maxU, minV, maxV, seed }: Yard): void {
    const isLong = maxU - minU > maxV - minV;
    const n = Math.floor(seed * 9973);
    const [a, b, c, d] = [minU + 0.16, maxU - 0.16, minV + 0.16, maxV - 0.16];
    const put = (shape: Shape, plan: Plan, lift: number, hex: number): void => {
      for (const piece of place.cut(plan)) {
        shape.drape(grid, piece, () => lift, hex, SKIN.plain, layOf(VALENCIA));
      }
    };
    put(far, oblong(a, b, c, d), 0.06, pick(YARDS, n, EARTH));
    const share = 0.2 + ((seed * 31) % 1) * 0.3;
    const [mu, mv] = isLong ? [a + (b - a) * share, d] : [b, c + (d - c) * share];
    if (n % 3 !== 0) put(near, oblong(a, mu, c, mv), 0.1, pick(FLOORS, n, EARTH));
    if (n % 4 !== 0 || b - a < 5 || d - c < 5) return;
    const [x, z] = toWorld(b - 1.6, d - 1.6);
    near.box(x, place.groundAt(x, z) - 0.8, z, 2.6, 3.1, 2.4, n % 8 === 0 ? 0x7c7770 : 0x86684c, SKIN.plain, TURN_RAD); // prettier-ignore
  }

  // --- Houses ------------------------------------------------------------------------------------
  let count = 0;
  for (const house of place.houses) {
    const [a, , c] = house.corners;
    if (a === undefined || c === undefined) continue;
    if (tileAt((a[0] + c[0]) / 2, (a[1] + c[1]) / 2) !== tile) continue;
    walls(far, house);
    front(near, house);
    count += 1;
    if (count % 12 === 0) yield;
  }
  const farCount = far.vertices;
  far.append(near);
  return { shape: far, farCount };
}

interface Part {
  readonly street: Street;
  readonly from: number;
  readonly to: number;
  /** The junction this half has at its end, if it has one. */
  readonly crossing: Street | null;
  readonly starts: Street | null;
  readonly ends: Street | null;
}

/** Cut in the middle, because a corner of the mesh can only know one crossing. */
function halves({ street, from, to, first, last }: Stretch): readonly Part[] {
  if (first === null || last === null) {
    return [{ street, from, to, crossing: first ?? last, starts: first, ends: last }];
  }
  const middle = (from + to) / 2;
  return [
    { street, from, to: middle, crossing: first, starts: first, ends: null },
    { street, from: middle, to, crossing: last, starts: null, ends: last },
  ];
}

function cell(shape: Shape, grid: HeightGrid, i: number, j: number): void {
  const west = grid.x0 + i * grid.dx;
  const north = grid.z0 + j * grid.dz;
  const east = west + grid.dx;
  const south = north + grid.dz;
  const paint = (x: number, z: number): number => {
    const [u, v] = toPlan(x, z);
    if (inPark(u, v)) return LAWN;
    return hash2(Math.round(x / 40), Math.round(z / 40)) > 0.5 ? EARTH : BEDS;
  };
  const nw = paint(west, north);
  const ne = paint(east, north);
  const sw = paint(west, south);
  const se = paint(east, south);
  const a = grid.node(i, j);
  const d = grid.node(i + 1, j + 1);
  shape.corner(west, a, north, nw, SKIN.ground);
  shape.corner(east, d, south, se, SKIN.ground);
  shape.corner(east, grid.node(i + 1, j), north, ne, SKIN.ground);
  shape.corner(west, a, north, nw, SKIN.ground);
  shape.corner(west, grid.node(i, j + 1), south, sw, SKIN.ground);
  shape.corner(east, d, south, se, SKIN.ground);
}

/** Tells the wall shader to paint the whole of a side wall: `render/city-shader.ts`. */
const MURAL = 9;

function walls(shape: Shape, house: House): void {
  const { lot, corners, baseY, topY, floorY } = house;
  const { colour, seed, use } = lot;
  const [a, b, c, d] = corners;
  if (a === undefined || b === undefined || c === undefined || d === undefined) return;
  const face = use === 'shop' ? SKIN.shop : SKIN.home;
  const wall = (p: typeof a, q: typeof a, skin: number, trade: number, own: number): void => {
    shape.wall(p[0], p[1], q[0], q[1], baseY, topY, colour, skin, own, floorY, trade);
  };
  wall(a, b, face, lot.trade, seed);
  wall(b, c, SKIN.side, lot.murals[1] ? MURAL : 0, seed);
  wall(c, d, SKIN.home, 0, (seed * 7.3) % 1);
  wall(d, a, SKIN.side, lot.murals[0] ? MURAL : 0, (seed * 3.7) % 1);
  for (const [x, z] of [a, d, c, a, c, b]) {
    shape.corner(x, topY, z, 0x7c7770, SKIN.roof, 0, 0, 0, 0, seed);
  }
}

/** What stands out of a front: the bays of a house, the awning and the name of a shop, a cornice. */
function front(shape: Shape, house: House): void {
  const { lot, corners, topY, floorY } = house;
  const [a, b] = corners;
  if (a === undefined || b === undefined) return;
  const { wide, seed } = lot;
  const dx = (b[0] - a[0]) / wide;
  const dz = (b[1] - a[1]) / wide;
  /** `along` counts the way the wall shader does, from the far end; `out` is towards the street. */
  const at = (along: number, out: number): readonly [number, number] => [
    b[0] - dx * along + dz * out,
    b[1] - dz * along - dx * out,
  ];
  const facing = Math.atan2(dz, -dx);
  if (lot.landmark === 'home') {
    drawHome(shape, house, at, facing);
    return;
  }
  const [cx, cz] = at(wide / 2, 0.12);
  shape.box(cx, topY - 0.5, cz, wide, 0.55, 0.62, 0xf2ede2, SKIN.plain, facing, true);

  if (lot.use === 'shop') {
    // A real shop has an awning and a sign of its own: `valencia/shopfront.ts`.
    if (isTaken(lot)) return;
    const n = Math.floor(seed * 7919);
    const cloth = pick(CLOTH, n, 0xb8412f);
    const half = wide / 2 - 0.35;
    if (n % 10 < 7) {
      const [lx, lz] = at(wide / 2 - half, 0.05);
      const [rx, rz] = at(wide / 2 + half, 0.05);
      const [ex, ez] = at(wide / 2 - half, 1.35);
      const [fx, fz] = at(wide / 2 + half, 1.35);
      const top = floorY + 3.15;
      const low = floorY + 2.62;
      // Seen from the street, from above and from underneath, where it keeps the sun off.
      shape.quad([rx, top, rz], [fx, low, fz], [ex, low, ez], [lx, top, lz], cloth);
      shape.quad([lx, top, lz], [ex, low, ez], [fx, low, fz], [rx, top, rz], cloth);
      shape.quad(
        [fx, low - 0.26, fz],
        [ex, low - 0.26, ez],
        [ex, low, ez],
        [fx, low, fz],
        0xefe6d3,
      );
    }
    const name = nameOver(lot);
    if (name !== null) {
      const high = Math.min(0.42, (wide - 1.6) / lineWidth(name));
      const [bx, bz] = at(wide / 2, 0.08);
      const board = high * lineWidth(name) + 0.7;
      shape.box(bx, floorY + 3.3, bz, board, high + 0.3, 0.12, n % 2 === 0 ? 0x1d2430 : cloth, SKIN.plain, facing); // prettier-ignore
      const [tx, tz] = at(wide / 2, 0.16);
      writeOn(shape, name, tx, floorY + 3.45, tz, high, facing, 0xf6efdc);
    }
    return;
  }
  bays(shape, house, at);
}

/**
 * The bay windows the wall shader only draws. Exactly where it draws them, so that the glass it
 * puts there lands on the front of the real thing: `cityWall` in render/city-shader.ts.
 */
function bays(
  shape: Shape,
  { lot, topY, floorY }: House,
  at: (along: number, out: number) => readonly [number, number],
): void {
  const { seed, colour } = lot;
  const run = lot.wide;
  const top = topY - floorY;
  const parapet = Math.min(0.95, top * 0.2);
  const roof = top - parapet;
  const ground = Math.min(3.3, roof);
  if (Math.floor((roof - ground) / 2.7) < 1 || (seed * 71.93) % 1 >= 0.72) return;
  const count = Math.max(1, Math.floor(run / (2.7 + ((seed * 41.77) % 1) * 0.8) + 0.25));
  const bay = run / count;
  if (bay <= 2.2) return;
  const half = Math.min(bay / 2 - 0.12, 1.45);
  const inner = half * 0.62;
  const out = 0.75;
  for (let column = 0; column < count; column += 1) {
    if (count > 2.5 && (column + Math.floor(seed * 9)) % 2 >= 0.5) continue;
    const middle = (column + 0.5) * bay;
    const y0 = floorY + ground - 0.1;
    const y1 = floorY + roof;
    const face = (u0: number, o0: number, u1: number, o1: number): void => {
      const p = at(u0, o0);
      const q = at(u1, o1);
      const put = (from: typeof p, u: number, y: number): void => {
        shape.corner(from[0], y, from[1], colour, SKIN.home, u, y - floorY, run, top, seed);
      };
      put(p, u0, y0);
      put(p, u0, y1);
      put(q, u1, y1);
      put(p, u0, y0);
      put(q, u1, y1);
      put(q, u1, y0);
    };
    face(middle - half, 0, middle - inner, out);
    face(middle - inner, out, middle + inner, out);
    face(middle + inner, out, middle + half, 0);
    const lid = (y: number, up: boolean): void => {
      const [p, q, r, s] = [at(middle - half, 0), at(middle - inner, out), at(middle + inner, out), at(middle + half, 0)].map(([x, z]) => [x, y, z] as const); // prettier-ignore
      if (p === undefined || q === undefined || r === undefined || s === undefined) return;
      if (up) shape.quad(p, s, r, q, 0xd8d2c4);
      else shape.quad(p, q, r, s, 0x6d6a63);
    };
    lid(y0, false);
    lid(y1, true);
  }
}

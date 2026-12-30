/**
 * The Sutro Baths as they are: concrete outlines of the pools with still water in them, walls the
 * sea has been at since the fire of 1966, and a flat place between the hill and the surf.
 */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import { outlined } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { BATHS, HEADLAND, RUIN_POOLS, TUNNEL, isIn, type Box } from './coast-plan.js';
import { block, boulder, brokenWall, wallPiece } from './masonry.js';
import { blend, chance, mix, shade, smooth } from './part.js';

const { bottomY, waterY, deckY } = BATHS;
/** On to the foot of the rock in the north. */
const deck: Box = Object.freeze({ ...BATHS.deck, z0: HEADLAND.z1 - 0.4 });
/** The way down to the tunnel, whose floor is lower than the deck. */
const DIP: Box = Object.freeze({ x0: -8357, z0: HEADLAND.z1, x1: -8349.6, z1: -197 });
const dipY = (z: number): number =>
  mix(TUNNEL.floorY, deckY, Math.min(1, Math.max(0, (z - DIP.z0 - 1) / (DIP.z1 - DIP.z0 - 1))));
const CONCRETE = 0xa8a294;
const EARTH = 0x9a8763;
const SAND = 0xb7a278;
const DARK = 0x6a645a;
const RUST = 0x7a4a2e;
const REED = 0x71813f;
const STONE = 0x6b6156;

/** The wall along the sea, whose top one can walk on from one end to the other. */
const SEA_WALL = Object.freeze({ x: -8352.4, z0: -86, z1: -188, thick: 1.15, y: deckY + 1.05 });

/** Low walls whose top is walked on, and what they stand in. Along x or along z. */
interface Beam {
  readonly box: Box;
  readonly y: number;
}
const beam = (x0: number, z0: number, x1: number, z1: number, y: number): Beam =>
  Object.freeze({ box: Object.freeze({ x0, z0, x1, z1 }), y });
const BEAMS: readonly Beam[] = Object.freeze([
  beam(-8344, -127.6, -8319, -127, 4.3),
  beam(-8344, -110.6, -8333, -110, 4.2),
  beam(-8328.6, -110.6, -8319, -110, 4.2),
  beam(-8331.6, -127, -8331, -94, 4.26),
  beam(-8319, -137.4, -8309, -136.8, 4.32),
]);

/** Ways into the water and out of it: from the deck down along x, `way` is towards the pool. */
interface Steps {
  readonly box: Box;
  readonly way: 1 | -1;
}
const STEPS: readonly Steps[] = Object.freeze([
  { box: { x0: -8323, z0: -106, x1: -8319, z1: -102.6 }, way: -1 },
  { box: { x0: -8344, z0: -148, x1: -8340, z1: -144.6 }, way: 1 },
  { box: { x0: -8332, z0: -180, x1: -8328, z1: -177 }, way: -1 },
]);
const FLIGHT = 6;

/** Up to the wall by the sea: rubble with the sand blown over it. */
const RAMPS: readonly { readonly box: Box; readonly high: 'z0' | 'z1' }[] = Object.freeze([
  { box: { x0: -8353, z0: -86, x1: -8351, z1: -80 }, high: 'z0' },
  { box: { x0: -8353, z0: -194, x1: -8351, z1: -188 }, high: 'z1' },
]);

/** Where everybody walks, on the way to the tunnel and round the pools, nothing grows. */
const TRODDEN: readonly (readonly [x: number, z: number])[] = Object.freeze([
  [-8287, -188], [-8297, -204], [-8330, -204.5], [-8350, -194], [-8349, -90], [-8322, -84], [-8299, -86], [-8296, -160], [-8300, -203],
] as const); // prettier-ignore
const offTheWay = (x: number, z: number): number =>
  TRODDEN.reduce((least, [bx, bz], n) => {
    const from = TRODDEN[n - 1];
    if (from === undefined) return least;
    const [ux, uz] = [bx - from[0], bz - from[1]];
    const t = Math.min(1, Math.max(0, ((x - from[0]) * ux + (z - from[1]) * uz) / (ux * ux + uz * uz))); // prettier-ignore
    return Math.min(least, Math.hypot(x - from[0] - ux * t, z - from[1] - uz * t));
  }, Infinity);
/** How much grows on the flat ground: all of it at the hill, and hardly any towards the sea. */
function grownAt(x: number, z: number): number {
  const hill = Math.max(smooth(-8312, -8288, x), smooth(-86, -72, z) * smooth(-8350, -8330, x));
  const some = 0.34 * hill + 0.2 * smooth(-8344, -8320, x);
  const free = smooth(0.8, 4.5, offTheWay(x, z));
  // Where the hill's own grass comes through it is that and nothing else.
  const edge = Math.max(smooth(-8290, -8285, x) * smooth(3, 9, Math.hypot(x + 8287, z + 188)), smooth(-75, -70.5, z) * smooth(-8344, -8334, x)); // prettier-ignore
  return Math.max(edge, (some + 0.3 * hill) * (0.25 + 0.75 * free));
}
/** Concrete is green and black up to where the water of the pools has stood. */
const wetAt = (y: number): number => 1 - smooth(waterY - 0.25, waterY + 0.75, y);
const concrete = (_x: number, y: number): number => coastCode(COAST_SURFACE.concrete, wetAt(y));
const ground = (x: number, _y: number, z: number): number =>
  coastCode(COAST_SURFACE.ground, grownAt(x, z));

const isPool = (x: number, z: number): boolean => RUIN_POOLS.some((pool) => isIn(pool, x, z));

/**
 * Rock between the wall and the surf. The city's survey has a wharf there, of all things, and how
 * far out that goes is what this has to cover.
 */
const SHELF: readonly (readonly [z: number, x: number])[] = Object.freeze([
  [-208.4, -8390], [-189.5, -8388], [-187.5, -8367], [-170, -8364.5], [-121, -8363.5], [-97, -8361.5],
  [-91, -8365], [-79, -8376], [-66, -8378], [-62, -8378],
] as const); // prettier-ignore
function shelfEnd(z: number): number {
  const n = SHELF.findIndex(([at]) => at >= z);
  const [a, b] = [SHELF[Math.max(0, n - 1)]!, SHELF[Math.max(0, n)]!];
  return a === b ? a[1] : mix(a[1], b[1], (z - a[0]) / (b[0] - a[0]));
}
const shelfStart = (z: number): number => (z < DIP.z1 ? DIP.x0 : deck.x0 + 0.1);
/** `far` is `0` at the wall and `1` where it breaks off. By the way down it reaches up to the deck. */
function shelfY(far: number, z: number): number {
  const top = mix(3.7, deckY - 0.04, smooth(-187, -194, z));
  const worn = 0.16 * Math.sin(z * 0.42 + far * 5) + 0.14 * Math.sin(z * 0.9 - far * 8);
  return mix(top, 3.05, smooth(0, 0.7, far)) + worn * smooth(0, 0.3, far);
}
function shelfAt(x: number, z: number): number | null {
  if (z < SHELF[0]![0] || z > SHELF.at(-1)![0]) return null;
  const far = (x - shelfStart(z)) / (shelfEnd(z) - shelfStart(z));
  return far >= 0 && far <= 1 ? shelfY(far, z) : null;
}
function shelf(steel: Steel): void {
  const zs = [DIP.z1 - 0.05, DIP.z1 + 0.05];
  for (let z = SHELF[0]![0]; z < DIP.z1 - 2; z += 3.6) zs.push(z);
  for (let z = DIP.z1 + 1.6; z < SHELF.at(-1)![0]; z += 3.8) zs.push(z);
  zs.sort((a, b) => a - b);
  const across = [0, 0.22, 0.46, 0.72, 1];
  const rows = zs.map((z, j) => {
    const [from, to] = [shelfStart(z), shelfEnd(z)];
    const row = across.map((far, i): Point => {
      const by = i === 0 ? 0 : (chance(j * 7 + i * 3) - 0.5) * 1.5;
      return [mix(from, to, far) + by, shelfY(far, z), i === 0 ? z : z + (chance(j * 5 + i) - 0.5) * 1.6]; // prettier-ignore
    });
    const [x, , at] = row.at(-1)!;
    return [...row, [x - 1.4 - chance(j) * 1.6, 1.2, at] as const, [x - 2.6, -1.4, at] as const];
  });
  const ink = ([x, y]: Point): number => shade(STONE, (0.55 + 0.14 * y) * (0.9 + 0.2 * chance(x)));
  rows.slice(1).forEach((south, j) => {
    const north = rows[j]!;
    for (let i = 1; i < south.length; i += 1) {
      const [a, b, c, d] = [south[i]!, south[i - 1]!, north[i - 1]!, north[i]!];
      steel.tri(a, b, c, [ink(a), ink(b), ink(c)]);
      steel.tri(a, c, d, [ink(a), ink(c), ink(d)]);
    }
  });
}

/** What one stands on in the ruin, or `null` where it is the hill or the sea. */
export function ruinFloor(x: number, z: number): number | null {
  if (isIn(DIP, x, z)) return dipY(z);
  if (!isIn(deck, x, z)) return shelfAt(x, z) ?? (isIn(deck, x, z, 0.6) ? deckY : null);
  if (Math.abs(x - SEA_WALL.x) < SEA_WALL.thick / 2 && z < SEA_WALL.z0 && z > SEA_WALL.z1) {
    return SEA_WALL.y;
  }
  for (const { box, high } of RAMPS) {
    if (!isIn(box, x, z)) continue;
    const t = (z - box.z0) / (box.z1 - box.z0);
    return mix(deckY, SEA_WALL.y, high === 'z0' ? 1 - t : t);
  }
  for (const { box, y } of BEAMS) if (isIn(box, x, z)) return y;
  for (const { box, way } of STEPS) {
    if (!isIn(box, x, z)) continue;
    const t = way > 0 ? (x - box.x0) / (box.x1 - box.x0) : (box.x1 - x) / (box.x1 - box.x0);
    return mix(deckY, bottomY + 0.1, Math.min(1, t));
  }
  if (isPool(x, z)) return bottomY + 0.1;
  return deckY;
}

/** The deck, cut where the pools are, and the hill's own ground coming through at its edge. */
function floor(steel: Steel): void {
  const cuts = (from: number, to: number, edges: readonly number[]): number[] => {
    const all = [from, ...edges.filter((at) => at > from && at < to), to].sort((a, b) => a - b);
    return all.flatMap((at, n) => {
      const next = all[n + 1];
      if (next === undefined) return [at];
      const parts = Math.max(1, Math.round((next - at) / 4.6));
      return Array.from({ length: parts }, (_, k) => at + ((next - at) * k) / parts);
    });
  };
  const edgesX = [...new Set([DIP.x1, ...RUIN_POOLS.flatMap(({ x0, x1 }) => [x0, x1])])];
  const edgesZ = [...new Set([DIP.z1, ...RUIN_POOLS.flatMap(({ z0, z1 }) => [z0, z1])])];
  const xs = cuts(deck.x0, deck.x1, edgesX);
  const zs = cuts(deck.z0, deck.z1, edgesZ);
  // The corners are pushed about where nothing is cut, or it would be a chequered floor.
  const corner = (i: number, j: number): Point => {
    const [x, z] = [xs[i]!, zs[j]!];
    const isHeldX = i === 0 || i === xs.length - 1 || edgesX.includes(x);
    const isHeldZ = j === 0 || j === zs.length - 1 || edgesZ.includes(z);
    const by = (seat: number): number => (chance(seat) - 0.5) * 2.4;
    return [isHeldX ? x : x + by(i * 7 + j * 3), deckY, isHeldZ ? z : z + by(i * 5 + j * 11 + 2)];
  };
  // Paler towards the sea. The rest of what it looks like comes from the shader.
  const tone = ([x, , z]: Point): number =>
    blend(SAND, EARTH, 0.3 + 0.6 * smooth(-8350, -8310, x) + 0.1 * Math.sin(z * 0.13));
  for (let i = 0; i + 1 < xs.length; i += 1) {
    for (let j = 0; j + 1 < zs.length; j += 1) {
      const middle = [(xs[i]! + xs[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2] as const;
      if (isPool(...middle) || isIn(DIP, ...middle)) continue;
      const [a, b, c, d] = [corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j), corner(i, j)];
      steel.quad(a, b, c, d, [tone(a), tone(b), tone(c), tone(d)]);
    }
  }
}

/** Towards the sea and to its ends the deck is a wall of its own, black from the surf. */
function skirt(steel: Steel): void {
  const [low, west] = [-1.2, deck.x0];
  for (let z = DIP.z1; z < deck.z1; z += 6) {
    const to = Math.min(deck.z1, z + 6);
    steel.quad([west, low, z], [west, low, to], [west, deckY, to], [west, deckY, z], DARK);
  }
  steel.quad([deck.x0, low, deck.z1], [deck.x1, low, deck.z1], [deck.x1, deckY, deck.z1], [deck.x0, deckY, deck.z1], DARK); // prettier-ignore
}

/** Down to the tunnel between two low walls. */
function dip(steel: Steel): Blocker[] {
  const { x0, x1, z0, z1 } = DIP;
  const parts = 5;
  const ink = (n: number): number => blend(EARTH, DARK, 0.5 - n * 0.1);
  steel.of(ground, () => {
    for (let n = 0; n < parts; n += 1) {
      const [a, b] = [mix(z0, z1, n / parts), mix(z0, z1, (n + 1) / parts)];
      steel.quad([x0, dipY(b), b], [x1, dipY(b), b], [x1, dipY(a), a], [x0, dipY(a), a], [ink(n + 1), ink(n + 1), ink(n), ink(n)]); // prettier-ignore
    }
  });
  const wall = { thick: 0.6, foot: 0, gaps: 0, hex: CONCRETE, pieceM: 2 };
  return [
    ...brokenWall(steel, { ...wall, from: [x0, z0], to: [x0, z1], high: deckY + 0.9, worn: 0.16, seed: 5 }), // prettier-ignore
    ...brokenWall(steel, { ...wall, from: [x1, z0], to: [x1, z1 - 1], high: deckY + 0.5, worn: 0.08, seed: 9 }), // prettier-ignore
  ];
}

/** The sides of a pool, dark up to where the water has stood. */
function sides(steel: Steel, { x0, z0, x1, z1 }: Box): Blocker[] {
  const ring = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]] as const; // prettier-ignore
  const line = waterY + 0.16;
  const solids: Blocker[] = [];
  ring.forEach(([ax, az], n) => {
    const [bx, bz] = ring[(n + 1) % 4]!;
    const mid = [(ax + bx) / 2, (az + bz) / 2] as const;
    // Two pools side by side are one water.
    const [ox, oz] = [Math.sign(mid[0] - (x0 + x1) / 2), Math.sign(mid[1] - (z0 + z1) / 2)];
    const isAlongX = n === 1 || n === 3;
    const out = isAlongX ? ([0, oz] as const) : ([ox, 0] as const);
    const parts = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 4));
    for (let k = 0; k < parts; k += 1) {
      const p = [mix(ax, bx, k / parts), mix(az, bz, k / parts)] as const;
      const q = [mix(ax, bx, (k + 1) / parts), mix(az, bz, (k + 1) / parts)] as const;
      const at = [(p[0] + q[0]) / 2 + out[0], (p[1] + q[1]) / 2 + out[1]] as const;
      if (isPool(at[0], at[1])) continue;
      const face = (y0: number, y1: number, hex: number): void =>
        steel.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], hex);
      face(bottomY - 0.2, line, shade(CONCRETE, 0.72));
      face(line, deckY, shade(CONCRETE, 0.8));
      if (STEPS.some(({ box }) => isIn(box, at[0] - out[0] * 1.4, at[1] - out[1] * 1.4))) continue;
      solids.push({
        minX: Math.min(p[0], q[0], at[0]), maxX: Math.max(p[0], q[0], at[0]),
        minZ: Math.min(p[1], q[1], at[1]), maxZ: Math.max(p[1], q[1], at[1]),
        maxY: deckY - 0.05,
      }); // prettier-ignore
    }
  });
  return solids;
}

function beams(steel: Steel): Blocker[] {
  return BEAMS.flatMap(({ box: { x0, z0, x1, z1 }, y }, n) => {
    const isAlongX = x1 - x0 > z1 - z0;
    const parts = Math.round(Math.max(x1 - x0, z1 - z0) / 2.4);
    for (let k = 0; k < parts; k += 1) {
      const [a, b] = [k / parts, (k + 1) / parts];
      const worn = chance(n * 9 + k) * 0.09;
      const ink = shade(CONCRETE, 0.84 + chance(n + k * 3) * 0.1);
      if (isAlongX) {
        block(steel, [mix(x0, x1, a), bottomY, z0 + worn], [mix(x0, x1, b), y, z1 - worn], ink, shade(ink, 1.14)); // prettier-ignore
      } else {
        block(steel, [x0 + worn, bottomY, mix(z0, z1, a)], [x1 - worn, y, mix(z0, z1, b)], ink, shade(ink, 1.14)); // prettier-ignore
      }
    }
    return [{ minX: x0, maxX: x1, minZ: z0, maxZ: z1, maxY: y - 0.05 }];
  });
}

function steps(steel: Steel): void {
  for (const { box, way } of STEPS) {
    for (let k = 0; k < FLIGHT; k += 1) {
      const wide = (box.x1 - box.x0) / FLIGHT;
      const x0 = way > 0 ? box.x0 + k * wide : box.x1 - (k + 1) * wide;
      const y = mix(deckY, bottomY + 0.1, (k + 0.5) / FLIGHT);
      block(steel, [x0, bottomY - 0.2, box.z0], [x0 + wide, y, box.z1], shade(CONCRETE, 0.86 + chance(k + box.z0) * 0.1)); // prettier-ignore
    }
  }
}

/** Rooms without a roof at the north end, with holes where the windows were. */
function rooms(steel: Steel): Blocker[] {
  const solids: Blocker[] = [];
  const add = (
    from: readonly [number, number],
    to: readonly [number, number],
    high: number,
    worn: number,
    gaps: number,
    seed: number,
  ): void => {
    solids.push(...brokenWall(steel, { from, to, thick: 0.45, foot: deckY - 0.2, high, worn, gaps, hex: CONCRETE, seed, pieceM: 1.7 })); // prettier-ignore
  };
  add([-8324, -200], [-8302, -200], 3.4, 0.3, 0.14, 3);
  add([-8324, -188], [-8302, -188], 3.1, 0.45, 0.3, 8);
  add([-8324, -200], [-8324, -188], 3.3, 0.35, 0.22, 13);
  add([-8313, -200], [-8313, -188], 3, 0.5, 0.25, 21);
  add([-8302, -200], [-8302, -172], 3.6, 0.35, 0.1, 34);
  add([-8318, -172], [-8302, -172], 2.6, 0.7, 0.25, 55);
  add([-8318, -188], [-8318, -172], 2.3, 0.7, 0.34, 61);
  // The wall that held the hill, and what is left of the ones between the pools and the machines.
  add([-8289, -168], [-8289, -92], 2.8, 0.75, 0.16, 71);
  add([-8316, -116], [-8294, -116], 1.5, 0.8, 0.3, 83);
  add([-8316, -92], [-8296, -92], 1.8, 0.8, 0.25, 97);
  add([-8346, -165], [-8322, -165], 0.9, 0.8, 0.3, 101);
  return solids;
}

function seaWall(steel: Steel): Blocker[] {
  const { x, z0, z1, thick, y } = SEA_WALL;
  const solids: Blocker[] = [];
  for (let z = z0; z > z1; z -= 4) {
    const ink = shade(CONCRETE, 0.9 + chance(z) * 0.1);
    const to = Math.max(z1, z - 4);
    solids.push(wallPiece(steel, [x, z], [x, to], thick, deckY - 0.3, [y, y], ink, ['a', 'b']));
    // Rust runs out of it where the iron has begun to show.
    if (chance(z + 2) > 0.6) {
      const bar: Point = [x - 0.2 + chance(z) * 0.4, y - 0.05, z - 2];
      steel.of(COAST_SURFACE.plain, () => {
        steel.bar(bar, [bar[0] - 0.2, y + 0.5 + chance(z + 1) * 0.4, bar[2] + 0.3], 0.05, RUST);
      });
    }
  }
  for (const { box, high } of RAMPS) {
    const [a, b] = high === 'z0' ? [y, deckY] : [deckY, y];
    const { x0, x1, z0: from, z1: to } = box;
    steel.quad([x0, b, to], [x1, b, to], [x1, a, from], [x0, a, from], CONCRETE);
    const flank: Point[] = [[x1, deckY - 0.2, to], [x1, deckY - 0.2, from], [x1, a, from], [x1, b, to]]; // prettier-ignore
    steel.quad(flank[0]!, flank[1]!, flank[2]!, flank[3]!, shade(CONCRETE, 0.8));
  }
  return solids;
}

/** Stairs that led to a gallery, and now to nothing. */
const LOST_STAIRS = Object.freeze({
  x0: -8312,
  x1: -8309,
  z0: -84,
  steps: 9,
  rise: 0.3,
  run: 0.62,
});
export function lostStairs(x: number, z: number): number | null {
  const { x0, x1, z0, steps: count, rise, run } = LOST_STAIRS;
  if (x < x0 || x > x1) return null;
  const n = Math.floor((z0 - z) / run);
  return n >= 0 && n < count ? deckY + rise * (n + 1) : null;
}
function flight(steel: Steel): Blocker[] {
  const { x0, x1, z0, steps: count, rise, run } = LOST_STAIRS;
  return Array.from({ length: count }, (_, n) => {
    const [from, to] = [z0 - (n + 1) * run, z0 - n * run];
    const top = deckY + rise * (n + 1);
    const ink = shade(CONCRETE, 0.88 + chance(n + 40) * 0.1);
    block(steel, [x0, deckY - 0.1, from], [x1, top, to], ink, shade(ink, 1.1));
    // Nobody gets up on it from the side, only one step at a time.
    return { minX: x0, maxX: x1, minZ: from, maxZ: to, maxY: top - rise - 0.02 };
  });
}

/** Tall green at the edge of the pool on the side of the hill. */
function reeds(steel: Steel): void {
  const pool = RUIN_POOLS[1]!;
  for (let n = 0; n < 260; n += 1) {
    const isEast = n % 3 !== 0;
    const x = isEast ? pool.x1 - chance(n) ** 2 * 3.4 : mix(pool.x0 + 3, pool.x1, chance(n));
    const z = isEast
      ? mix(pool.z0, pool.z1, chance(n + 300))
      : pool.z0 + chance(n + 300) ** 2 * 2.6;
    const high = 0.7 + chance(n + 600) * 1.1;
    const [lean, wide] = [(chance(n + 900) - 0.5) * 0.6, 0.09 + chance(n + 50) * 0.07];
    const turn = chance(n + 77) * Math.PI;
    const [cx, cz] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
    const ink = shade(blend(REED, 0xa99a55, chance(n + 5) * 0.6), 0.85 + chance(n + 8) * 0.3);
    const tip: Point = [x + lean, waterY + high, z + lean * 0.5];
    steel.tri([x - cx, waterY - 0.1, z - cz], [x + cx, waterY - 0.1, z + cz], tip, ink);
    steel.tri([x + cx, waterY - 0.1, z + cz], [x - cx, waterY - 0.1, z - cz], tip, shade(ink, 0.8));
  }
}

/** Rocks the wall was laid behind, and what has come off it. */
function rubble(steel: Steel): void {
  steel.of(coastCode(COAST_SURFACE.rock), () => {
    shelf(steel);
    for (let n = 0; n < 64; n += 1) {
      const z = mix(-70, -206, (n + chance(n) * 0.8) / 64);
      const r = 1.1 + chance(n + 9) * 1.7;
      boulder(steel, [-8354.6 - chance(n + 4) * 7, -0.9, z], r, r * (1.1 + chance(n + 2) * 0.7), STONE, n * 11, 0.8); // prettier-ignore
    }
  });
  // Where no wall parts the rock from the sand, stones have rolled over the edge.
  for (let n = 0; n < 11; n += 1) {
    const z = mix(DIP.z1 + 0.8, SEA_WALL.z1 - 0.6, (n + chance(n + 310) * 0.7) / 11);
    const r = 0.3 + chance(n + 320) ** 2 * 0.7;
    boulder(steel, [deck.x0 - 0.5 + chance(n + 330) * 1.1, deckY - 0.12, z], r, r * 0.6, shade(STONE, 1.1), n * 5, 0.4); // prettier-ignore
  }
  for (let n = 0; n < 46; n += 1) {
    const x = mix(deck.x0 + 3, deck.x1 - 2, chance(n + 200));
    const z = mix(deck.z0 + 3, deck.z1 - 3, chance(n + 260));
    if (isPool(x, z)) continue;
    const r = 0.22 + chance(n + 210) * 0.4;
    boulder(steel, [x, deckY - 0.08, z], r, r * 0.9, blend(CONCRETE, STONE, chance(n + 1)), n * 7);
  }
}

/** The feet of the columns that stood round the big pool. */
function stumps(steel: Steel): Blocker[] {
  const solids: Blocker[] = [];
  for (let n = 0; n < 7; n += 1) {
    const [x, z] = [-8347.6, -160 + n * 10.6];
    const high = 0.25 + chance(n + 31) * 0.75;
    block(steel, [x - 0.4, deckY - 0.1, z - 0.4], [x + 0.4, deckY + high, z + 0.4], shade(CONCRETE, 0.85 + chance(n) * 0.2)); // prettier-ignore
    solids.push(outlined([[x - 0.4, z + 0.4], [x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4]], deckY + high)); // prettier-ignore
  }
  return solids;
}

export function buildRuin(steel: Steel): Blocker[] {
  steel.of(ground, () => {
    floor(steel);
  });
  reeds(steel);
  return steel.of(concrete, () => {
    skirt(steel);
    const solids = RUIN_POOLS.flatMap((pool) => sides(steel, pool));
    steps(steel);
    rubble(steel);
    return [...solids, ...dip(steel), ...beams(steel), ...rooms(steel), ...seaWall(steel), ...flight(steel), ...stumps(steel)]; // prettier-ignore
  });
}

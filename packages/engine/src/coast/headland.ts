/**
 * The rock north of the baths, and the tunnel through it.
 *
 * The ground of the city is a sheet, and nobody can cut a hole into that. So the bake takes the
 * point down to the floor of the tunnel, and the rock is put back here as the survey has it, a
 * sheet of its own with a way through under it. Whoever is in the tunnel is in a room.
 */

import { type Steel, type Point } from '../bridge/steel.js';
import type { Room } from '../runtime/world-layer.js';
import { armThrough, outlined } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { BATHS, HEADLAND, TUNNEL } from './coast-plan.js';
import { blend, chance, mix, shade, smooth } from './part.js';

const CELL_M = 4;
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Every four metres from north to south, in half metres. Nought is the sea. */
const HEIGHTS: readonly string[] = Object.freeze([
  '0000000000048adgikkjihgfiotzEKN',
  '000000000000begjlnmmlkklotzEJMQ',
  '0000030000000hjmoqponopqtyEILPS',
  '000444079b00hkmortssttuvyEHKORV',
  '0005678bcegiknprtvwxyzAADGKNRUX',
  '0005689bdfilnqsuwyzABBCEGKNRUXZ',
  '005668abeiloqtvxzBCCDEGIKORVXYZ',
  '006668adhlortwyACDEFGIKLORVWYZZ',
  '000679dgkosuwyACEGHJKMOPSUWYZZZ',
  '00668bfjmquwyACEGIJLMOPRTVWYZZZ',
  '00667bfimqsuwyACEGIJLNOQRTVWYZZ',
  '00067bfimoqsuwyABDFHIKLNOQSTVVW',
  '00067behjlnprtvxzBCEFHIKLNPQRRS',
  '00057acegikmoqsuwyzBDEGHJKLMMNO',
  '000068acegikmopstvxyABDEFGHIIJK',
  '000008acegghjlnpqrsuvxyABBCDEFG',
  '000000acdddegikllmoprstvwxxyzBC',
  '000000aaaaabdffghijlmnpqrstuwxy',
]);
const COLS = Math.round((HEADLAND.x1 - HEADLAND.x0) / CELL_M) + 1;
const ROWS = HEIGHTS.length;
const UNDER_SEA_Y = -1.4;

/** The corner of the sheet. The last ones in the east dive under the hill they go on in. */
function cornerY(col: number, row: number): number {
  const half = DIGITS.indexOf(HEIGHTS[row]?.[col] ?? '0');
  if (half <= 0) return UNDER_SEA_Y;
  const seat = col * 31 + row * 7;
  const rough = (chance(seat) - 0.5) * 1.5;
  return half / 2 + (half > 5 ? rough : 0) - (col === COLS - 1 ? 0.9 : 0);
}

const isCell = (col: number, row: number): boolean =>
  col >= 0 && row >= 0 && col < COLS - 1 && row < ROWS - 1;

/** The top of the rock, exactly as it is drawn, or `null` beside it. */
export function rockY(x: number, z: number): number | null {
  const [u, v] = [(x - HEADLAND.x0) / CELL_M, (z - HEADLAND.z0) / CELL_M];
  const [col, row] = [Math.floor(u), Math.floor(v)];
  if (!isCell(col, row)) return null;
  const [fu, fv] = [u - col, v - row];
  const a = cornerY(col, row);
  const b = cornerY(col + 1, row);
  const c = cornerY(col + 1, row + 1);
  const d = cornerY(col, row + 1);
  const y = fu > fv ? a + (b - a) * fu + (c - b) * fv : a + (c - d) * fu + (d - a) * fv;
  return y > 0.2 ? y : null;
}

/** The middle of the tunnel, which was dug by hand and is not quite straight. */
export const tunnelX = (z: number): number => {
  const t = (z - TUNNEL.z0) / (TUNNEL.z1 - TUNNEL.z0);
  return TUNNEL.x + (t > 0 && t < 1 ? Math.sin(t * Math.PI * 2) * 0.9 : 0);
};
export const isInTunnel = (x: number, z: number): boolean =>
  z < TUNNEL.z0 && z > TUNNEL.z1 - 3.6 && Math.abs(x - tunnelX(z)) < TUNNEL.half + 0.4;

const OCHRE = 0x9a7b56;
const DARK = 0x54493e;
const SCRUB = 0x6d7347;
const WET = 0x3c3731;

function rockInk(y: number, steep: number, seat: number): number {
  const stone = blend(OCHRE, DARK, chance(seat) * 0.55);
  const grown = blend(stone, SCRUB, smooth(0.55, 0.85, steep) * smooth(5, 11, y) * 0.9);
  return blend(WET, shade(grown, 0.9 + chance(seat + 3) * 0.2), smooth(1, 4.6, y));
}

/** The hole of one cell in the face of the rock, with the arch of the tunnel cut out of it. */
function mouth(
  steel: Steel,
  z: number,
  faces: 1 | -1,
  foot: number,
  tops: readonly [number, number],
): void {
  const [x0, x1] = [TUNNEL.x - CELL_M / 2, TUNNEL.x + CELL_M / 2];
  const arch = profile(z);
  // Down both sides, then over the top from corner to corner.
  const rim = arch.map(([off, up], n): Point => {
    const isWest = n < 3;
    if (n === 3) return [TUNNEL.x, (tops[0] + tops[1]) / 2, z];
    const x = isWest ? x0 : x1;
    if (n === 0 || n === arch.length - 1) return [x, foot, z];
    return [x, Math.abs(off) > TUNNEL.half ? TUNNEL.floorY + up : tops[isWest ? 0 : 1], z];
  });
  const hole = arch.map(([off, up]): Point => [TUNNEL.x + off, TUNNEL.floorY + up, z]);
  for (let n = 1; n < arch.length; n += 1) {
    const ring = [rim[n - 1]!, hole[n - 1]!, hole[n]!, rim[n]!] as const;
    const ink = rockInk(ring[3][1], 0.2, n * 17 + z);
    if (faces > 0) steel.quad(ring[0], ring[1], ring[2], ring[3], ink);
    else steel.quad(ring[3], ring[2], ring[1], ring[0], ink);
  }
}

/** The arch at a place: across and up from the floor, from the west side over to the east one. */
function profile(z: number): readonly (readonly [number, number])[] {
  const rough = (n: number): number => (chance(z * 1.3 + n * 9) - 0.5) * 0.34;
  const { half, high } = TUNNEL;
  return [
    [-half, -0.1], [-half - 0.15 + rough(1), 1.15], [-half * 0.72 + rough(2), high * 0.84 + rough(3)],
    [rough(4), high + rough(5)], [half * 0.72 + rough(6), high * 0.84 + rough(7)],
    [half + 0.15 + rough(8), 1.15], [half, -0.1],
  ]; // prettier-ignore
}

/** Rows and columns whose place is on the face of the rock are pushed about, or it would be a wall. */
function face(steel: Steel, row: number, faces: 1 | -1, foot: number): void {
  const z = HEADLAND.z0 + row * CELL_M;
  for (let col = 0; col + 1 < COLS; col += 1) {
    const [x0, x1] = [HEADLAND.x0 + col * CELL_M, HEADLAND.x0 + (col + 1) * CELL_M];
    const tops = [cornerY(col, row), cornerY(col + 1, row)] as const;
    if (Math.max(...tops) <= foot) continue;
    if (x0 < TUNNEL.x && x1 > TUNNEL.x) {
      mouth(steel, z, faces, foot, tops);
      continue;
    }
    const steps = Math.max(1, Math.round((Math.max(...tops) - foot) / 2.6));
    const at = (c: number, step: number): Point => {
      const top = c === col ? tops[0] : tops[1];
      const isFree = step < steps && Math.abs(HEADLAND.x0 + c * CELL_M - TUNNEL.x) > 2.1;
      const out = isFree ? chance(c * 13 + step * 5 + row) * (step === 0 ? 0.9 : 1.7) : 0;
      return [c === col ? x0 : x1, mix(foot, Math.max(foot, top), step / steps), z + out * faces];
    };
    for (let step = 0; step < steps; step += 1) {
      const quad = [
        at(col, step),
        at(col + 1, step),
        at(col + 1, step + 1),
        at(col, step + 1),
      ] as const;
      const ink = rockInk(quad[2][1], 0.1, col * 5 + step * 11 + row);
      if (faces > 0) steel.quad(quad[0], quad[1], quad[2], quad[3], ink);
      else steel.quad(quad[1], quad[0], quad[3], quad[2], ink);
    }
  }
}

/** How much daylight gets to a place in the tunnel. */
const daylight = (z: number): number =>
  Math.min(
    1,
    0.24 +
      0.85 * Math.exp(-(TUNNEL.z0 - z) / 5.5) +
      0.85 * Math.exp(-(z - TUNNEL.z1 + 3) / 6) +
      0.5 * Math.exp(-(((z - TUNNEL.cleftZ) / 3.2) ** 2)),
  );

function bore(steel: Steel): void {
  const stops: number[] = [];
  for (let z: number = HEADLAND.z1; z > HEADLAND.z0 + 1; z -= 3) stops.push(z);
  stops.push(HEADLAND.z0);
  const place = (z: number, [off, up]: readonly [number, number]): Point => [
    tunnelX(z) + off, TUNNEL.floorY + up, z,
  ]; // prettier-ignore
  stops.slice(1).forEach((z, n) => {
    const from = stops[n]!;
    const light = daylight((from + z) / 2);
    const [here, there] = [profile(from), profile(z)];
    const isCleft = Math.abs((from + z) / 2 - TUNNEL.cleftZ) < 1.5;
    for (let k = 1; k < here.length; k += 1) {
      if (isCleft && (k === 1 || k === 2)) continue;
      steel.quad(
        place(from, here[k - 1]!), place(z, there[k - 1]!), place(z, there[k]!), place(from, here[k]!),
        shade(blend(OCHRE, DARK, 0.5 + 0.5 * chance(n * 7 + k)), light * (0.8 + 0.3 * chance(n + k * 3))),
      ); // prettier-ignore
    }
    const wet = shade(blend(0x5d5347, 0x6f7f86, chance(n * 3) * 0.7), light);
    const last = here.length - 1;
    steel.quad(place(from, [here[0]![0], 0]), place(from, [here[last]![0], 0]), place(z, [there[last]![0], 0]), place(z, [there[0]![0], 0]), wet); // prettier-ignore
  });
  cleft(steel);
}

/** A crack in the west side that goes down to the water, with the day at the end of it. */
export const CLEFT = Object.freeze({ far: 6.5, half: 1.65 });
function cleft(steel: Steel): void {
  const { floorY } = TUNNEL;
  // Where the lining has its gap, a hand wider than that.
  const z = TUNNEL.cleftZ + 0.5;
  const x = tunnelX(z) - TUNNEL.half;
  const [far, half] = [x - CLEFT.far, CLEFT.half];
  const [low, roof] = [-0.6, floorY + 2.4];
  const [near, dim, day] = [0x4a4037, 0x71655a, 0xbfd3dc];
  // Its two sides, the way down, and the roof that comes lower towards the sea.
  steel.quad([far, low, z - half * 0.5], [x + 0.1, low, z - half], [x + 0.1, roof, z - half], [far, floorY + 1, z - half * 0.5], dim); // prettier-ignore
  steel.quad([x + 0.1, low, z + half], [far, low, z + half * 0.5], [far, floorY + 1, z + half * 0.5], [x + 0.1, roof, z + half], near); // prettier-ignore
  steel.quad([far, floorY + 1, z + half * 0.5], [far, floorY + 1, z - half * 0.5], [x + 0.1, roof, z - half], [x + 0.1, roof, z + half], near); // prettier-ignore
  steel.quad([x + 0.1, low, z + half], [x + 0.1, low, z - half], [x + 0.1, floorY, z - half], [x + 0.1, floorY, z + half], near); // prettier-ignore
  steel.quad([far, low, z + half * 0.5], [far, low, z - half * 0.5], [far, floorY + 1, z - half * 0.5], [far, floorY + 1, z + half * 0.5], day); // prettier-ignore
}

export function buildHeadland(steel: Steel): Blocker[] {
  for (let row = 0; row + 1 < ROWS; row += 1) {
    for (let col = 0; col + 1 < COLS; col += 1) {
      const at = (c: number, r: number): Point => [
        HEADLAND.x0 + c * CELL_M,
        cornerY(c, r),
        HEADLAND.z0 + r * CELL_M,
      ];
      const [a, b, c, d] = [at(col, row), at(col + 1, row), at(col + 1, row + 1), at(col, row + 1)];
      if (Math.max(a[1], b[1], c[1], d[1]) < 0) continue;
      const half = (p: Point, q: Point, r: Point, seat: number): void => {
        const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const steep = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
        steel.tri(p, q, r, rockInk((p[1] + q[1] + r[1]) / 3, steep, seat));
      };
      const seat = col * 19 + row * 43;
      half(a, c, b, seat);
      half(a, d, c, seat + 7);
    }
  }
  face(steel, ROWS - 1, 1, BATHS.bottomY - 0.2);
  face(steel, 0, -1, UNDER_SEA_Y);
  bore(steel);
  return rockSolids();
}

/** Its faces are walls for whoever stands under them, with a gap where the tunnel begins. */
function rockSolids(): Blocker[] {
  return [
    ...faceSolids(ROWS - 1, HEADLAND.z1 - 2, HEADLAND.z1, BATHS.deckY),
    ...faceSolids(0, HEADLAND.z0, HEADLAND.z0 + 2, 1),
  ];
}
function faceSolids(row: number, minZ: number, maxZ: number, over: number): Blocker[] {
  return Array.from({ length: COLS - 1 }, (_, col) => {
    const [x0, x1] = [HEADLAND.x0 + col * CELL_M, HEADLAND.x0 + (col + 1) * CELL_M];
    const maxY = Math.min(cornerY(col, row), cornerY(col + 1, row)) - 0.4;
    return { minX: x0, maxX: x1, minZ, maxZ, maxY };
  }).filter(({ minX, maxX, maxY }) => maxY > over && !(minX < TUNNEL.x && maxX > TUNNEL.x));
}

/** The tunnel from inside. */
export function tunnelRoom(): Room {
  const side = (way: 1 | -1): Blocker => {
    const stops: (readonly [number, number])[] = [];
    for (let z: number = TUNNEL.z0; z >= TUNNEL.z1 - 3; z -= 3) {
      stops.push([tunnelX(z) + way * (TUNNEL.half - 0.05), z]);
    }
    const back = [...stops].reverse().map(([x, z]) => [x + way * 3, z] as const);
    const ring = way > 0 ? [...stops, ...back] : [...stops, ...back].reverse();
    return outlined(ring, TUNNEL.floorY + 9);
  };
  const sill: Blocker = {
    minX: TUNNEL.x - 3, maxX: TUNNEL.x + 3,
    minZ: TUNNEL.z1 - 4.4, maxZ: TUNNEL.z1 - 3.4, maxY: TUNNEL.floorY + 3,
  }; // prettier-ignore
  const isOpen = (x: number, y: number, z: number): boolean => {
    if (y < TUNNEL.floorY + 0.15) return false;
    if (z > HEADLAND.z1 || z < HEADLAND.z0) return true;
    return Math.abs(x - tunnelX(z)) < TUNNEL.half - 0.25 && y < TUNNEL.floorY + TUNNEL.high * 0.8;
  };
  return {
    id: 'coast-tunnel',
    floorAt: (x, z) => (z > TUNNEL.z0 + 1.5 && Math.abs(x - TUNNEL.x) < 9 ? null : TUNNEL.floorY),
    blockers: [side(1), side(-1), sill],
    armClear: (from, to) => armThrough(from, to, isOpen),
  };
}

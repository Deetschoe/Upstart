/**
 * The rock north of the baths, and the tunnel through it.
 *
 * The ground of the city is a sheet, and nobody can cut a hole into that. So the bake takes the
 * point down to the floor of the tunnel, and the rock is put back here as the survey has it, a
 * sheet of its own with a way through under it. Whoever is in the tunnel is in a room.
 */

import { type Steel, type Point } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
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

const OCHRE = 0x94826a;
const DARK = 0x635a4f;

/** Its colour at a corner, which is the same for every face that meets there. */
const rockInk = (x: number, y: number, z: number): number =>
  blend(
    OCHRE,
    DARK,
    0.25 + 0.5 * chance(Math.round(x) * 1.3 + Math.round(y) * 0.7 + Math.round(z)),
  );
const inksOf = (points: readonly Point[]): number[] => points.map(([x, y, z]) => rockInk(x, y, z));

/** The turf of the hill goes on over the top as far as it is not too steep, and not down to the spray. */
function grownAt(col: number, row: number): number {
  const y = cornerY(col, row);
  const rise = (dc: number, dr: number): number => {
    const other = cornerY(Math.min(COLS - 1, Math.max(0, col + dc)), Math.min(ROWS - 1, Math.max(0, row + dr))); // prettier-ignore
    return Math.abs(other - y) / CELL_M;
  };
  const steep = Math.max(rise(1, 0), rise(-1, 0), rise(0, 1), rise(0, -1));
  const hill = smooth(HEADLAND.x1 - 30, HEADLAND.x1 - 6, HEADLAND.x0 + col * CELL_M);
  return Math.max(hill, smooth(1.5, 0.45, steep) * smooth(5, 12, y) * 0.85);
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
    // The sheet over it has one edge from corner to corner, and so has this.
    if (n === 3) return [x0, tops[0], z];
    const x = isWest ? x0 : x1;
    if (n === 0 || n === arch.length - 1) return [x, foot, z];
    return [x, Math.abs(off) > TUNNEL.half ? TUNNEL.floorY + up : tops[isWest ? 0 : 1], z];
  });
  const hole = arch.map(([off, up]): Point => [TUNNEL.x + off, TUNNEL.floorY + up, z]);
  for (let n = 1; n < arch.length; n += 1) {
    const ring = [rim[n - 1]!, hole[n - 1]!, hole[n]!, rim[n]!] as const;
    const [a, b, c, d] = faces > 0 ? ring : ([ring[3], ring[2], ring[1], ring[0]] as const);
    steel.quad(a, b, c, d, inksOf([a, b, c, d]));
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

/**
 * Up one corner of the face of the rock, from its foot to exactly where the sheet begins. Pushed
 * about on the way, or it would be a wall. Both cells beside it go by the same line, so that there
 * is nothing to look through between them.
 */
export function faceLine(col: number, row: number, faces: 1 | -1, foot: number): readonly Point[] {
  const [x, z] = [HEADLAND.x0 + col * CELL_M, HEADLAND.z0 + row * CELL_M];
  const top = cornerY(col, row);
  if (top <= foot) return [[x, top, z]];
  const steps = Math.max(1, Math.round((top - foot) / 2.6));
  // Beside the mouth of the tunnel it is straight, as that is.
  const isFree = Math.abs(x - TUNNEL.x) > 2.1;
  return Array.from({ length: steps + 1 }, (_, step): Point => {
    const wild = isFree && step < steps ? chance(col * 13 + step * 5 + row) : 0;
    const y = step > 0 && step < steps && isFree ? (chance(col * 7 + step * 3 + row) - 0.5) * 0.9 : 0; // prettier-ignore
    return [x, mix(foot, top, step / steps) + y, z + wild * (step === 0 ? 0.9 : 1.7) * faces];
  });
}

function face(steel: Steel, row: number, faces: 1 | -1, foot: number): void {
  const z = HEADLAND.z0 + row * CELL_M;
  for (let col = 0; col + 1 < COLS; col += 1) {
    const tops = [cornerY(col, row), cornerY(col + 1, row)] as const;
    if (Math.max(...tops) <= foot) continue;
    const x0 = HEADLAND.x0 + col * CELL_M;
    if (x0 < TUNNEL.x && x0 + CELL_M > TUNNEL.x) {
      mouth(steel, z, faces, foot, tops);
      continue;
    }
    // Laced up between the two lines, always from the side that is lower.
    const [west, east] = [faceLine(col, row, faces, foot), faceLine(col + 1, row, faces, foot)];
    let [w, e] = [0, 0];
    while (w + 1 < west.length || e + 1 < east.length) {
      const [a, b] = [west[w]!, east[e]!];
      const [overA, overB] = [west[w + 1], east[e + 1]];
      const isWest = overA !== undefined && (overB === undefined || overA[1] <= overB[1]);
      const c = isWest ? overA : overB!;
      if (isWest) w += 1;
      else e += 1;
      if (faces > 0) steel.tri(a, b, c, inksOf([a, b, c]));
      else steel.tri(b, a, c, inksOf([b, a, c]));
    }
  }
}

/** How much daylight gets to a place in the tunnel. */
const daylight = (z: number): number =>
  Math.min(
    1,
    0.36 +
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
  const thick = ([off, up]: readonly [number, number]): readonly [number, number] => [off * 1.55, up < 0 ? up : up * 1.2]; // prettier-ignore
  stops.slice(1).forEach((z, n) => {
    const from = stops[n]!;
    const [here, there] = [profile(from), profile(z)];
    const isCleft = Math.abs((from + z) / 2 - TUNNEL.cleftZ) < 1.5;
    for (let k = 1; k < here.length; k += 1) {
      if (isCleft && (k === 1 || k === 2)) continue;
      steel.quad(
        place(from, here[k - 1]!), place(z, there[k - 1]!), place(z, there[k]!), place(from, here[k]!),
        shade(blend(OCHRE, DARK, 0.5 + 0.5 * chance(n * 7 + k)), 0.9 + 0.2 * chance(n + k * 3)),
      ); // prettier-ignore
    }
    // And rock behind it, for a lens that is pressed against the wall.
    for (let k = 1; k < here.length; k += 1) {
      if (Math.abs((from + z) / 2 - TUNNEL.cleftZ) < 4 && k < 4) continue;
      steel.quad(
        place(from, thick(here[k - 1]!)), place(z, thick(there[k - 1]!)), place(z, thick(there[k]!)), place(from, thick(here[k]!)),
        shade(DARK, 0.5),
      ); // prettier-ignore
    }
    const wet = blend(0x5d5347, 0x6f7f86, chance(n * 3) * 0.7);
    const last = here.length - 1;
    // Under the rock behind the lining too, but for the side where the sea comes in.
    const [west, east] = [Math.abs((from + z) / 2 - TUNNEL.cleftZ) < 4 ? 1 : 1.55, 1.55];
    steel.quad(place(from, [here[0]![0] * west, 0]), place(from, [here[last]![0] * east, 0]), place(z, [there[last]![0] * east, 0]), place(z, [there[0]![0] * west, 0]), wet); // prettier-ignore
  });
  // Between the two, at either mouth: closed, whichever side the lens is on.
  for (const z of [stops[0]! - 0.15, HEADLAND.z0 + 0.15]) {
    const edge = profile(z);
    for (let k = 1; k < edge.length; k += 1) {
      const [a, b] = [place(z, edge[k - 1]!), place(z, edge[k]!)];
      const [c, d] = [place(z, thick(edge[k]!)), place(z, thick(edge[k - 1]!))];
      steel.quad(a, b, c, d, shade(DARK, 0.5));
      steel.quad(d, c, b, a, shade(DARK, 0.5));
    }
  }
  cleft(steel, place);
}

/** A crack in the west side that goes down to the water, with the day at the end of it. */
export const CLEFT = Object.freeze({ far: 6.5, half: 1.65 });
function cleft(steel: Steel, place: (z: number, at: readonly [number, number]) => Point): void {
  const { floorY } = TUNNEL;
  // Where the lining has its gap, from the edge of that on both sides.
  const cell = Math.floor((HEADLAND.z1 - TUNNEL.cleftZ) / 3);
  const south = HEADLAND.z1 - cell * 3;
  const north = south - 3;
  const z = (south + north) / 2;
  const x = tunnelX(z) - TUNNEL.half;
  const [far, half] = [x - CLEFT.far, CLEFT.half];
  const low = -0.6;
  const day = 0xbfd3dc;
  // Three corners up each side of the gap, and three of the hole at the end, broken like the rock.
  const gap = (at: number): Point[] =>
    profile(at)
      .slice(0, 3)
      .map((p) => place(at, p));
  const [s, n] = [gap(south), gap(north)];
  const hole = (way: number): Point[] => [
    [far, floorY - 0.1, z + way * half * 0.5],
    [far + 0.7, floorY + 0.9, z + way * half * 0.62],
    [far + 0.3, floorY + 1.5 + way * 0.18, z + way * half * 0.2],
  ];
  const [hs, hn] = [hole(1), hole(-1)];
  for (let k = 1; k < 3; k += 1) {
    steel.quad(hn[k - 1]!, n[k - 1]!, n[k]!, hn[k]!, shade(OCHRE, 0.7 + 0.14 * k));
    steel.quad(s[k - 1]!, hs[k - 1]!, hs[k]!, s[k]!, shade(DARK, 0.8 + 0.2 * k));
  }
  steel.quad(hs[2]!, hn[2]!, n[2]!, s[2]!, DARK);
  steel.of(COAST_SURFACE.plain, () => {
    // The ground of the city goes on under the rock, so the sea stands a hand under the floor.
    const sea = floorY - 0.07;
    const strips = 7;
    for (let strip = 0; strip < strips; strip += 1) {
      const [a, b] = [strip / strips, (strip + 1) / strips];
      const wide = (t: number): number => mix(half, half * 0.5, t);
      const px = (t: number): number => mix(x + 0.15, far, t);
      const isFoam = strip === 0 || strip === 3 || strip === 6;
      const ink = shade(
        blend(isFoam ? 0xb9ccd0 : 0x23505f, 0x3b7484, chance(strip + 60) * 0.6),
        0.55 + 0.45 * b,
      );
      steel.quad([px(a), sea, z + wide(a)], [px(a), sea, z - wide(a)], [px(b), sea, z - wide(b)], [px(b), sea, z + wide(b)], ink); // prettier-ignore
    }
    steel.quad([x + 0.1, low, z + half], [x + 0.1, low, z - half], [x + 0.1, floorY, z - half], [x + 0.1, floorY, z + half], DARK); // prettier-ignore
  });
  // The day outside, a step behind the hole.
  steel.of(COAST_SURFACE.plain, () => {
    steel.quad([far - 0.1, low, z + 1.4], [far - 0.1, low, z - 1.4], [far - 0.1, floorY + 2, z - 1.4], [far - 0.1, floorY + 2, z + 1.4], day); // prettier-ignore
  });
}

export function buildHeadland(steel: Steel): Blocker[] {
  const turf = (x: number, _y: number, z: number): number =>
    coastCode(
      COAST_SURFACE.rock,
      grownAt(Math.round((x - HEADLAND.x0) / CELL_M), Math.round((z - HEADLAND.z0) / CELL_M)),
    );
  steel.of(turf, () => {
    for (let row = 0; row + 1 < ROWS; row += 1) {
      for (let col = 0; col + 1 < COLS; col += 1) {
        const at = (c: number, r: number): Point => [
          HEADLAND.x0 + c * CELL_M,
          cornerY(c, r),
          HEADLAND.z0 + r * CELL_M,
        ];
        const [a, b, c, d] = [
          at(col, row),
          at(col + 1, row),
          at(col + 1, row + 1),
          at(col, row + 1),
        ];
        if (Math.max(a[1], b[1], c[1], d[1]) < 0) continue;
        steel.tri(a, c, b, inksOf([a, c, b]));
        steel.tri(a, d, c, inksOf([a, d, c]));
      }
    }
  });
  // On the faces only what hangs over from the top.
  const hung = (x: number, y: number, z: number): number => {
    const row = z > (HEADLAND.z0 + HEADLAND.z1) / 2 ? ROWS - 1 : 0;
    const col = Math.round((x - HEADLAND.x0) / CELL_M);
    const top = cornerY(col, row);
    // Where the rock goes into the hill there is no bare face any more.
    const under = Math.max(smooth(top - 6, top - 0.5, y), smooth(HEADLAND.x1 - 22, HEADLAND.x1 - 6, x)); // prettier-ignore
    return coastCode(COAST_SURFACE.rock, grownAt(col, row) * under);
  };
  steel.of(hung, () => {
    face(steel, ROWS - 1, 1, BATHS.bottomY - 0.2);
    face(steel, 0, -1, UNDER_SEA_Y);
  });
  steel.of(
    (_x, _y, z) => coastCode(COAST_SURFACE.cave, daylight(z)),
    () => {
      bore(steel);
    },
  );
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
  // A lens so near to the rock would look through it. Whoever leans on it is let be.
  const isOpen =
    (free: number) =>
    (x: number, y: number, z: number): boolean => {
      if (y < TUNNEL.floorY + 0.15) return false;
      const off = Math.abs(x - tunnelX(z));
      if (z > HEADLAND.z1 + 0.6 || z < HEADLAND.z0 - 0.6) return true;
      return off < free && y < TUNNEL.floorY + TUNNEL.high * 0.72;
    };
  return {
    id: 'coast-tunnel',
    floorAt: (x, z) => (z > TUNNEL.z0 + 1.5 && Math.abs(x - TUNNEL.x) < 9 ? null : TUNNEL.floorY),
    blockers: [side(1), side(-1), sill],
    armClear: (from, to) => {
      const leans = Math.abs(from.x - tunnelX(from.z)) + 0.03;
      return armThrough(from, to, isOpen(Math.max(TUNNEL.half - 0.62, leans)));
    },
  };
}

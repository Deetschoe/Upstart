/**
 * South City, Daly City and everything between, as a rule rather than a map: a lattice of
 * streets wherever the ground allows one, and lots along them.
 *
 * Nothing here is drawn. The mesh, the walls you walk into, the height you stand at and the map
 * all ask the same questions of it. Answers are kept, because the same block is asked about
 * every frame somebody stands in it.
 */

import { FOOT_Z } from '../outer/ground.js';
import type { Blocker } from '../world/blockers.js';

import { hash2, inlandAt, smoothstep, type Land } from './land.js';
import { parklandAt } from './parkland.js';
import { isAirport } from './site.js';
import type { Routes } from './routes.js';
import { STREET_ENDS } from './street-ends.js';

/** Two streets of the model line up with this lattice: x = -28 and x = 2072. */
export const STREET_X0 = -28;
export const STREET_DX = 105;
export const STREET_Z0 = 1980;
export const STREET_DZ = 200;
/**
 * The row of blocks that the real streets end in. It is less than half as deep as the others and
 * has no streets of the lattice: the city's own cross it, see {@link TownEnd}, and its houses look
 * at the first cross street.
 */
export const FIRST_ROW = Math.floor((FOOT_Z - STREET_Z0) / STREET_DZ);
export const STREET_HALF = 6;
export const PAVEMENT_M = 3;
export const STREET_LIFT = 0.1;
/** Every fifth cross street runs right up to the freeway. */
const EXIT_EVERY = 5;

/** Sharper than this and a street would cross half a block before it got to the next. */
const MOST_TURN = 0.6;
/** How much faster than the freeway runs away from it a slip road comes up to it, across per metre south. */
const SLIP_TURN = 0.9;

export type BlockUse = 'none' | 'homes' | 'works';

export interface Lot {
  readonly box: Blocker;
  /** Lowest ground under it, where its walls begin. */
  readonly baseY: number;
  readonly topY: number;
  /** Which side the front is on. */
  readonly front: 'west' | 'east' | 'south';
  readonly use: 'home' | 'shop' | 'works';
  readonly colour: number;
  readonly seed: number;
}

/**
 * A street of the city, on its way from where the open data stops to the first cross street, or to
 * the freeway where that is in the way.
 */
export interface TownEnd {
  /** Its middle at `FOOT_Z`. */
  readonly x: number;
  readonly turn: number;
  /** Half its road and half of all of it, measured along x. */
  readonly halfX: number;
  readonly outX: number;
  /** How far south it goes. */
  readonly toZ: number;
  /** It runs into the freeway, and has no pavement. */
  readonly isSlip: boolean;
}

export interface Town {
  readonly ends: readonly TownEnd[];
  /** What a street has here, or `null` off the streets. */
  partAt(x: number, z: number): 'road' | 'pavement' | null;
  streetAt(x: number, z: number): boolean;
  /** North to south along line `i`, from cross street `k` to the next. */
  aliveNS(i: number, k: number): boolean;
  /** West to east along cross street `k`, from line `i` to the next. */
  aliveEW(i: number, k: number): boolean;
  /** Whether the square where two streets meet is laid. */
  crossing(i: number, k: number): boolean;
  isExit(k: number): boolean;
  lots(i: number, k: number): readonly Lot[];
  useOf(i: number, k: number): BlockUse;
  /** Whether people live at a point, for lawns and for a wall against the noise. */
  homesAt(x: number, z: number): boolean;
  /** Steepness of the bare ground, as rise over run. */
  slopeAt(x: number, z: number): number;
}

const HOMES: readonly number[] = Object.freeze([
  0xe8d9b5, 0xd7e3dc, 0xe9c7b0, 0xc9d6e6, 0xefe6d3, 0xd9c3d6, 0xc6d9b8, 0xf0d9a0, 0xdcb7a6, 0xbfd3d6,
]); // prettier-ignore
const WORKS: readonly number[] = Object.freeze([0xb9bcbc, 0xa7b2ba, 0xc4bba9, 0x98a5a0, 0xcfcabb]);

export const streetX = (i: number): number => STREET_X0 + i * STREET_DX;
export const streetZ = (k: number): number => STREET_Z0 + k * STREET_DZ;

export function createTown(land: Land, routes: Routes): Town {
  const alive = new Map<number, boolean>();
  const blocks = new Map<number, readonly Lot[]>();
  const keyOf = (i: number, k: number): number => (i + 200) * 1024 + k + 8;

  function slopeAt(x: number, z: number): number {
    const dx = land.groundAt(x + 20, z) - land.groundAt(x - 20, z);
    const dz = land.groundAt(x, z + 20) - land.groundAt(x, Math.max(FOOT_Z, z - 20));
    return Math.hypot(dx, dz) / 40;
  }

  function clearOfFreeway(x: number, z: number, margin: number): boolean {
    const road = routes.near(x, z);
    return road === null || road.distance > road.half + margin;
  }

  function buildable(x: number, z: number, steepest: number): boolean {
    return inlandAt(x, z) > 75 && !isAirport(x, z) && slopeAt(x, z) < steepest;
  }

  /** Whether a park reaches into the block round a point. */
  function isInParkland(x: number, z: number): boolean {
    const steps = [-0.48, -0.24, 0, 0.24, 0.48];
    return steps.some((across) =>
      steps.some((down) => parklandAt(x + across * STREET_DX, z + down * STREET_DZ) !== null),
    );
  }

  function useOf(i: number, k: number): BlockUse {
    if (k < FIRST_ROW) return 'none';
    const x = streetX(i) + STREET_DX / 2;
    const z = streetZ(k) + STREET_DZ / 2;
    if (!buildable(x, z, 0.2) || land.groundAt(x, z) > 175 || isInParkland(x, z)) return 'none';
    // Blocks come in neighbourhoods, so emptiness does too.
    const patch = hash2(Math.floor(i / 4), Math.floor(k / 3) + 91);
    const single = hash2(i, k + 517);
    // Where the real streets end there is no gap before these.
    const fromCity = 1 - smoothstep(FOOT_Z, FOOT_Z + 900, z);
    if (patch * 0.7 + single * 0.3 < 0.3 - fromCity * 0.3) return 'none';
    return z > 8500 && x > 1200 ? 'works' : x > 1700 && patch > 0.5 ? 'works' : 'homes';
  }

  const isExit = (k: number): boolean => k >= 0 && k % EXIT_EVERY === 2;

  function measure(i: number, k: number, along: 'ns' | 'ew'): boolean {
    const x0 = streetX(i);
    const z0 = streetZ(k);
    const wanted =
      useOf(i, k) !== 'none' ||
      (along === 'ns' ? useOf(i - 1, k) !== 'none' : useOf(i, k - 1) !== 'none');
    if (!wanted) return false;
    for (let step = 0; step <= 8; step += 1) {
      const x = along === 'ew' ? x0 + (STREET_DX * step) / 8 : x0;
      const z = along === 'ns' ? z0 + (STREET_DZ * step) / 8 : z0;
      if (!buildable(x, z, 0.24)) return false;
      if (!(along === 'ew' && isExit(k)) && !clearOfFreeway(x, z, 24)) return false;
    }
    return true;
  }

  function remembered(i: number, k: number, along: 'ns' | 'ew'): boolean {
    if (k <= FIRST_ROW) return false;
    const key = keyOf(i, k) * 2 + (along === 'ns' ? 1 : 0);
    let answer = alive.get(key);
    if (answer === undefined) {
      answer = measure(i, k, along);
      alive.set(key, answer);
    }
    return answer;
  }
  const aliveNS = (i: number, k: number): boolean => remembered(i, k, 'ns');
  const aliveEW = (i: number, k: number): boolean => remembered(i, k, 'ew');

  function crossing(i: number, k: number): boolean {
    return aliveNS(i, k) || aliveNS(i, k - 1) || aliveEW(i, k) || aliveEW(i - 1, k);
  }

  /** Where a street that turns so much is on the freeway, or `null` if it is not by `endZ`. */
  function meetsFreeway(x: number, turn: number, endZ: number): number | null {
    for (let z = FOOT_Z; z <= endZ; z += 1) {
      const road = routes.near(x + turn * (z - FOOT_Z), z);
      if (road?.route.id === 'freeway' && road.distance < road.half - 2) return z;
    }
    return null;
  }

  /** The way of a street onto the freeway beside it: its own, or else a turn towards it. */
  function slipOf(x: number, found: number, endZ: number): { turn: number; toZ: number } | null {
    const road = routes.near(x, FOOT_Z);
    if (road === null) return null;
    const { dx, dz } = road.route.points[road.index] ?? { dx: 0, dz: 1 };
    // Going south its right-hand side is the west, from where one goes east to get to it.
    const towards = dx / dz + SLIP_TURN * Math.sign(road.across);
    for (const turn of [found, towards]) {
      const toZ = meetsFreeway(x, turn, endZ);
      if (toZ !== null) return { turn, toZ };
    }
    return null;
  }

  const ends = Object.freeze(
    STREET_ENDS.flatMap(({ x, turn: found, widthM }): readonly TownEnd[] => {
      const firstZ = streetZ(FIRST_ROW + 1);
      const own = Math.min(MOST_TURN, Math.max(-MOST_TURN, found));
      const far = firstZ - FOOT_Z;
      const isClear = [0, 1, 2, 3, 4].every((step) =>
        clearOfFreeway(x + (own * far * step) / 4, FOOT_Z + (far * step) / 4, 12),
      );
      const arrives = Math.floor((x + own * far - STREET_X0) / STREET_DX);
      const isStreet = isClear && aliveEW(arrives, FIRST_ROW + 1);
      const slip = isStreet ? null : slipOf(x, found, firstZ - STREET_HALF);
      if (!isStreet && slip === null) return [];
      const turn = slip?.turn ?? own;
      const slant = Math.hypot(1, turn);
      const halfX = (widthM / 2) * slant;
      const outX = slip === null ? halfX + PAVEMENT_M * slant : halfX;
      return [
        Object.freeze({ x, turn, halfX, outX, toZ: slip?.toZ ?? firstZ, isSlip: slip !== null }),
      ];
    }),
  );

  function lotOf(
    { minX, maxX, minZ, maxZ }: Omit<Blocker, 'maxY'>,
    front: Lot['front'],
    works: boolean,
    shops: boolean,
    pick: number,
    spare: number,
  ): Lot | null {
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    const corners = [
      land.groundAt(minX, minZ),
      land.groundAt(maxX, minZ),
      land.groundAt(minX, maxZ),
      land.groundAt(maxX, maxZ),
      land.groundAt(midX, midZ),
    ];
    const high = Math.max(...corners);
    const low = Math.min(...corners);
    const [wide, deep] =
      front === 'south' ? [maxX - minX, maxZ - minZ] : [maxZ - minZ, maxX - minX];
    if (high - low > 7 || !clearOfFreeway(midX, midZ, 26 + deep / 2 + wide / 4)) return null;
    const shop = !works && shops && spare > 0.55;
    const topY = high + (works ? 7 + pick * 7 : pick > 0.8 ? 9.6 : 6.4 + spare * 0.8);
    const paints = works ? WORKS : HOMES;
    return Object.freeze({
      box: Object.freeze({ minX, maxX, minZ, maxZ, maxY: topY }),
      baseY: low - 0.4,
      topY,
      front,
      use: works ? 'works' : shop ? 'shop' : 'home',
      colour: paints[Math.floor(spare * 97) % paints.length] ?? 0xe8d9b5,
      seed: pick,
    });
  }

  /** The last block before the city: one row of houses, with the city's yards behind it. */
  function layFirst(i: number): readonly Lot[] {
    const use = useOf(i, FIRST_ROW);
    if (use === 'none' || !aliveEW(i, FIRST_ROW + 1)) return Object.freeze([]);
    const lots: Lot[] = [];
    const works = use === 'works';
    const east = streetX(i + 1);
    const maxZ = streetZ(FIRST_ROW + 1) - STREET_HALF - PAVEMENT_M - (works ? 6 : 0);
    let x = streetX(i);
    for (let n = 0; x < east - 8; n += 1) {
      const pick = hash2(i * 31 + n, 401);
      const spare = hash2(n + 5, i * 7 + 402);
      const minX = x;
      const maxX = Math.min(east, x + (works ? 34 + pick * 30 : 13 + pick * 9));
      const minZ = maxZ - (works ? 24 + spare * 12 : 15 + spare * 6);
      // Up to the pavement on this side of the first street in the way, and on from the other side.
      const inWay = ends
        .map((end) => {
          const at = [minZ, maxZ].map((z) => end.x + end.turn * (z - FOOT_Z));
          return { from: Math.min(...at) - end.outX, to: Math.max(...at) + end.outX };
        })
        .filter(({ from, to }) => maxX > from && minX < to)
        .sort((one, other) => one.from - other.from)[0];
      if (inWay !== undefined) {
        const upTo = inWay.from;
        x = inWay.to + 0.05;
        if (upTo - minX < 9) continue;
        const last = lotOf({ minX, maxX: upTo, minZ, maxZ }, 'south', works, false, pick, spare);
        if (last !== null) lots.push(last);
        continue;
      }
      x = maxX + (works ? 12 : 0.05);
      if (maxX - minX < 9) continue;
      const lot = lotOf({ minX, maxX, minZ, maxZ }, 'south', works, false, pick, spare);
      if (lot !== null) lots.push(lot);
    }
    return Object.freeze(lots);
  }

  function layOut(i: number, k: number): readonly Lot[] {
    if (k === FIRST_ROW) return layFirst(i);
    const use = useOf(i, k);
    if (use === 'none') return Object.freeze([]);
    const lots: Lot[] = [];
    const kerb = STREET_HALF + PAVEMENT_M;
    const west = streetX(i) + kerb;
    const east = streetX(i + 1) - kerb;
    const north = streetZ(k) + kerb;
    const south = streetZ(k + 1) - kerb;
    for (const front of ['west', 'east'] as const) {
      if (!aliveNS(front === 'west' ? i : i + 1, k)) continue;
      let z = north;
      for (let n = 0; z < south - 8; n += 1) {
        const pick = hash2(i * 31 + n, k * 17 + (front === 'west' ? 3 : 8));
        const spare = hash2(n + 5, i * 7 + k * 13 + (front === 'west' ? 1 : 2));
        const works = use === 'works';
        const wide = Math.min(works ? 34 + pick * 30 : 13 + pick * 9, south - z);
        const deep = works ? 24 + spare * 12 : 15 + spare * 6;
        const minX = front === 'west' ? west + (works ? 6 : 0) : east - deep - (works ? 6 : 0);
        const lot = { minX, maxX: minX + deep, minZ: z, maxZ: z + wide };
        z += wide + (works ? 12 : pick < 0.16 ? 9 : 0.05);
        if (wide < 9 || (works && spare < 0.22)) continue;
        const built = lotOf(lot, front, works, isExit(k), pick, spare);
        if (built !== null) lots.push(built);
      }
    }
    return Object.freeze(lots);
  }

  function partAt(x: number, z: number): 'road' | 'pavement' | null {
    const u = (x - STREET_X0) / STREET_DX;
    const v = (z - STREET_Z0) / STREET_DZ;
    const i = Math.round(u);
    const k = Math.round(v);
    const offX = Math.abs(u - i) * STREET_DX;
    const offZ = Math.abs(v - k) * STREET_DZ;
    const reach = STREET_HALF + PAVEMENT_M;
    if (z < streetZ(FIRST_ROW + 1) - STREET_HALF) {
      if (z < FOOT_Z) return null;
      let paved = false;
      for (const end of ends) {
        if (z > end.toZ) continue;
        const off = Math.abs(x - end.x - end.turn * (z - FOOT_Z));
        // Where two of them run into each other the road of one goes through the pavement of the other.
        if (off <= end.halfX) return 'road';
        paved ||= off <= end.outX;
      }
      if (paved) return 'pavement';
      return offZ <= reach && aliveEW(Math.floor(u), k) ? 'pavement' : null;
    }
    if (offX <= STREET_HALF && offZ <= STREET_HALF) return crossing(i, k) ? 'road' : null;
    // The corner of the pavement belongs to the street that runs north and south.
    if (offX <= STREET_HALF || (offX <= reach && offZ > STREET_HALF)) {
      if (!aliveNS(i, Math.floor(v))) return null;
      return offX <= STREET_HALF ? 'road' : 'pavement';
    }
    if (offZ > reach || !aliveEW(Math.floor(u), k)) return null;
    return offZ <= STREET_HALF ? 'road' : 'pavement';
  }

  return {
    ends,
    aliveNS,
    aliveEW,
    isExit,
    useOf,
    slopeAt,
    homesAt: (x, z) =>
      useOf(Math.floor((x - STREET_X0) / STREET_DX), Math.floor((z - STREET_Z0) / STREET_DZ)) ===
      'homes',
    partAt,
    streetAt: (x, z) => partAt(x, z) !== null,
    crossing,
    lots(i, k) {
      const key = keyOf(i, k);
      let list = blocks.get(key);
      if (list === undefined) {
        list = layOut(i, k);
        blocks.set(key, list);
      }
      return list;
    },
  };
}

/**
 * South City, Daly City and everything between, as a rule rather than a map: a lattice of
 * streets wherever the ground allows one, and lots along them.
 *
 * Nothing here is drawn. The mesh, the walls you walk into, the height you stand at and the map
 * all ask the same questions of it. Answers are kept, because the same block is asked about
 * every frame somebody stands in it.
 */

import { latticeAt, latticeStreetTaken, streetsCross } from '../district/plan.js';
import type { Blocker } from '../world/blockers.js';

import { hash2, inlandAt, smoothstep, SEAM_Z, type Land } from './land.js';
import { isAirport } from './site.js';
import type { Routes } from './routes.js';

/** Two streets of the model line up with this lattice: x = -28 and x = 2072. */
export const STREET_X0 = -28;
export const STREET_DX = 105;
export const STREET_Z0 = 1980;
export const STREET_DZ = 200;
export const STREET_HALF = 6;
export const PAVEMENT_M = 3;
export const STREET_LIFT = 0.1;
/** Every fifth cross street runs right up to the freeway. */
const EXIT_EVERY = 5;

export type BlockUse = 'none' | 'homes' | 'works';

export interface Lot {
  readonly box: Blocker;
  /** Lowest ground under it, where its walls begin. */
  readonly baseY: number;
  readonly topY: number;
  /** Which side the front is on. */
  readonly front: 'west' | 'east';
  readonly use: 'home' | 'shop' | 'works';
  readonly colour: number;
  readonly seed: number;
}

export interface Town {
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
    const dz = land.groundAt(x, z + 20) - land.groundAt(x, Math.max(SEAM_Z, z - 20));
    return Math.hypot(dx, dz) / 40;
  }

  function clearOfFreeway(x: number, z: number, margin: number): boolean {
    const road = routes.near(x, z);
    return road === null || road.distance > road.half + margin;
  }

  function buildable(x: number, z: number, steepest: number): boolean {
    return inlandAt(x, z) > 75 && !isAirport(x, z) && slopeAt(x, z) < steepest;
  }

  function useOf(i: number, k: number): BlockUse {
    // The south Mission is drawn from a plan of its own, and only its outermost houses are ours.
    const left = latticeAt(i, k);
    if (left !== 'open') return left === 'edge' ? 'homes' : 'none';
    const x = streetX(i) + STREET_DX / 2;
    const z = streetZ(k) + STREET_DZ / 2;
    if (!buildable(x, z, 0.2) || land.groundAt(x, z) > 175) return 'none';
    // Blocks come in neighbourhoods, so emptiness does too.
    const patch = hash2(Math.floor(i / 4), Math.floor(k / 3) + 91);
    const single = hash2(i, k + 517);
    const fromCity = 1 - smoothstep(1900, 4200, z);
    if (patch * 0.7 + single * 0.3 < 0.3 - fromCity * 0.3) return 'none';
    return z > 8500 && x > 1200 ? 'works' : x > 1700 && patch > 0.5 ? 'works' : 'homes';
  }

  const isExit = (k: number): boolean => k >= 0 && k % EXIT_EVERY === 2;

  function measure(i: number, k: number, along: 'ns' | 'ew'): boolean {
    const x0 = streetX(i);
    const z0 = streetZ(k);
    const joins = along === 'ns' && (i === 0 || i === 20) && k < 8;
    const wanted =
      joins ||
      useOf(i, k) !== 'none' ||
      latticeAt(i, k - 1) !== 'open' ||
      (along === 'ns' ? useOf(i - 1, k) !== 'none' : useOf(i, k - 1) !== 'none');
    if (!wanted) return false;
    for (let step = 0; step <= 8; step += 1) {
      const x = along === 'ew' ? x0 + (STREET_DX * step) / 8 : x0;
      const z = Math.max(SEAM_Z + 10, along === 'ns' ? z0 + (STREET_DZ * step) / 8 : z0);
      if (!buildable(x, z, 0.24)) return false;
      if (!(along === 'ew' && isExit(k)) && !clearOfFreeway(x, z, 24)) return false;
    }
    return true;
  }

  function remembered(i: number, k: number, along: 'ns' | 'ew'): boolean {
    if (k < -1 || (k < 0 && along === 'ew')) return false;
    if (latticeStreetTaken(i, k, along)) return false;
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

  function layOut(i: number, k: number): readonly Lot[] {
    const use = k < -1 ? 'none' : useOf(i, k);
    if (use === 'none') return Object.freeze([]);
    const lots: Lot[] = [];
    const left = latticeAt(i, k) !== 'open';
    const kerb = STREET_HALF + PAVEMENT_M;
    const west = streetX(i) + kerb;
    const east = streetX(i + 1) - kerb;
    const north = Math.max(streetZ(k) + kerb, SEAM_Z + 14);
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
        if (left && streetsCross(lot.minX, lot.maxX, lot.minZ, lot.maxZ)) continue;
        const midX = (lot.minX + lot.maxX) / 2;
        const midZ = (lot.minZ + lot.maxZ) / 2;
        const corners = [
          land.groundAt(lot.minX, lot.minZ),
          land.groundAt(lot.maxX, lot.minZ),
          land.groundAt(lot.minX, lot.maxZ),
          land.groundAt(lot.maxX, lot.maxZ),
          land.groundAt(midX, midZ),
        ];
        const high = Math.max(...corners);
        const low = Math.min(...corners);
        if (high - low > 7 || !clearOfFreeway(midX, midZ, 26 + deep / 2 + wide / 4)) continue;
        const shop = !works && isExit(k) && spare > 0.55;
        const topY = high + (works ? 7 + pick * 7 : pick > 0.8 ? 9.6 : 6.4 + spare * 0.8);
        const paints = works ? WORKS : HOMES;
        lots.push(
          Object.freeze({
            box: Object.freeze({ ...lot, maxY: topY }),
            baseY: low - 0.4,
            topY,
            front,
            use: works ? 'works' : shop ? 'shop' : 'home',
            colour: paints[Math.floor(spare * 97) % paints.length] ?? 0xe8d9b5,
            seed: pick,
          }),
        );
      }
    }
    return Object.freeze(lots);
  }

  return {
    aliveNS,
    aliveEW,
    isExit,
    useOf,
    slopeAt,
    homesAt: (x, z) =>
      useOf(Math.floor((x - STREET_X0) / STREET_DX), Math.floor((z - STREET_Z0) / STREET_DZ)) ===
      'homes',
    streetAt(x, z) {
      const u = (x - STREET_X0) / STREET_DX;
      const v = (z - STREET_Z0) / STREET_DZ;
      const i = Math.round(u);
      const k = Math.round(v);
      const offX = Math.abs(u - i) * STREET_DX;
      const offZ = Math.abs(v - k) * STREET_DZ;
      const reach = STREET_HALF + PAVEMENT_M;
      if (offX <= STREET_HALF && offZ <= STREET_HALF) return crossing(i, k);
      // The corner of the pavement belongs to the street that runs north and south.
      if (offX <= STREET_HALF || (offX <= reach && offZ > STREET_HALF)) {
        return aliveNS(i, Math.floor(v));
      }
      return offZ <= reach && aliveEW(Math.floor(u), k);
    },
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

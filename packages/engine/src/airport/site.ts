/**
 * Where everything at the airport stands, in world metres. The ground here is dead level at
 * `AIRPORT_Y`, so all of it is boxes on a plan.
 */

import { AIRPORT_Y } from './land.js';

export interface Pad {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly lift: number;
  readonly colour: number;
}

/** The glass front of the terminal, and the middle of its doors. */
export const FRONT_X = 2560;
export const DOOR_Z = 18180;
/** Kerb and floor are one level, so nobody trips over the doorway. */
export const FLOOR_LIFT = 0.26;
export const FLOOR_Y = AIRPORT_Y + FLOOR_LIFT;

/** The loop past the doors. Its east side is the kerb; traffic on it runs north. */
export const RING = Object.freeze({ minX: 2360, maxX: 2538, minZ: 17990, maxZ: 18330, corner: 34 });
export const RING_HALF = 8;
/** Where the freeway ends and the loop begins. */
export const JOINT = Object.freeze({ x: RING.minX, z: 18080 });

export const GARAGE = Object.freeze({ minX: 2392, maxX: 2492, minZ: 18075, maxZ: 18275 });
export const TOWER = Object.freeze({ x: 2622, z: 18020 });

export const RUNWAYS = Object.freeze([
  Object.freeze({ x: 3250, minZ: 16500, maxZ: 19500 }),
  Object.freeze({ x: 3500, minZ: 16600, maxZ: 19400 }),
]);
export const RUNWAY_HALF = 24;

const TARMAC = 0x45484d;
const CONCRETE = 0x8d8f8d;

export const PADS: readonly Pad[] = Object.freeze([
  // Highest first, because the first one a point is on is the one it stands on.
  { minX: 2546, maxX: 2646, minZ: 18060, maxZ: 18300, lift: FLOOR_LIFT, colour: 0xa9a69e },
  { minX: 2376, maxX: 2522, minZ: 18006, maxZ: 18314, lift: 0.2, colour: 0x7f9367 },
  ...RUNWAYS.map((runway) => ({
    minX: runway.x - RUNWAY_HALF,
    maxX: runway.x + RUNWAY_HALF,
    minZ: runway.minZ,
    maxZ: runway.maxZ,
    lift: 0.12,
    colour: TARMAC,
  })),
  { minX: 3056, maxX: 3080, minZ: 16560, maxZ: 19440, lift: 0.1, colour: TARMAC },
  ...[16580, 17400, 18180, 18900, 19420].map((z) => ({
    minX: 3040,
    maxX: 3476,
    minZ: z - 12,
    maxZ: z + 12,
    lift: 0.08,
    colour: TARMAC,
  })),
  { minX: 2600, maxX: 3040, minZ: 17620, maxZ: 18760, lift: 0.05, colour: CONCRETE },
]);

const AIRFIELD = Object.freeze({ minX: 2376, maxX: 3524, minZ: 16500, maxZ: 19500 });

export function padAt(x: number, z: number): Pad | null {
  if (x < AIRFIELD.minX || x > AIRFIELD.maxX || z < AIRFIELD.minZ || z > AIRFIELD.maxZ) return null;
  for (const pad of PADS) {
    if (x >= pad.minX && x <= pad.maxX && z >= pad.minZ && z <= pad.maxZ) return pad;
  }
  return null;
}

/** Nothing of the town's is built past here. */
export function isAirport(x: number, z: number): boolean {
  return x > 1880 && z > 16150 && z < 20000;
}

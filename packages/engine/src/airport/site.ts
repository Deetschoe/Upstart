/**
 * Where everything at the airport stands, in world metres. The ground here is dead level at
 * `AIRPORT_Y`, so all of it is boxes on a plan, and runways are boxes that are turned.
 *
 * It is the real plan as far as the land goes: one loop round the garages with the International
 * Terminal over the way in, Terminal 1 to the south, 2 to the east and 3 to the north, and two
 * pairs of runways that cross. The pair that points at the wind is cut short at both ends,
 * because the real one is as long as this whole piece of land.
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

/** A straight piece of tarmac at any angle, by its two ends. */
export interface Strip {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly half: number;
  readonly lift: number;
}

export interface Runway extends Strip {
  /** Painted at the `a` end and at the `b` end, for whoever lands there. */
  readonly names: readonly [string, string];
}

/** The Cow Palace, which stands on both sides of the city's line: no tree of ours grows in it. */
export const isCowPalace = (x: number, z: number): boolean => Math.hypot(x + 121, z - 7900) < 68;

/** The glass front of Terminal 2, and the middle of its doors. Everybody arrives here. */
export const FRONT_X = 2560;
export const DOOR_Z = 18180;
/** Kerb and floor are one level, so nobody trips over the doorway. */
export const FLOOR_LIFT = 0.26;
export const FLOOR_Y = AIRPORT_Y + FLOOR_LIFT;

/** The loop past all the doors, driven anticlockwise with the kerb on the right. */
export const RING = Object.freeze({ minX: 2360, maxX: 2538, minZ: 17990, maxZ: 18330, corner: 34 });
export const RING_HALF = 8;
/** Where the freeway ends and the loop begins, under the roof of the International Terminal. */
export const JOINT = Object.freeze({ x: RING.minX, z: 18160 });

export const GARAGE = Object.freeze({ minX: 2392, maxX: 2492, minZ: 18075, maxZ: 18275 });
/** Where taxis load, in the plan of Terminal 2: its middle, and the mouths they come from and go to. */
export const LANE = Object.freeze({ a: -11.9, half: 1.5, from: 106, to: -84, mouthM: 12 });
/** Between Terminals 1 and 2, as the new one is. */
export const TOWER = Object.freeze({ x: 2604, z: 18330 });

export type TerminalId = 'intlA' | 't1' | 't2' | 't3' | 'intlG';

/** The middle of a terminal's doors, and which way is in. */
export interface Placing {
  readonly id: TerminalId;
  readonly x: number;
  readonly z: number;
  readonly inX: number;
  readonly inZ: number;
}

/** In the order the loop passes them. */
export const PLACINGS: readonly Placing[] = Object.freeze([
  Object.freeze({ id: 'intlA', x: 2338, z: 18210, inX: -1, inZ: 0 }),
  Object.freeze({ id: 't1', x: 2449, z: 18352, inX: 0, inZ: 1 }),
  Object.freeze({ id: 't2', x: FRONT_X, z: DOOR_Z, inX: 1, inZ: 0 }),
  Object.freeze({ id: 't3', x: 2449, z: 17968, inX: 0, inZ: -1 }),
  Object.freeze({ id: 'intlG', x: 2338, z: 18110, inX: -1, inZ: 0 }),
]);

export const RUNWAY_HALF = 30;
const TAXI_HALF = 11;
/** Along 10 to 28 and along 01 to 19: the true headings, 118 and 28 degrees. */
const EASTWARD = Object.freeze({ x: 0.8829, z: 0.4695 });
const NORTHWARD = Object.freeze({ x: 0.4695, z: -0.8829 });

function strip(
  from: { readonly x: number; readonly z: number },
  along: { readonly x: number; readonly z: number },
  long: number,
  half: number,
  lift: number,
): Strip {
  return Object.freeze({
    ax: from.x,
    az: from.z,
    bx: from.x + along.x * long,
    bz: from.z + along.z * long,
    half,
    lift,
  });
}

export const RUNWAYS: readonly Runway[] = Object.freeze([
  { ...strip({ x: 2200, z: 16956 }, EASTWARD, 2340, RUNWAY_HALF, 0.13), names: ['10L', '28R'] },
  { ...strip({ x: 2200, z: 17216 }, EASTWARD, 2300, RUNWAY_HALF, 0.13), names: ['10R', '28L'] },
  { ...strip({ x: 2720, z: 19062 }, NORTHWARD, 2332, RUNWAY_HALF, 0.12), names: ['01L', '19R'] },
  { ...strip({ x: 2886, z: 19237 }, NORTHWARD, 2637, RUNWAY_HALF, 0.12), names: ['01R', '19L'] },
] as const);

/** The taxiways: one beside each pair, and the ways across to it. */
export const TAXIWAYS: readonly Strip[] = Object.freeze([
  strip({ x: 2210, z: 17362 }, EASTWARD, 1180, TAXI_HALF, 0.1),
  strip({ x: 2640, z: 18930 }, NORTHWARD, 1180, TAXI_HALF, 0.1),
  // Off the end of each, on to the runways.
  strip({ x: 2212, z: 17364 }, NORTHWARD, 356, TAXI_HALF, 0.09),
  strip({ x: 2900, z: 17729 }, NORTHWARD, 356, TAXI_HALF, 0.09),
  strip({ x: 2646, z: 18920 }, EASTWARD, 362, TAXI_HALF, 0.09),
  strip({ x: 2950, z: 18347 }, EASTWARD, 362, TAXI_HALF, 0.09),
  // From the aprons out to them.
  strip({ x: 2449, z: 17690 }, { x: 0, z: -1 }, 200, TAXI_HALF, 0.08),
  strip({ x: 2850, z: 18180 }, { x: 1, z: 0 }, 190, TAXI_HALF, 0.08),
]);

const CONCRETE = 0x8d8f8d;
const PAVEMENT = 0xa9a69e;
const GRASS = 0x7f9367;

const pad = (
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  lift: number,
  colour: number,
): Pad => Object.freeze({ minX, maxX, minZ, maxZ, lift, colour });

export const APRON_LIFT = 0.05;

export const PADS: readonly Pad[] = Object.freeze([
  // Highest first, because the first one a point is on is the one it stands on.
  // Kerb and floors, round the outside of the loop. The road cuts its own way through.
  pad(2546, 2646, 18060, 18300, FLOOR_LIFT, PAVEMENT),
  pad(2646, 2760, 18167, 18193, FLOOR_LIFT, PAVEMENT),
  pad(2369, 2529, 18338, 18438, FLOOR_LIFT, PAVEMENT),
  pad(2369, 2395, 18438, 18530, FLOOR_LIFT, PAVEMENT),
  pad(2503, 2529, 18438, 18530, FLOOR_LIFT, PAVEMENT),
  pad(2369, 2529, 17882, 17982, FLOOR_LIFT, PAVEMENT),
  pad(2369, 2395, 17790, 17882, FLOOR_LIFT, PAVEMENT),
  pad(2503, 2529, 17790, 17882, FLOOR_LIFT, PAVEMENT),
  pad(2252, 2352, 18178, 18242, FLOOR_LIFT, PAVEMENT),
  pad(2252, 2276, 18242, 18375, FLOOR_LIFT, PAVEMENT),
  pad(2338, 2352, 18242, 18296, FLOOR_LIFT, PAVEMENT),
  pad(2252, 2352, 18078, 18142, FLOOR_LIFT, PAVEMENT),
  pad(2252, 2276, 17945, 18078, FLOOR_LIFT, PAVEMENT),
  pad(2338, 2352, 18024, 18078, FLOOR_LIFT, PAVEMENT),
  pad(2376, 2522, 18006, 18314, 0.2, GRASS),
  // The four corners of the loop, so that the way round on foot is paved all along.
  pad(2338, 2369, 18296, 18364, 0.2, PAVEMENT),
  pad(2529, 2560, 18300, 18364, 0.2, PAVEMENT),
  pad(2529, 2560, 17956, 18060, 0.2, PAVEMENT),
  pad(2338, 2369, 17956, 18024, 0.2, PAVEMENT),
  // To the door of the tower.
  pad(2560, 2600, 18327, 18333, 0.2, PAVEMENT),
  // Where the planes stand.
  pad(2180, 2338, 17880, 18078, APRON_LIFT, CONCRETE),
  pad(2180, 2338, 18242, 18440, APRON_LIFT, CONCRETE),
  pad(2180, 2700, 18412, 18640, APRON_LIFT, CONCRETE),
  pad(2180, 2700, 17680, 17908, APRON_LIFT, CONCRETE),
  pad(2600, 2860, 17680, 18640, APRON_LIFT, CONCRETE),
]);

const AIRFIELD = Object.freeze({ minX: 2150, maxX: 4320, minZ: 16860, maxZ: 19290 });
const onStrip = Object.freeze([...RUNWAYS, ...TAXIWAYS]);

function isOn(s: Strip, x: number, z: number): boolean {
  const long = Math.hypot(s.bx - s.ax, s.bz - s.az);
  const dx = (s.bx - s.ax) / long;
  const dz = (s.bz - s.az) / long;
  const along = (x - s.ax) * dx + (z - s.az) * dz;
  return along >= 0 && along <= long && Math.abs((x - s.ax) * dz - (z - s.az) * dx) <= s.half;
}

/** What is laid over the ground here. The same object every time for the same piece. */
export function padAt(x: number, z: number): { readonly lift: number } | null {
  if (x < AIRFIELD.minX || x > AIRFIELD.maxX || z < AIRFIELD.minZ || z > AIRFIELD.maxZ) return null;
  for (const piece of PADS) {
    if (x >= piece.minX && x <= piece.maxX && z >= piece.minZ && z <= piece.maxZ) return piece;
  }
  for (const piece of onStrip) if (isOn(piece, x, z)) return piece;
  return null;
}

/** Nothing of the town's is built past here. */
export function isAirport(x: number, z: number): boolean {
  return x > 1880 && z > 16150 && z < 20000;
}

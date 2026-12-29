/**
 * The village on Pier 39 as numbers, on the axes of the pier: its houses, the walks along their
 * first floors, the two bridges between those and the stairs up. Nought is the planks.
 */

import { DECK, isWithin, type Rect, type Spot2 } from './wharf-plan.js';

/** How high the upper walks are, and how much of a step up nobody notices. */
export const UPPER_Y = 4;
const STEP_UP = 0.75;

/** Walls of a house, by the way they look on the axes of the pier. */
export const SIDE = Object.freeze({ east: 0, west: 1, land: 2, sea: 3 });

export interface House {
  readonly at: Rect;
  /** Up to the gutter. */
  readonly high: number;
  readonly walls: number;
  readonly roof: number;
  /** The walls with shops along the planks, and those with a second row over them. */
  readonly shops: readonly number[];
  readonly upper?: readonly number[];
  /** A restaurant, with long windows all round on the ground and blinds of this colour. */
  readonly dines?: number;
}

export const HOUSES: readonly House[] = Object.freeze([
  { at: [8, 22, 27, 37], high: 4.6, walls: 0xd9c9a6, roof: 0x6f7b80, shops: [2, 0] },
  { at: [-14, 38, 15, 70], high: 8.4, walls: 0xe9e4d6, roof: 0x5f6f78, shops: [0, 2] },
  { at: [-29, 71, -8, 90], high: 7.8, walls: 0xe2bf66, roof: 0x74797a, shops: [2, 0, 3] },
  { at: [-19, 96, -2, 120], high: 7.6, walls: 0xb9c8c6, roof: 0x5d6468, shops: [0, 3] },
  { at: [-19, 125, 1, 145], high: 8, walls: 0xf1ede2, roof: 0x7a6f63, shops: [0], upper: [0] },
  { at: [-19, 148, 0, 175], high: 9.4, walls: 0x9fb2bd, roof: 0x55606a, shops: [0], upper: [0] },
  { at: [-19, 181, 4, 203], high: 8, walls: 0xe7c97c, roof: 0x6d7476, shops: [0], upper: [0] },
  { at: [-22, 208, -8, 224], high: 5, walls: 0xc77b5c, roof: 0x5c5a56, shops: [0, 2] },
  { at: [-18, 230, 2, 254], high: 7.6, walls: 0xe9e4d6, roof: 0x6b7880, shops: [0] },
  { at: [-26, 264, 11, 292], high: 8.2, walls: 0xf1ede2, roof: 0x4e5a60, shops: [0, 2] },
  { at: [-54, 22, -34.4, 68], high: 9.8, walls: 0xcfd6d4, roof: 0x6b6a66, shops: [1, 2] },
  { at: [-47, 98, -34.4, 153], high: 8, walls: 0xe4d2ac, roof: 0x6f665c, shops: [1], upper: [1] },
  { at: [-43, 160, -34.4, 184], high: 8, walls: 0xb7c4b1, roof: 0x5b666b, shops: [1], upper: [1] },
  { at: [-58, 196, -34.4, 230], high: 8, walls: 0xeeeadf, roof: 0x7a6a5b, shops: [1], upper: [1] },
  { at: [-57, 261, -42, 276], high: 5, walls: 0xd98f5d, roof: 0x5f6a6e, shops: [1, 3] },
  { at: [-84, 256, -60, 296], high: 9.6, walls: 0xdfe3df, roof: 0x5a6469, shops: [1, 3, 0] },
] as const);

/** The big box with fish on it beside the entrance. */
export const AQUARIUM: Rect = Object.freeze([-86, -8, -58, 40] as const);

/** Both upper walks, and what joins them. */
export const WALK_W: Rect = Object.freeze([-21.4, 125, -19, 203] as const);
export const WALK_E: Rect = Object.freeze([-34.4, 100, -32, 230] as const);
export const BRIDGES: readonly Rect[] = Object.freeze([
  [-32, 126, -21.4, 129],
  [-32, 188, -21.4, 191],
] as const);

export interface Stairs {
  readonly x0: number;
  readonly x1: number;
  /** Where they begin and where they are up. */
  readonly z0: number;
  readonly z1: number;
  /** Where the landing ends that leads onto the walk. */
  readonly landing: number;
}
export const STAIRS: readonly Stairs[] = Object.freeze([
  { x0: -23.2, x1: -21.4, z0: 132, z1: 140, landing: 141.6 },
  { x0: -32, x1: -30.2, z0: 197, z1: 205, landing: 206.6 },
]);
export const STEPS = 20;

const isIn = ([x0, z0, x1, z1]: Rect, x: number, z: number): boolean =>
  x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** Height over the planks of a flight of stairs, or null beside it. */
function stairsAt(x: number, z: number): number | null {
  for (const one of STAIRS) {
    if (x < one.x0 || x > one.x1 || z < one.z0 || z > one.landing) continue;
    return UPPER_Y * Math.min(1, (z - one.z0) / (one.z1 - one.z0));
  }
  return null;
}

/** What is under somebody's feet on the pier, whose feet are at `feetY`. Null is water. */
export function pierFloor(x: number, z: number, feetY: number): number | null {
  const reach = feetY + STEP_UP;
  if (
    reach >= UPPER_Y &&
    (isIn(WALK_W, x, z) || isIn(WALK_E, x, z) || BRIDGES.some((one) => isIn(one, x, z)))
  )
    return UPPER_Y;
  const steps = stairsAt(x, z);
  if (steps !== null && steps <= reach) return steps;
  return isWithin(DECK, x, z) ? 0 : null;
}

/** A railing on the upper floor. */
export type Rail = readonly [from: Spot2, to: Spot2];
export const UPPER_RAILS: readonly Rail[] = Object.freeze([
  [
    [-21.4, 125],
    [-21.4, 126],
  ],
  [
    [-21.4, 129],
    [-21.4, 140],
  ],
  [
    [-21.4, 141.6],
    [-21.4, 188],
  ],
  [
    [-21.4, 191],
    [-21.4, 203],
  ],
  [
    [-21.4, 125],
    [-19, 125],
  ],
  [
    [-21.4, 203],
    [-19, 203],
  ],
  [
    [-32, 100],
    [-32, 126],
  ],
  [
    [-32, 129],
    [-32, 188],
  ],
  [
    [-32, 191],
    [-32, 205],
  ],
  [
    [-32, 206.6],
    [-32, 230],
  ],
  [
    [-34.4, 100],
    [-32, 100],
  ],
  [
    [-34.4, 230],
    [-32, 230],
  ],
  [
    [-32, 126],
    [-21.4, 126],
  ],
  [
    [-32, 129],
    [-21.4, 129],
  ],
  [
    [-32, 188],
    [-21.4, 188],
  ],
  [
    [-32, 191],
    [-21.4, 191],
  ],
  // Round the landings.
  [
    [-23.2, 140],
    [-23.2, 141.6],
  ],
  [
    [-23.2, 141.6],
    [-21.4, 141.6],
  ],
  [
    [-30.2, 205],
    [-30.2, 206.6],
  ],
  [
    [-32, 206.6],
    [-30.2, 206.6],
  ],
] as const);
/** The upper walks have no rail between two houses on their far side unless there is one here. */
export const GAP_RAILS: readonly Rail[] = Object.freeze([
  [
    [-19, 145],
    [-19, 148],
  ],
  [
    [-19, 175],
    [-19, 181],
  ],
  [
    [-34.4, 153],
    [-34.4, 160],
  ],
  [
    [-34.4, 184],
    [-34.4, 196],
  ],
] as const);

/** The gate everybody has their picture taken in front of. */
export const GATE = Object.freeze({ x: -24.2, z: 34, half: 8.4 });
/** Where the jugglers are, looking towards the land. */
export const STAGE = Object.freeze({ x: -34, z: 302, r: 6 });
/** Where everybody hangs over the railing, and which way: the floats are out there. */
export const LOOKOUT = Object.freeze({ x: 18.6, from: 248, to: 288 });

/**
 * Where the world ends: in haze, and on nobody's face.
 *
 * The air thickens over the last stretch of it and one goes on walking, driving and flying in it, only
 * that the steps get one less and less far. Nobody is turned round, and nobody's view is touched: these
 * are the rules for that, and there is not a word about headings to be given back in them.
 *
 * The Mission of the story is two rectangles in its own metres, the baked blocks and the district laid
 * beside them, and its bank is painted by `render/edge-fog.ts`. The full city has several in the
 * metres of the game, and its haze is in `bay/fog.ts`.
 */

import { FOOT_Z } from '../outer/ground.js';

export interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The baked blocks. They run a little further than this, for something to stand under the fog. */
const BLOCKS: Bounds = Object.freeze({ minX: -498, maxX: 248, minZ: 1252, maxZ: 1998 });
/** Dolores, Valencia and what lies between: `./place.ts`, less the last of its ground. */
const DISTRICT: Bounds = Object.freeze({ minX: -946, maxX: -34, minZ: 1924, maxZ: 2992 });
export const WORLD_PARTS: readonly Bounds[] = Object.freeze([BLOCKS, DISTRICT]);
/**
 * The full city ends in water on three sides, long before the far shores: up close those are only
 * painted (`bay/far-land.ts`). The first part stops short of Oakland, the second of Alcatraz and
 * Treasure Island, and the third is the west, out over the ocean as far as the headlands of Marin and
 * south to the last of the land that is built there.
 */
export const CITY_PARTS: readonly Bounds[] = Object.freeze([
  Object.freeze({ minX: -3027, maxX: 6600, minZ: -2700, maxZ: 22_400 }),
  Object.freeze({ minX: -3027, maxX: 3800, minZ: -4800, maxZ: 22_400 }),
  Object.freeze({ minX: -9250, maxX: 0, minZ: -4420, maxZ: FOOT_Z - 25 }),
  // The Golden Gate: the bridge, as far as the fog on the headland, and the water round it.
  Object.freeze({ minX: -5900, maxX: -2900, minZ: -5560, maxZ: -2880 }),
  // The Bay Bridge: as far as the island it lands on, whose far shore lies in the haze already.
  Object.freeze({ minX: 2700, maxX: 5560, minZ: -4260, maxZ: -1500 }),
]);

/** How deep the bank is, from the first of it to nothing at all. */
export const BANK_M = 44;
/** As far as anybody gets. */
const STOP_M = 2;
/**
 * How fast one can still get away from the middle of things, in metres a second for every metre that
 * is left. A walker notices nothing until the last few metres, whoever flies is slowed from farther
 * off, and nobody ever arrives: there is no wall to run into.
 */
const PACE_PER_S = 0.25;
/** Nobody goes this far in one step. Whoever did was put there. */
const LEAP_M = 12;

interface Spot {
  readonly x: number;
  readonly z: number;
}

const depthIn = (part: Bounds, x: number, z: number): number =>
  Math.min(x - part.minX, part.maxX - x, z - part.minZ, part.maxZ - z);

function partAt(x: number, z: number, parts: readonly Bounds[]): Bounds {
  let best = parts[0] ?? BLOCKS;
  for (const part of parts) if (depthIn(part, x, z) > depthIn(best, x, z)) best = part;
  return best;
}

/** Metres to the edge of the world, less than nothing beyond it. */
export function insideM(x: number, z: number): number {
  return depthIn(partAt(x, z, WORLD_PARTS), x, z);
}

/** How thick the air is round somebody who is this far in, `0`–`1`. */
export function bankAt(x: number, z: number): number {
  const t = Math.min(1, Math.max(0, 1 - insideM(x, z) / BANK_M));
  return t * t * (3 - 2 * t);
}

/** As far out as anybody gets, whatever carried them there. */
export function keptInside(at: Spot, parts = WORLD_PARTS): Spot {
  const part = partAt(at.x, at.z, parts);
  if (depthIn(part, at.x, at.z) >= STOP_M) return at;
  return {
    x: Math.min(part.maxX - STOP_M, Math.max(part.minX + STOP_M, at.x)),
    z: Math.min(part.maxZ - STOP_M, Math.max(part.minZ + STOP_M, at.z)),
  };
}

/** Metres to the end of the world straight along one axis. Where two parts meet nothing ends. */
function roomM(at: Spot, dx: number, dz: number, parts: readonly Bounds[]): number {
  let most = 0;
  for (const part of parts) {
    if (depthIn(part, at.x, at.z) < 0) continue;
    const along = dx > 0 ? part.maxX - at.x : dx < 0 ? at.x - part.minX : Infinity;
    const across = dz > 0 ? part.maxZ - at.z : dz < 0 ? at.z - part.minZ : Infinity;
    most = Math.max(most, Math.min(along, across));
  }
  return Math.max(0, most - STOP_M);
}

/** Where a step really ends. Along the edge and back in it is as long as ever. */
export function easedStep(from: Spot, to: Spot, deltaS: number, parts = WORLD_PARTS): Spot {
  const inside = keptInside(from, parts);
  const step = (by: number, room: number): number =>
    Math.sign(by) * Math.min(Math.abs(by), room * PACE_PER_S * deltaS);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.hypot(dx, dz) > LEAP_M) return keptInside(to, parts);
  const x = inside.x + step(dx, roomM(inside, dx, 0, parts));
  const z = inside.z + step(dz, roomM({ x, z: inside.z }, 0, dz, parts));
  // Not a hair's breadth of difference for whoever is nowhere near it.
  return Math.abs(x - to.x) < 1e-9 && Math.abs(z - to.z) < 1e-9 ? to : { x, z };
}

/** How fast something on wheels can still go there. It slows down as if in thick air. */
export function easedSpeed(
  at: Spot & { readonly headingRad: number; readonly speedMps: number },
  parts = WORLD_PARTS,
): number {
  const vx = Math.sin(at.headingRad) * at.speedMps;
  const vz = Math.cos(at.headingRad) * at.speedMps;
  const inside = keptInside(at, parts);
  const share = (speed: number, room: number): number =>
    Math.abs(speed) < 1e-6 ? 1 : Math.min(1, (room * PACE_PER_S) / Math.abs(speed));
  return (
    at.speedMps *
    Math.min(share(vx, roomM(inside, vx, 0, parts)), share(vz, roomM(inside, 0, vz, parts)))
  );
}

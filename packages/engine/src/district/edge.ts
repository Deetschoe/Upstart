/**
 * Where the Mission of the story ends: in fog, and on nobody's face.
 *
 * The world is two rectangles, the baked blocks and the district laid beside them. Fog thickens
 * over the last stretch of either (`render/edge-fog.ts` paints it), and whoever keeps going is
 * brought round by it, so that the way on and the way back turn out to be the same way.
 *
 * All of it is in the Mission's own metres.
 */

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
 * The full city ends in water on three sides, and somebody who flies or wades out over it comes
 * round while the far shores are still far: up close they are only painted (`bay/far-land.ts`). The
 * first part stops short of Oakland, the second of Alcatraz and Treasure Island, and the third is
 * the west, out over the ocean as far as the headlands of Marin, which ends in the south in the bank
 * `bay/fog.ts` lays over the hills behind the Sunset.
 */
export const CITY_PARTS: readonly Bounds[] = Object.freeze([
  Object.freeze({ minX: -3027, maxX: 6600, minZ: -2700, maxZ: 22_400 }),
  Object.freeze({ minX: -3027, maxX: 3800, minZ: -4800, maxZ: 22_400 }),
  Object.freeze({ minX: -9250, maxX: 0, minZ: -4420, maxZ: 2330 }),
  // The Golden Gate: the bridge, as far as the fog on the headland, and the water round it.
  Object.freeze({ minX: -5900, maxX: -2900, minZ: -5560, maxZ: -2880 }),
]);

/** How deep the bank is, from the first of it to nothing at all. */
export const BANK_M = 44;
/** Where it starts to bring people round. A car needs more room to turn in than a walker. */
const TURN_M = 13;
const CAR_TURN_M = 24;
/** As far as anybody gets. */
const STOP_M = 2;
const TURN_RAD_PER_S = 2.6;
/** This close to facing the way back is facing it. */
const FACING_RAD = 0.3;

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

/** Which way is back in, as a heading, or `null` well inside. A corner is left along its middle. */
export function wayBack(x: number, z: number, withinM: number, parts = WORLD_PARTS): number | null {
  const part = partAt(x, z, parts);
  const lean = (metres: number): number => Math.max(0, withinM - metres);
  const dx = lean(x - part.minX) - lean(part.maxX - x);
  const dz = lean(z - part.minZ) - lean(part.maxZ - z);
  return dx === 0 && dz === 0 ? null : Math.atan2(dx, dz);
}

export interface Turned {
  readonly x: number;
  readonly z: number;
  /** How much further round they face now. */
  readonly turnRad: number;
}

/** As far out as anybody gets, whatever carried them there. */
export function keptInside(
  at: { readonly x: number; readonly z: number },
  parts = WORLD_PARTS,
): {
  readonly x: number;
  readonly z: number;
} {
  const part = partAt(at.x, at.z, parts);
  if (depthIn(part, at.x, at.z) >= STOP_M) return at;
  return {
    x: Math.min(part.maxX - STOP_M, Math.max(part.minX + STOP_M, at.x)),
    z: Math.min(part.maxZ - STOP_M, Math.max(part.minZ + STOP_M, at.z)),
  };
}

const wrapped = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * One step of being brought round: nothing well inside or on the way in, and more the further out.
 * `null` where there is nothing to do.
 */
export function turnedBack(
  x: number,
  z: number,
  headingRad: number,
  deltaS: number,
  wheels: boolean,
  parts = WORLD_PARTS,
): Turned | null {
  const within = wheels ? CAR_TURN_M : TURN_M;
  const back = wayBack(x, z, within, parts);
  if (back === null) return null;
  const part = partAt(x, z, parts);
  const share = Math.min(1, (within - depthIn(part, x, z)) / (within - STOP_M));
  const off = wrapped(back - headingRad);
  // Whoever faces inwards already is on their way, and is left alone. Nobody is let go sooner:
  // halfway round in a street is with their nose against a house.
  const need = Math.max(0, (Math.abs(off) - FACING_RAD) / FACING_RAD);
  const step = Math.min(
    Math.abs(off),
    TURN_RAD_PER_S * deltaS * (0.25 + share) * Math.min(1, need),
  );
  return {
    ...keptInside({ x, z }, parts),
    turnRad: Math.sign(off || 1) * step,
  };
}

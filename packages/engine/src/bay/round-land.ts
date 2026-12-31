/**
 * What the map knows of the land round the game: where it ends, and where one can go in it.
 *
 * The shapes are the real ones (`./map-data.ts`), packed as small steps from corner to corner.
 */

import { EAST_COAST, SOUTH_COAST_Z, WEST_COAST } from '../airport/land.js';
import { bayLanding } from '../freeway/bay-landing.js';
import { BAY_BOX, FOOT_Z, MODEL_BOX, OUTER_BOX } from '../outer/ground.js';
import { bytesOf } from './relief.js';
import { ROUND_SHAPES, ROUND_STEP_M } from './map-data.js';

/** As `scripts/bay-round.mjs` writes them. A `ring` is a hole in the water before it: an island. */
const KINDS = [
  'ring',
  'water',
  'park',
  'beach',
  'freeway',
  'road',
  'street',
  'pond',
  'ocean',
] as const;
export type RoundKind = (typeof KINDS)[number];

export interface RoundShape {
  readonly kind: RoundKind;
  /** `x, z, x, z`, in metres of the game. */
  readonly points: readonly number[];
}

export function readRound(packed = ROUND_SHAPES): readonly RoundShape[] {
  const bytes = bytesOf(packed);
  let at = 0;
  /** One whole number, small ones in one byte and either side of nothing. */
  const step = (): number => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at] ?? 0;
      at += 1;
      value |= (byte & 127) << shift;
      if (byte < 128) return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
    }
  };
  const shapes: RoundShape[] = [];
  while (at < bytes.length) {
    const kind = KINDS[step()] ?? 'street';
    const points: number[] = [];
    let [x, z] = [0, 0];
    for (let left = step(); left > 0; left -= 1) {
      x += step();
      z += step();
      points.push(x * ROUND_STEP_M, z * ROUND_STEP_M);
    }
    shapes.push({ kind, points });
  }
  return shapes;
}

/** How far in from the edge of the city there is something to stand on. */
const INSIDE_M = 45;
/** West of the land to the airport one is put down before the haze gets thick (`./fog.ts`). */
const WEST_EDGE_Z = FOOT_Z - 420;

type Coast = readonly (readonly [number, number])[];

const isSouth = ([, z]: readonly [number, number]): boolean => z > FOOT_Z && z < SOUTH_COAST_Z;

/**
 * The ground one can go to, but for the island in the bay, as a ring of `x, z`: the city from the
 * ocean to the Bay, and the land down to the airport. In the north, the east and the west it runs
 * over water, which is painted alike on both sides of it.
 */
export const REACH: readonly number[] = Object.freeze([
  OUTER_BOX.minX, OUTER_BOX.minZ, BAY_BOX.minX, OUTER_BOX.minZ, BAY_BOX.minX, BAY_BOX.maxZ,
  OUTER_BOX.maxX, BAY_BOX.maxZ, OUTER_BOX.maxX, FOOT_Z,
  coastAt(EAST_COAST, FOOT_Z), FOOT_Z, ...EAST_COAST.filter(isSouth).flat(),
  coastAt(EAST_COAST), SOUTH_COAST_Z, coastAt(WEST_COAST), SOUTH_COAST_Z,
  ...WEST_COAST.filter(isSouth).reverse().flat(),
  coastAt(WEST_COAST, FOOT_Z), FOOT_Z, OUTER_BOX.minX, FOOT_Z,
]); // prettier-ignore

/** The side of it where land goes on, along the south: there it fades out. */
export const REACH_FADES: readonly number[] = Object.freeze([
  -7340, FOOT_Z, coastAt(WEST_COAST, FOOT_Z), FOOT_Z,
  ...WEST_COAST.filter(isSouth).flat(),
  coastAt(WEST_COAST), SOUTH_COAST_Z, coastAt(EAST_COAST), SOUTH_COAST_Z,
]); // prettier-ignore

function coastAt(coast: Coast, z: number = SOUTH_COAST_Z): number {
  for (let i = 1; i < coast.length; i += 1) {
    const [from, to] = [coast[i - 1], coast[i]];
    if (from === undefined || to === undefined || z > to[1]) continue;
    return from[0] + ((to[0] - from[0]) * Math.max(0, z - from[1])) / (to[1] - from[1]);
  }
  return coast.at(-1)?.[0] ?? 0;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** The place itself, or the nearest one to it that can be gone to. */
export function reachableNear(x: number, z: number): { readonly x: number; readonly z: number } {
  const eastX = z < BAY_BOX.maxZ + INSIDE_M ? BAY_BOX.minX : OUTER_BOX.maxX;
  const inCity = {
    x: clamp(x, OUTER_BOX.minX + INSIDE_M, eastX - INSIDE_M),
    z: clamp(z, OUTER_BOX.minZ + INSIDE_M, x < MODEL_BOX.minX ? WEST_EDGE_Z : FOOT_Z),
  };
  const onIsland = bayLanding(inCity.x, inCity.z, () => false);
  if (onIsland !== null) return { x: onIsland.x, z: onIsland.z };
  if (z <= FOOT_Z) return inCity;
  const southZ = Math.min(z, SOUTH_COAST_Z - INSIDE_M);
  return {
    x: clamp(
      x,
      coastAt(WEST_COAST, southZ) + 2 * INSIDE_M,
      coastAt(EAST_COAST, southZ) - 2 * INSIDE_M,
    ),
    z: southZ,
  };
}

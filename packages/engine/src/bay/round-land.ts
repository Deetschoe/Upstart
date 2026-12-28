/**
 * What the map knows of the land round the game: where it ends, and where one can go in it.
 *
 * The shapes are the real ones (`./map-data.ts`), packed as small steps from corner to corner.
 */

import { EAST_COAST, SEAM_Z, SOUTH_COAST_Z, WEST_COAST } from '../airport/land.js';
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

/** The model of the city, and how far in from its edge there is something to stand on. */
const CITY = Object.freeze({ minX: -3031, maxX: 3733, minZ: -2957 });
const INSIDE_M = 45;

type Coast = readonly (readonly [number, number])[];

/** The ground one can go to, as a ring of `x, z`: the model, and the land down to the airport. */
export const REACH: readonly number[] = Object.freeze([
  CITY.minX, CITY.minZ, CITY.maxX, CITY.minZ, CITY.maxX, SEAM_Z,
  ...EAST_COAST.filter(([, z]) => z < SOUTH_COAST_Z).flat(),
  coastAt(EAST_COAST), SOUTH_COAST_Z, coastAt(WEST_COAST), SOUTH_COAST_Z,
  ...WEST_COAST.filter(([, z]) => z < SOUTH_COAST_Z).reverse().flat(),
  CITY.minX, SEAM_Z,
]); // prettier-ignore

/** The side of it where land goes on, down the west and along the south: there it fades out. */
export const REACH_FADES: readonly number[] = Object.freeze([
  CITY.minX, CITY.minZ, CITY.minX, SEAM_Z,
  ...WEST_COAST.filter(([, z]) => z > SEAM_Z && z < SOUTH_COAST_Z).flat(),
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
  const inCity = {
    x: clamp(x, CITY.minX + INSIDE_M, CITY.maxX - INSIDE_M),
    z: clamp(z, CITY.minZ + INSIDE_M, SEAM_Z),
  };
  if (z <= SEAM_Z) return inCity;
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

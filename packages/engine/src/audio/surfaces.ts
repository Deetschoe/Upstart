/** What is underfoot, and how often a foot comes down on it. */

import { AIRPORT_Y, inlandAt, WATER_Y } from '../airport/land.js';
import { FOOT_Z } from '../outer/ground.js';
import { isAirport } from '../airport/site.js';
import { inverseLerpClamped, clamp } from '../core/math.js';
import type { RoadLine, WorldKind } from '../runtime/world-layer.js';

export type StepCue =
  | 'stepTar'
  | 'stepPavement'
  | 'stepGrass'
  | 'stepWood'
  | 'stepMetal'
  | 'stepGravel'
  | 'stepSand'
  | 'stepTile'
  | 'wade';

/** From here a landing is a fall. A jump comes down at 6.2 m/s. */
export const LANDING_HARD_MPS = 9;

/** Room floors by the id the room gives itself. Anything else is tiled. */
const WOODEN: ReadonlySet<string> = new Set(['cafe', 'clothes-shop', 'home', 'home-stairs']);
/** Off the street this far up, you are on somebody's roof. */
const ROOF_M = 2.2;
/** Tar and gravel on the low ones, sheet metal on the towers. */
const HIGH_ROOF_M = 16;
/** Filbert Street, near enough. */
const STEEPEST = 0.35;
const BEACH_M = 70;
/** Further than this from any road there is no pavement either. */
const VERGE_M = 16;

/** The big greens, as circles inside them: Dolores Park, then seven on the city's hills. */
const PARKS: readonly {
  readonly world: WorldKind;
  readonly x: number;
  readonly z: number;
  readonly radiusM: number;
}[] = Object.freeze([
  { world: 'mission', x: -650, z: 2105, radiusM: 105 },
  { world: 'mission', x: -650, z: 2285, radiusM: 105 },
  { world: 'city', x: -661, z: 2063, radiusM: 105 },
  { world: 'city', x: -661, z: 2243, radiusM: 105 },
  { world: 'city', x: -2916, z: -1481, radiusM: 115 },
  { world: 'city', x: -1028, z: -2873, radiusM: 85 },
  { world: 'city', x: -540, z: -577, radiusM: 75 },
  { world: 'city', x: -1436, z: 271, radiusM: 70 },
  { world: 'city', x: -1996, z: 983, radiusM: 62 },
  { world: 'city', x: -2060, z: 1311, radiusM: 75 },
  { world: 'city', x: -1764, z: 1527, radiusM: 120 },
]);

export function inPark(world: WorldKind, x: number, z: number): boolean {
  return PARKS.some(
    (park) => park.world === world && Math.hypot(x - park.x, z - park.z) < park.radiusM,
  );
}

export interface Underfoot {
  readonly world: WorldKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The room's own name, or `null` out of doors. */
  readonly room: string | null;
  /** Street height here, below any roof. */
  readonly streetY: number;
  /** `null` where only {@link roadM} knows. */
  readonly isRoad: boolean | null;
  /** Metres from the edge of the nearest road, negative on it. `Infinity` for none about. */
  readonly roadM: number;
}

/** Lower than any street of the city, and what somebody stands on in the sea round it is lower. */
export const SEA_FEET_Y = -0.5;

export function surfaceUnder(at: Underfoot): StepCue {
  if (at.room !== null) return WOODEN.has(at.room) ? 'stepWood' : 'stepTile';
  const isSouth = at.world === 'city' && at.z > FOOT_Z;
  if (at.world === 'city' && at.y < (isSouth ? WATER_Y + 0.6 : SEA_FEET_Y)) return 'wade';
  const up = at.y - at.streetY;
  if (up > HIGH_ROOF_M) return 'stepMetal';
  if (up > ROOF_M) return 'stepGravel';
  if (at.isRoad === true || at.roadM <= 0) return 'stepTar';
  if (inPark(at.world, at.x, at.z)) return 'stepGrass';
  if (isSouth) {
    // Laid flat and paved from fence to fence.
    if (isAirport(at.x, at.z)) return 'stepTar';
    if (inlandAt(at.x, at.z) < BEACH_M && at.y < AIRPORT_Y + 4) return 'stepSand';
    if (at.roadM > VERGE_M) return 'stepGrass';
  }
  return 'stepPavement';
}

/** Metres from the edge of the nearest of these roads. */
export function roadDistanceM(roads: readonly RoadLine[], x: number, z: number): number {
  let nearest = Infinity;
  for (const road of roads) {
    const half = (road.lanesEachWay * road.laneWidthM) / (road.oneWay === true ? 2 : 1);
    let a = road.points[0];
    for (let i = 1; i < road.points.length; i += 1) {
      const b = road.points[i];
      if (a === undefined || b === undefined) break;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const long = dx * dx + dz * dz;
      const t = long === 0 ? 0 : clamp(((x - a.x) * dx + (z - a.z) * dz) / long, 0, 1);
      nearest = Math.min(nearest, Math.hypot(a.x + dx * t - x, a.z + dz * t - z) - half);
      a = b;
    }
  }
  return nearest;
}

export interface RoadNearby {
  readonly x: number;
  readonly z: number;
  readonly awayM: number;
}

/** Some road, where only "is this point road" can be answered, or `null` within 70 m. */
export function roadAround(
  isRoad: (x: number, z: number) => boolean | null,
  x: number,
  z: number,
): RoadNearby | null {
  if (isRoad(x, z) === true) return { x, z, awayM: 0 };
  for (const awayM of [4, 9, 16, 28, 45, 70]) {
    for (let way = 0; way < 8; way += 1) {
      const rad = (way * Math.PI) / 4;
      const atX = x + Math.sin(rad) * awayM;
      const atZ = z + Math.cos(rad) * awayM;
      if (isRoad(atX, atZ) === true) return { x: atX, z: atZ, awayM };
    }
  }
  return null;
}

/**
 * How high a roof somebody is on, where the ground under them already counts roofs: above the
 * nearest road by more than any street in town could climb on the way. `0` is not on one.
 */
export function roofM(y: number, roadY: number, awayM: number): number {
  const up = y - roadY;
  return up > ROOF_M + awayM * STEEPEST ? up : 0;
}

/** Metres between footfalls. Both the pace and the step get longer with speed. */
export function strideM(speedMps: number): number {
  return 0.46 + 0.21 * clamp(speedMps, 0, 8);
}

/** How hard a foot comes down: a walk is well under a sprint. */
export function stepStrength(speedMps: number): number {
  return 0.5 + 0.5 * inverseLerpClamped(1.2, 6.4, speedMps);
}

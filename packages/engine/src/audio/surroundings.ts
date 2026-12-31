/** What a place sounds like when nobody is doing anything: which loops, how loud, and what now and then. */

import { inlandAt } from '../airport/land.js';
import { FOOT_Z } from '../outer/ground.js';
import { clamp, inverseLerpClamped } from '../core/math.js';
import type { WorldKind } from '../runtime/world-layer.js';
import type { CueName } from './cues.js';
import { inPark } from './surfaces.js';

export const AMBIENT_LOOPS = [
  'ambTraffic',
  'ambWind',
  'ambBirds',
  'ambCrickets',
  'ambNight',
  'ambWater',
  'ambHarbour',
  'ambPark',
  'ambCafe',
  'ambTerminal',
  'ambShop',
] as const;
export type AmbientLoop = (typeof AMBIENT_LOOPS)[number];
export type AmbientMix = Record<AmbientLoop, number>;

/** Every other room but the airport's and City Hall is a café. */
const SHOPS: ReadonlySet<string> = new Set(['corner-store', 'clothes-shop', 'gus-market']);

export interface Place {
  readonly world: WorldKind;
  readonly x: number;
  readonly z: number;
  /** Above the street, for a roof or a flight. */
  readonly upM: number;
  readonly room: string | null;
  readonly isNight: boolean;
  /** As `surfaces.ts`: metres from the edge of the nearest road. */
  readonly roadM: number;
}

type Line = readonly (readonly [x: number, z: number])[];

/** The north shore, the piers and the bay, from the Golden Gate round to the old docks. */
const WATERFRONT: Line = Object.freeze([
  [-7336, FOOT_Z],
  [-7470, 7250],
  [-7630, 6430],
  [-7785, 5112],
  [-7907, 4012],
  [-8080, 2500],
  [-8240, 200],
  [-7590, -1040],
  [-6500, -900],
  [-5700, -1750],
  [-5150, -3250],
  [-3600, -2700],
  [160, -3180],
  [860, -3260],
  [2280, -1790],
  [2660, 90],
  [2950, 1600],
  [3150, 3500],
  [4300, 3950],
  [4500, 4500],
  [4850, 5110],
  [5290, 5330],
  [5450, 5650],
  [5370, 5850],
  [4950, 6170],
  [4950, 6350],
  [5290, 6700],
  [5390, 6980],
  [5180, 7300],
  // In round the back of the shipyard, and out again to the point.
  [4800, 7230],
  [3920, 6680],
  [3520, 6230],
  [3090, 6130],
  [3190, 6500],
  [3780, 6980],
  [3450, 7500],
  [3970, 7800],
  [3130, FOOT_Z],
] as const);
/** Up from Market Street and over the hill to the wharf. */
const CABLE_CARS: Line = Object.freeze([
  [1020, -550],
  [710, -2990],
] as const);

function awayFromM(line: Line, x: number, z: number): number {
  let nearest = Infinity;
  let a = line[0];
  for (const b of line.slice(1)) {
    if (a === undefined) break;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
    a = b;
  }
  return nearest;
}

/** Metres to the nearest salt water, or `Infinity` in the Mission, which has none. */
export function shoreM(world: WorldKind, x: number, z: number): number {
  if (world === 'mission') return Infinity;
  return z > FOOT_Z ? Math.max(0, inlandAt(x, z)) : awayFromM(WATERFRONT, x, z);
}

export function cableCarM(world: WorldKind, x: number, z: number): number {
  return world === 'mission' ? Infinity : awayFromM(CABLE_CARS, x, z);
}

/** Written into `out`, every loop, `0`–`1`. */
export function mixAmbience(place: Place, out: AmbientMix): void {
  for (const name of AMBIENT_LOOPS) out[name] = 0;
  if (place.room !== null) {
    if (place.room === 'airport') out.ambTerminal = 1;
    // The same murmur of a very big room, further off.
    else if (place.room === 'city-hall') out.ambTerminal = 0.5;
    else if (SHOPS.has(place.room)) out.ambShop = 1;
    else out.ambCafe = 1;
    return;
  }
  const { world, x, z, upM, isNight } = place;
  // The street falls away below you, and what is left is air.
  const street = 1 - inverseLerpClamped(8, 90, upM);
  const shore = shoreM(world, x, z);
  const byWater = 1 - inverseLerpClamped(30, 260, shore);
  const offRoad = inverseLerpClamped(4, 60, place.roadM);
  const isParkland = inPark(world, x, z) || offRoad === 1;

  out.ambTraffic = street * (isNight ? 0.45 : 1) * (1 - 0.8 * offRoad);
  out.ambWind = clamp(0.15 + inverseLerpClamped(6, 60, upM) * 0.85 + byWater * 0.3, 0, 1);
  out.ambWater = street * (1 - inverseLerpClamped(10, 150, shore));
  // Masts and chains belong to the piers, not to the beach south of town.
  out.ambHarbour = z < FOOT_Z ? street * byWater : 0;
  if (isNight) {
    out.ambNight = street * 0.8;
    out.ambCrickets = street * (0.2 + 0.8 * offRoad);
  } else {
    out.ambPark = isParkland ? street : 0;
    out.ambBirds = street * (0.35 + 0.65 * offRoad);
  }
}

export interface Passing {
  readonly name: CueName;
  /** Metres off, in whatever direction chance decides. */
  readonly awayM: number;
  readonly strength?: number;
}

/** Something nearby that is not there to be seen, or `null` for nothing this time. */
export function whatPasses(place: Place, random: () => number): Passing | null {
  if (place.room !== null) {
    if (SHOPS.has(place.room) || place.room === 'city-hall') return null;
    if (place.room !== 'airport') return { name: 'crockery', awayM: 4 + random() * 4 };
    return random() < 0.4
      ? { name: 'announce', awayM: 0 }
      : { name: 'suitcase', awayM: 6 + random() * 8 };
  }
  if (place.upM > 40) return null;
  const likely: Passing[] = [];
  const shore = shoreM(place.world, place.x, place.z);
  const cars = cableCarM(place.world, place.x, place.z);
  if (cars < 220)
    likely.push(
      { name: 'cableCarBell', awayM: 20 + cars },
      { name: 'cableCarBell', awayM: 20 + cars },
    );
  if (shore < 600 || place.isNight) {
    likely.push({ name: 'foghorn', awayM: Math.min(520, 120 + (shore < 600 ? shore : 400)) });
  }
  if (place.roadM < 30) {
    likely.push({ name: 'skateboard', awayM: 18 + random() * 20 });
    likely.push({ name: 'windChime', awayM: 12 + random() * 20 });
    // Four streets over, and only just.
    likely.push({ name: 'cableCarBell', awayM: 170 });
  }
  if (!place.isNight) {
    likely.push({ name: 'birdCall', awayM: 14 + random() * 25 });
    likely.push({ name: 'birdCall', awayM: 14 + random() * 25 });
    if (place.roadM < 30) likely.push({ name: 'worksite', awayM: 35 + random() * 25 });
  }
  return likely[Math.min(likely.length - 1, Math.floor(random() * likely.length))] ?? null;
}

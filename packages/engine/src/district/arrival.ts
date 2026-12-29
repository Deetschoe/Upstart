/**
 * Where somebody is stood in the streets of the south Mission, after a death or because they asked
 * for the nearest street. The city's own search reads the model, which ends north of here, and
 * would send them to the last street in it.
 */

import type { SurfaceProbe } from '../gameplay/trash-site.js';
import type { RoadLine } from '../runtime/world-layer.js';
import { pushOut, type Blocker } from '../world/blockers.js';
import { streetSpot } from '../world/spawn.js';

import { baysBeside } from './bays.js';

export interface Stood {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** Somewhere to begin, and which way to look, for whoever has thought about it. */
export interface Start {
  readonly x: number;
  readonly z: number;
  readonly headingRad?: number;
}

/** How far across the street the kerb is looked for, and how finely. */
const KERB_REACH_M = 8;
const KERB_STEP_M = 0.25;
/** From the kerb to the middle of a parked car, and half of one with room to spare. */
const CAR_IN_M = 1.2;
const CAR_HALF_WIDTH_M = 1;
/** Along the street from the player: beside them, or a car's length up or down. */
const CAR_ALONG_M = [2.5, -2.5, 6, -6] as const;
const CAR_CORNERS_M = [-1.9, 0, 1.9] as const;
/** On Valencia the car goes into a painted space, and this far along the street for one. */
const BAY_REACH_M = 9;

/** A body with air round it, and how far from the middle of a road its pavement can be. */
const BODY_M = 0.6;
const PAVEMENT_REACH_M = 14;
const DIRECTIONS = 32;

/** Out of the traffic: the nearest free pavement to somebody left in the carriageway. */
function offRoad(
  at: { readonly x: number; readonly z: number },
  blockers: readonly Blocker[],
  surfaceAt: SurfaceProbe,
): { readonly x: number; readonly z: number } {
  if (surfaceAt(at.x, at.z) !== 'road') return at;
  for (let away = 1; away <= PAVEMENT_REACH_M; away += 0.5) {
    for (let turn = 0; turn < DIRECTIONS; turn += 1) {
      const angle = (turn / DIRECTIONS) * Math.PI * 2;
      const x = at.x + Math.sin(angle) * away;
      const z = at.z + Math.cos(angle) * away;
      if (surfaceAt(x, z) !== 'pavement') continue;
      if (blockers.every((blocker) => pushOut(x, z, BODY_M, blocker) === null)) return { x, z };
    }
  }
  return at;
}

/** The way the nearest road runs. */
function headingBeside(roads: readonly RoadLine[], x: number, z: number): number {
  let nearest = Infinity;
  let headingRad = 0;
  for (const { points } of roads) {
    for (let n = 1; n < points.length; n += 1) {
      const from = points[n - 1];
      const to = points[n];
      if (from === undefined || to === undefined) continue;
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const along = ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1);
      const t = Math.min(1, Math.max(0, along));
      const away = Math.hypot(from.x + dx * t - x, from.z + dz * t - z);
      if (away < nearest) {
        nearest = away;
        headingRad = Math.atan2(dx, dz);
      }
    }
  }
  return headingRad;
}

/**
 * A car at the kerb beside somebody, pointing as near as the street allows to where they look, or
 * `null` where there is no kerb in reach with room at it.
 */
export function kerbBeside(
  at: Stood,
  roads: readonly RoadLine[],
  blockers: readonly Blocker[],
  surfaceAt: SurfaceProbe,
): Stood | null {
  const street = headingBeside(roads, at.x, at.z);
  const headingRad = Math.cos(street - at.headingRad) < 0 ? street + Math.PI : street;
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  const spot = (across: number, along: number): { x: number; z: number } => ({
    x: at.x + cos * across + sin * along,
    z: at.z - sin * across + cos * along,
  });
  const hasRoom = (x: number, z: number): boolean =>
    CAR_CORNERS_M.every((nose) => {
      const p = { x: x + sin * nose, z: z + cos * nose };
      return (
        surfaceAt(p.x, p.z) === 'road' &&
        blockers.every((blocker) => pushOut(p.x, p.z, CAR_HALF_WIDTH_M, blocker) === null)
      );
    });
  const bay = baysBeside(at.x, at.z, BAY_REACH_M).find(({ x, z }) => hasRoom(x, z));
  if (bay !== undefined) return { x: bay.x, z: bay.z, headingRad: bay.headingRad };
  for (const side of [1, -1]) {
    for (const along of CAR_ALONG_M) {
      let kerb = 0;
      const isRoad = (): boolean => {
        const p = spot(side * kerb, along);
        return surfaceAt(p.x, p.z) === 'road';
      };
      while (kerb < KERB_REACH_M && !isRoad()) kerb += KERB_STEP_M;
      if (kerb === 0 || kerb >= KERB_REACH_M) continue;
      const { x, z } = spot(side * (kerb + CAR_IN_M), along);
      if (hasRoom(x, z)) return { x, z, headingRad };
    }
  }
  return null;
}

/**
 * The nearest pavement, looking along it, and a car at its kerb where there is room for one. A
 * place that says which way to look was chosen by somebody, and is left alone while it is free.
 */
export function besideStreet(
  at: Start,
  roads: readonly RoadLine[],
  blockers: readonly Blocker[],
  surfaceAt: SurfaceProbe,
): { readonly player: Stood; readonly car: Stood | null } {
  const isFree =
    surfaceAt(at.x, at.z) === 'pavement' &&
    blockers.every((blocker) => pushOut(at.x, at.z, BODY_M, blocker) === null);
  let player: Stood;
  if (at.headingRad !== undefined && isFree) {
    player = { x: at.x, z: at.z, headingRad: at.headingRad };
  } else {
    const { x, z } = offRoad(streetSpot(at, blockers, surfaceAt), blockers, surfaceAt);
    player = { x, z, headingRad: headingBeside(roads, x, z) };
  }
  return { player, car: kerbBeside(player, roads, blockers, surfaceAt) };
}

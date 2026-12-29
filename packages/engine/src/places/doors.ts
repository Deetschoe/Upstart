/** Every door that can be walked through, in one list: the three story shops and the cafés. */

import { PLACE_SITES, type SiteId } from '../gameplay/place-sites.js';
import type { WorldKind } from '../runtime/world-layer.js';
import { CAFE_DOORS } from './cafe-doors.js';
import { CAFE_SLOTS, hasPlan, type CafeId } from './cafe-registry.js';
import { EATERIES, type EateryId } from './eateries.js';

export type PlaceId = SiteId | CafeId | EateryId;

/** The foot of the wall in the middle of a door, facing out of it. Forward is `(sin θ, cos θ)`. */
export interface WallFoot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

export interface Door extends WallFoot {
  readonly id: PlaceId;
  readonly name: string;
  readonly world: WorldKind;
  /** Where the prompt to go in is measured from. */
  readonly stand: { readonly x: number; readonly z: number };
}

/**
 * Where the drawn wall is not the baked one. The café's building is one of the modelled fronts of
 * 16th, which stands 1.4 m nearer the street than its footprint and not quite square to it.
 */
const DRAWN_WALL: Partial<Record<SiteId, { readonly wallM: number; readonly headingRad: number }>> =
  Object.freeze({ cafe: Object.freeze({ wallM: 0.7, headingRad: -3.065 }) });

/** From the wall out to where somebody using the door stands. */
export const STAND_M = 1.35;

/**
 * How far out from a wall in the city the ground is laid by the front that hangs there. The city
 * is walked on by a grid of two-metre squares, each as high as the highest thing in it, so the
 * last step up to any wall is a square with the roof in it. `place-cafes.mjs` knows the number.
 */
export const DOORSTEP_M = 2.3;

/** A point beside a door: metres along the wall, and metres out from it. */
export function beside(foot: WallFoot, alongM: number, outM: number): { x: number; z: number } {
  const [sin, cos] = [Math.sin(foot.headingRad), Math.cos(foot.headingRad)];
  return { x: foot.x + cos * alongM + sin * outM, z: foot.z - sin * alongM + cos * outM };
}

/** The other way round: where a point is, seen from a door. */
export function fromDoor(foot: WallFoot, x: number, z: number): { along: number; out: number } {
  const [sin, cos] = [Math.sin(foot.headingRad), Math.cos(foot.headingRad)];
  const [dx, dz] = [x - foot.x, z - foot.z];
  return { along: dx * cos - dz * sin, out: dx * sin + dz * cos };
}

function shopDoor(id: SiteId, name: string): Door {
  const site = PLACE_SITES[id];
  const { headingRad, wallM } = DRAWN_WALL[id] ?? site;
  return Object.freeze({
    id,
    name,
    world: 'mission',
    x: site.x - Math.sin(headingRad) * wallM,
    z: site.z - Math.cos(headingRad) * wallM,
    headingRad,
    stand: Object.freeze({ x: site.x, z: site.z }),
  });
}

/** Cafés without a plan file, or without a wall to hang on, are not in it. */
export const DOORS: readonly Door[] = Object.freeze([
  shopDoor('cafe', 'Cold Start'),
  shopDoor('corner-store', 'Runway Market'),
  shopDoor('clothes-shop', 'Down Round'),
  ...CAFE_SLOTS.flatMap(({ id, name, world }) => {
    const foot = id === 'cafe' || !hasPlan(id) ? undefined : CAFE_DOORS[id];
    if (foot === undefined) return [];
    const stand = Object.freeze(beside(foot, 0, STAND_M));
    return [Object.freeze({ id, name, world, ...foot, stand })];
  }),
  ...EATERIES.map(({ id, name, foot }) =>
    Object.freeze({
      id,
      name,
      world: 'city' as const,
      ...foot,
      stand: Object.freeze(beside(foot, 0, STAND_M)),
    }),
  ),
]);

const byId = new Map(DOORS.map((door) => [door.id, door]));

export function doorOf(id: PlaceId): Door {
  const door = byId.get(id);
  if (door === undefined) throw new Error(`There is no door called ${id}.`);
  return door;
}

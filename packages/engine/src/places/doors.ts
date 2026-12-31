/** Every door that can be walked through, in one list: the story shops, the sushi, the cafés. */

import { KITCHEN_DOOR, KITCHEN_NAME } from '../bikekitchen/site.js';
import { PLACE_SITES, type SiteId } from '../gameplay/place-sites.js';
import { GUS_DOOR } from '../gus/site.js';
import { SUSHI_DOOR } from '../home/site.js';
import type { WorldKind } from '../runtime/world-layer.js';
import { CAFE_DOORS } from './cafe-doors.js';
import { CAFE_SLOTS, hasPlan, type CafeId } from './cafe-registry.js';
import { EATERIES, type EateryId } from './eateries.js';
import { RESTAURANTS, type RestaurantId } from './eateries/restaurants.js';
import { beside, type WallFoot } from './wall-foot.js';

export { beside, fromDoor, type WallFoot } from './wall-foot.js';

export type PlaceId =
  SiteId | CafeId | EateryId | RestaurantId | 'raw-data' | 'gus-market' | 'bike-kitchen';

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
  Object.freeze({
    id: 'raw-data',
    name: 'Raw Data',
    world: 'city',
    ...SUSHI_DOOR,
    stand: Object.freeze(beside(SUSHI_DOOR, 0, STAND_M)),
  }),
  Object.freeze({
    id: 'gus-market',
    name: "Gus's Community Market",
    world: 'city',
    ...GUS_DOOR,
    stand: Object.freeze(beside(GUS_DOOR, 0, STAND_M)),
  }),
  Object.freeze({
    id: 'bike-kitchen',
    name: KITCHEN_NAME,
    world: 'city',
    ...KITCHEN_DOOR,
    stand: Object.freeze(beside(KITCHEN_DOOR, 0, STAND_M)),
  }),
  ...CAFE_SLOTS.flatMap(({ id, name, world }) => {
    const foot = id === 'cafe' || !hasPlan(id) ? undefined : CAFE_DOORS[id];
    if (foot === undefined) return [];
    const stand = Object.freeze(beside(foot, 0, STAND_M));
    return [Object.freeze({ id, name, world, ...foot, stand })];
  }),
  ...[...EATERIES, ...RESTAURANTS].map(({ id, name, foot }) =>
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

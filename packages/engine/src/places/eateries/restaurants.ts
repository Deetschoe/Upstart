/**
 * The restaurants there are.
 *
 * One is made of two things: a line in `slots/`, which is its name and its neighbourhood, and a
 * file `kitchens/<id>.ts` (Chinatown's are in `chinatown/kitchens/`), which is everything else
 * and is fetched when the player comes near. The door comes from
 * `node scripts/places/place-eateries.mjs`. Without its file or its door a restaurant is not
 * there: no front, no pin.
 */

import type { WallFoot } from '../wall-foot.js';
import type { CafePlan } from '../cafe-plan.js';
import type { Restaurant } from './restaurant.js';
import { CHINATOWN_DOORS } from './slots/chinatown.doors.js';
import { CHINATOWN_SLOTS } from './slots/chinatown.js';
import { CITY_DOORS } from './slots/city.doors.js';
import { CITY_SLOTS } from './slots/city.js';
import type { Slot } from './slots/slot.js';

export const RESTAURANT_SLOTS = Object.freeze([...CITY_SLOTS, ...CHINATOWN_SLOTS]);
export type RestaurantId = (typeof RESTAURANT_SLOTS)[number]['id'];

const KITCHENS = import.meta.glob<{ readonly RESTAURANT: Restaurant }>([
  './kitchens/*.ts',
  '../../chinatown/kitchens/*.ts',
]);
const byId = new Map(
  Object.entries(KITCHENS).map(([path, load]) => [/([^/]+)\.ts$/.exec(path)?.[1] ?? '', load]),
);

const FEET: Readonly<Record<string, WallFoot | undefined>> = { ...CITY_DOORS, ...CHINATOWN_DOORS };

export interface RestaurantDoor {
  readonly id: RestaurantId;
  readonly name: string;
  readonly foot: WallFoot;
}

export const RESTAURANTS: readonly RestaurantDoor[] = Object.freeze(
  RESTAURANT_SLOTS.flatMap(({ id, name }) => {
    const foot = FEET[id];
    return foot === undefined || !byId.has(id) ? [] : [Object.freeze({ id, name, foot })];
  }),
);

export const slotOf = (id: string): Slot | undefined =>
  RESTAURANT_SLOTS.find((each) => each.id === id);
export const isRestaurant = (id: string): id is RestaurantId => slotOf(id) !== undefined;

export async function loadRestaurant(id: RestaurantId): Promise<CafePlan | null> {
  const [load, one] = [byId.get(id), slotOf(id)];
  if (load === undefined || one === undefined) return null;
  const [{ RESTAURANT }, { planOf }] = await Promise.all([load(), import('./restaurant.js')]);
  return planOf(RESTAURANT, one);
}

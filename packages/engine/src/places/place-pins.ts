/** The doors as the map shows them. */

import type { WorldKind } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import { DOORS, type PlaceId } from './doors.js';
import { isEatery } from './eateries.js';
import { slotOf } from './eateries/restaurants.js';

const SHOPS: ReadonlySet<PlaceId> = new Set([
  'corner-store',
  'clothes-shop',
  'raw-data',
  'gus-market',
]);

/** Not told to anybody: `bikekitchen/kitchen-layer.ts` pins it for whoever has been there. */
const isSecret = (id: PlaceId): boolean => id === 'bike-kitchen';

const pinsIn = (world: WorldKind): readonly MapPin[] =>
  Object.freeze(
    DOORS.filter(({ id, world: its }) => its === world && !isSecret(id)).map(
      ({ id, name, stand, headingRad }) => {
        const slot = slotOf(id);
        const isFood = slot !== undefined || isEatery(id);
        const kind = SHOPS.has(id) ? 'shop' : isFood ? 'food' : 'cafe';
        const at = { id, name, kind, x: stand.x, z: stand.z, headingRad } as const;
        return Object.freeze(slot === undefined ? at : { ...at, note: slot.cooks });
      },
    ),
  );

/** Kept, because the map is told every frame. */
export const PLACE_PINS: Readonly<Record<WorldKind, readonly MapPin[]>> = Object.freeze({
  mission: pinsIn('mission'),
  city: pinsIn('city'),
});

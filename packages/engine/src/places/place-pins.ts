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

const pinsIn = (world: WorldKind): readonly MapPin[] =>
  Object.freeze(
    DOORS.filter((door) => door.world === world).map(({ id, name, stand, headingRad }) => {
      const kind = SHOPS.has(id)
        ? 'shop'
        : slotOf(id) !== undefined || isEatery(id)
          ? 'food'
          : 'cafe';
      const note = slotOf(id)?.cooks;
      const at = { id, name, kind, x: stand.x, z: stand.z, headingRad } as const;
      return Object.freeze(note === undefined ? at : { ...at, note });
    }),
  );

/** Kept, because the map is told every frame. */
export const PLACE_PINS: Readonly<Record<WorldKind, readonly MapPin[]>> = Object.freeze({
  mission: pinsIn('mission'),
  city: pinsIn('city'),
});

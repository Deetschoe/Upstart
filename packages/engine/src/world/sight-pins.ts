/** The parks, the well-known buildings and the airport, as the map shows them. City only. */

import { mapArt } from '../airport/map-art.js';
import type { MapPin } from '../ui/map-pins.js';
import { LANDMARKS, PARKS } from './sf-sights.js';

/** A park begins at its first tree, and a tower is seen from the other side of the street. */
const PARK_NEAR_M = 25;
const LANDMARK_NEAR_M = 45;
const AIRPORT_NEAR_M = 25;

export const SIGHT_PINS: readonly MapPin[] = Object.freeze([
  ...PARKS.map(({ id, name, x, z, stand, sign }) =>
    Object.freeze({
      id: `park ${id}`,
      name,
      kind: 'park' as const,
      x,
      z,
      stand,
      nearM: PARK_NEAR_M,
      ...(sign && { sign }),
    }),
  ),
  ...LANDMARKS.map(({ id, name, x, z, stand, sign }) =>
    Object.freeze({
      id: `landmark ${id}`,
      name,
      kind: 'landmark' as const,
      x,
      z,
      stand,
      nearM: LANDMARK_NEAR_M,
      ...(sign && { sign }),
    }),
  ),
  Object.freeze({
    id: 'airport',
    name: 'SFO Airport',
    kind: 'airport' as const,
    ...mapArt().airport,
    nearM: AIRPORT_NEAR_M,
  }),
]);

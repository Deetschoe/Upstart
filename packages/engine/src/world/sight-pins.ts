/** The parks, the well-known buildings and the airport, as the map shows them. City only. */

import { mapArt } from '../airport/map-art.js';
import { VIEW_TURN } from '../district/park-plan.js';
import { PARK, toWorld } from '../district/plan.js';
import { AREAS } from '../outer/areas/index.js';
import { ALL_PARKS } from '../outer/parks.js';
import { SOUTH_PLACES } from '../south/south-plan.js';
import type { MapPin } from '../ui/map-pins.js';
import { LANDMARKS } from './sf-sights.js';

/** A park begins at its first tree, and a tower is seen from the other side of the street. */
const PARK_NEAR_M = 25;
const LANDMARK_NEAR_M = 45;
const AIRPORT_NEAR_M = 25;

/** Laid by code past the model's edge, so it is not among the parks that are held against the model. */
function doloresPark(): MapPin {
  const [x, z] = toWorld((PARK.minU + PARK.maxU) / 2, (PARK.minV + PARK.maxV) / 2);
  // At the top of the walk along Church, with the lawns and the towers in front.
  const [standX, standZ] = toWorld(-573, 366);
  return Object.freeze({
    id: 'park dolores',
    name: 'Dolores Park',
    kind: 'park' as const,
    x,
    z,
    stand: Object.freeze({ x: standX, z: standZ, headingRad: VIEW_TURN }),
    nearM: PARK_NEAR_M,
  });
}

/**
 * On the northern shore, which is not in the city's model either: the numbers are those of
 * `wharf/wharf-plan.ts`, which comes with the place itself, and the test holds them against it.
 */
const WATERFRONT: readonly MapPin[] = Object.freeze([
  Object.freeze({
    id: 'landmark wharf',
    name: 'Pier 39',
    kind: 'landmark' as const,
    sign: 'seaLion' as const,
    x: 774.8,
    z: -3450.1,
    // Under the big letters, with the shops ahead.
    stand: Object.freeze({ x: 818.1, z: -3314.8, headingRad: -2.8 }),
    nearM: 60,
  }),
  Object.freeze({
    id: 'landmark fishermans-wharf',
    name: "Fisherman's Wharf",
    kind: 'landmark' as const,
    sign: 'shipWheel' as const,
    x: 303,
    z: -3281,
    // Before the ship's wheel, with the crab stands behind it.
    stand: Object.freeze({ x: 308, z: -3271.6, headingRad: -2.66 }),
    nearM: LANDMARK_NEAR_M,
  }),
]);

export const SIGHT_PINS: readonly MapPin[] = Object.freeze([
  ...ALL_PARKS.map(({ id, name, x, z, stand, sign }) =>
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
  doloresPark(),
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
  ...WATERFRONT,
  ...SOUTH_PLACES.map((place) =>
    Object.freeze({
      ...place,
      id: `landmark ${place.id}`,
      kind: 'landmark' as const,
      nearM: LANDMARK_NEAR_M,
    }),
  ),
  ...Object.values(AREAS).flatMap(({ places }) =>
    places.map((place) =>
      Object.freeze({
        ...place,
        id: `landmark ${place.id ?? place.name}`,
        kind: 'landmark' as const,
        nearM: LANDMARK_NEAR_M,
      }),
    ),
  ),
  Object.freeze({
    id: 'airport',
    name: 'SFO Airport',
    kind: 'airport' as const,
    ...mapArt().airport,
    nearM: AIRPORT_NEAR_M,
  }),
]);

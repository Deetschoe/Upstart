/** The parks, the well-known buildings and the airport, as the map shows them. City only. */

import { mapArt } from '../airport/map-art.js';
import { VIEW_TURN } from '../district/park-plan.js';
import { PARK, toWorld } from '../district/plan.js';
import { EAST_PLACES } from '../eastside/east-plan.js';
import { AREA_PLACES } from '../outer/areas/places.js';
import { ALL_PARKS } from '../outer/parks.js';
import { SOUTH_PLACES } from '../south/south-plan.js';
import { WEST_PLACES } from '../west/west-plan.js';
import type { MapPin, SightSign } from '../ui/map-pins.js';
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
    stand: Object.freeze({ x: 306, z: -3275.4, headingRad: -2.66 }),
    nearM: LANDMARK_NEAR_M,
  }),
]);

/** One of them: its middle, and the place in front of it that shows it best. */
function northern(
  id: string,
  name: string,
  sign: SightSign,
  [x, z]: readonly [x: number, z: number],
  [standX, standZ, headingRad]: readonly [x: number, z: number, headingRad: number],
  also?: readonly string[],
): MapPin {
  return Object.freeze({
    id: `landmark ${id}`,
    name,
    kind: 'landmark' as const,
    sign,
    x,
    z,
    stand: Object.freeze({ x: standX, z: standZ, headingRad }),
    nearM: LANDMARK_NEAR_M,
    ...(also && { also }),
  });
}

/** Where to come out for the places of `squares/north` and two houses of their neighbourhood. */
const NORTH_PLACES: readonly MapPin[] = Object.freeze([
  northern(
    'japantown-peace',
    'Japantown Peace Plaza',
    'pagoda',
    [-940, -688],
    [-933.5, -727.5, -0.163],
  ),
  northern(
    'powell-turntable',
    'Powell Street Turntable',
    'shipWheel',
    [1009, -649],
    [1012, -634.5, -2.94],
    ['Cable car'],
  ),
  northern(
    'chinatown',
    'Chinatown',
    'portal',
    [1192.3, -1316.5],
    [1187, -1291.4, 2.93],
    ['Dragon Gate', 'Grant Avenue', 'Chinatown Gate'],
  ),
  northern('lombard-bends', 'Lombard Street', 'twist', [32, -2585], [116.5, -2604.5, -1.35]),
  northern('fog-bridge', 'Exploratorium', 'wave', [1850, -2541], [1833, -2511, 2.64]),
  northern('redwood-park', 'Redwood Park', 'leaf', [1488, -1820], [1478.5, -1853, 0.28]),
  northern('lyon-steps', 'Lyon Street Steps', 'portal', [-2410, -1636], [-2400.7, -1560.5, -3.02]),
  northern('filbert-steps', 'Filbert Steps', 'leaf', [1340, -2584], [1394.5, -2589.4, -1.6]),
  northern('sfmoma', 'SFMOMA', 'drum', [1611, -778], [1566, -738, 2.36]),
  northern('fairmont', 'Fairmont Hotel', 'column', [803, -1511], [732, -1500.5, 1.57]),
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
  ...NORTH_PLACES,
  ...[...SOUTH_PLACES, ...EAST_PLACES, ...WEST_PLACES].map((place) =>
    Object.freeze({
      ...place,
      id: `landmark ${place.id}`,
      kind: 'landmark' as const,
      nearM: LANDMARK_NEAR_M,
    }),
  ),
  ...AREA_PLACES.map((place) =>
    Object.freeze({
      ...place,
      id: `landmark ${place.id ?? place.name}`,
      kind: 'landmark' as const,
      nearM: LANDMARK_NEAR_M,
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

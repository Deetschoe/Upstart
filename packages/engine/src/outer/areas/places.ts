/**
 * The names the areas give the map. The game downloads this file and not the areas: their outlines
 * are for the bake.
 */

import { placeAt, SPAN, WALK_START } from '../../bridge/bridge-plan.js';
import { CLIFF_HOUSE, LABYRINTH, VIEWER } from '../../coast/coast-plan.js';
import { CURVED_PIER, FOUNDERS_DOOR, HANGARS, ORGAN, PORT, SHIP_PIER, WARMING_HUT } from '../../northshore/shore-plan.js'; // prettier-ignore
import { PARK_PLACES } from '../../park/park-plan.js';
import type { SightSign } from '../../ui/map-pins.js';
import type { OuterPlace } from './area.js';

const place = (
  name: string,
  sign: SightSign,
  [x, z]: readonly [number, number],
  [standX, standZ, headingRad]: readonly [number, number, number],
  id?: string,
): OuterPlace =>
  Object.freeze({
    name,
    sign,
    x,
    z,
    stand: Object.freeze({ x: standX, z: standZ, headingRad }),
    ...(id !== undefined && { id }),
  });

const [s, c] = [Math.sin(PORT.yawRad), Math.cos(PORT.yawRad)];
/** From the axes of the port to the city. */
const port = (x: number, z: number): readonly [number, number] => [
  PORT.x + x * c + z * s,
  PORT.z - x * s + z * c,
];
const [hangar] = HANGARS;

export const NORTH_SHORE: readonly OuterPlace[] = Object.freeze([
  place(
    'Fort Mason Center',
    'portHouse',
    port(-14, 20),
    [...port(20, -70), PORT.yawRad],
    'fort-mason',
  ),
  place('Founders, Inc.', 'wrench', port(FOUNDERS_DOOR.x, FOUNDERS_DOOR.z), [
    ...port(FOUNDERS_DOOR.x - 9, FOUNDERS_DOOR.z - 2),
    PORT.yawRad + Math.PI / 2,
  ]),
  place('Aquatic Park', 'swim', CURVED_PIER[5] ?? [0, 0], [-432, -3075, 2.8]),
  place(
    'Hyde Street Pier',
    'tallShip',
    SHIP_PIER[3] ?? [0, 0],
    [-141, -3312, -2.45],
    'aquatic-park',
  ),
  place('Wave Organ', 'horn', [ORGAN.x, ORGAN.z], [-1846, -3307, -2.98], 'marina'),
  place('The Hangar', 'hangar', [hangar.x, hangar.z], [-4352, -3010, -1.6], 'crissy-field'),
  place('Warming Hut', 'mug', [WARMING_HUT.x, WARMING_HUT.z], [-4524, -3255, -2.7]),
]);

const [towerX, towerZ] = placeAt(SPAN.south, 0);

export const BRIDGE_PLACES: readonly OuterPlace[] = Object.freeze([
  // The pin is where the south tower stands, and one arrives at the head of the walk.
  Object.freeze({ name: 'Golden Gate Bridge', x: towerX, z: towerZ, stand: WALK_START }),
]);

const { body } = CLIFF_HOUSE;

export const COAST_PLACES: readonly OuterPlace[] = Object.freeze([
  Object.freeze({
    name: 'Sutro Baths',
    sign: 'glassHall' as const,
    x: -8322,
    z: -130,
    stand: { x: VIEWER.x + 1.4, z: VIEWER.z + 0.6, headingRad: VIEWER.headingRad },
  }),
  Object.freeze({
    name: 'Cliff House',
    sign: 'cliffHouse' as const,
    x: (body.x0 + body.x1) / 2,
    z: (body.z0 + body.z1) / 2,
    stand: { x: -8312, z: 52, headingRad: -2.2 },
  }),
  Object.freeze({
    name: 'Labyrinth',
    sign: 'labyrinth' as const,
    x: LABYRINTH.x,
    z: LABYRINTH.z,
    stand: { x: LABYRINTH.x + 6, z: LABYRINTH.z + 5.5, headingRad: -2.4 },
  }),
]);

/** In the order of `AREAS`. */
export const AREA_PLACES: readonly OuterPlace[] = Object.freeze([
  ...NORTH_SHORE,
  ...BRIDGE_PLACES,
  ...PARK_PLACES,
  ...COAST_PLACES,
]);

/** Fort Mason, Aquatic Park, the Marina and Crissy Field: `northshore/` builds them. */
import {
  CURVED_PIER,
  FOUNDERS_DOOR,
  HANGARS,
  NORTH_OWNS,
  ORGAN,
  PORT,
  SHIP_PIER,
  WARMING_HUT,
} from '../../northshore/shore-plan.js';
import type { SightSign } from '../../ui/map-pins.js';
import { NOTHING, type OuterArea, type OuterPlace } from './area.js';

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

export const FORTMASON: OuterArea = Object.freeze({
  ...NOTHING,
  ...NORTH_OWNS,
  places: Object.freeze([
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
  ]),
});

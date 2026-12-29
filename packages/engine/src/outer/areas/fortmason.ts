/** Fort Mason, Aquatic Park, the Marina and Crissy Field: `northshore/` builds them. */
import {
  CURVED_PIER,
  FOUNDERS_DOOR,
  HANGARS,
  NORTH_OWNS,
  ORGAN,
  PORT,
  SHIP_PIER,
} from '../../northshore/shore-plan.js';
import { NOTHING, type OuterArea, type OuterPlace } from './area.js';

const place = (
  name: string,
  [x, z]: readonly [number, number],
  [standX, standZ, headingRad]: readonly [number, number, number],
): OuterPlace =>
  Object.freeze({ name, x, z, stand: Object.freeze({ x: standX, z: standZ, headingRad }) });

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
    place('Fort Mason Center', port(-14, 20), [...port(20, -70), PORT.yawRad]),
    place('Founders, Inc.', port(FOUNDERS_DOOR.x, FOUNDERS_DOOR.z), [
      ...port(FOUNDERS_DOOR.x - 9, FOUNDERS_DOOR.z - 2),
      PORT.yawRad + Math.PI / 2,
    ]),
    place('Aquatic Park', CURVED_PIER[5] ?? [0, 0], [-330, -3098, -2.6]),
    place('Hyde Street Pier', SHIP_PIER[3] ?? [0, 0], [-141, -3312, -2.45]),
    place('Wave Organ', [ORGAN.x, ORGAN.z], [-1880, -3307, 2]),
    place('The Hangar', [hangar?.x ?? 0, hangar?.z ?? 0], [-4352, -3010, -1.6]),
  ]),
});

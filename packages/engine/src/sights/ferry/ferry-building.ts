/** The ferry building: a door from the street, one to the water, and the market hall between. */

import type { SightDoor, Sight, SightHost } from '../scene.js';
import { FERRY_ART, paintFerry } from './ferry-art.js';
import { ferryHall } from './ferry-hall.js';
import { DECK_Y, ferryPier } from './ferry-pier.js';
import { NAVE } from './ferry-plan.js';

/** The middle of the building, and which way its long side runs, as in `sf-landmarks.ts`. */
const PLAN = Object.freeze({ x: 2261.5, z: -1853.1, turnRad: (-54 * Math.PI) / 180 });
const [SIN, COS] = [Math.sin(PLAN.turnRad), Math.cos(PLAN.turnRad)];
const HALL_Y = -400;

/** From metres along the building and across it, towards the water, to the world. */
const ferryAt = (along: number, across: number): { x: number; z: number } => ({
  x: PLAN.x + along * COS - across * SIN,
  z: PLAN.z - along * SIN - across * COS,
});
/** The way out over the water. */
const TO_WATER_RAD = Math.atan2(-SIN, -COS);

export function ferryBuilding(sight: SightHost): Sight {
  const front = ferryAt(1.6, -28.72);
  const back = ferryAt(1.6, 28.62);
  const hall = { x: front.x, y: HALL_Y, z: front.z };
  const looks = {
    name: 'the Ferry Building',
    hex: 0x17495c,
    sign: FERRY_ART.name,
    mark: FERRY_ART.mark,
    view: FERRY_ART.view,
  };
  const doors: readonly SightDoor[] = [
    {
      ...looks,
      ...front,
      headingRad: TO_WATER_RAD - Math.PI,
      way: {
        hall: 'market',
        to: { x: hall.x, z: hall.z + 1, headingRad: 0, lookRad: 0 },
        y: HALL_Y,
      },
    },
    {
      ...looks,
      ...back,
      headingRad: TO_WATER_RAD,
      groundY: DECK_Y,
      way: {
        hall: 'market',
        to: { x: hall.x, z: hall.z + NAVE.deep - 1, headingRad: Math.PI, lookRad: Math.PI },
        y: HALL_Y,
      },
    },
  ];
  return {
    doors,
    paint: () => paintFerry(sight.picture),
    yard: () => ferryPier(sight, { x: PLAN.x, z: PLAN.z, yawRad: TO_WATER_RAD }),
    halls: { market: (night) => ferryHall(sight, hall, night) },
  };
}

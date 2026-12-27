/** Where a Waymore will take you, and what that costs. */

import type { Destination, WorldFrame } from '../runtime/world-layer.js';

export interface Fare {
  readonly id: string;
  readonly label: string;
  /** As the end of "Waymore to ...". */
  readonly name: string;
  readonly line: string;
  readonly dollars: number;
  /** Where the door opens. Left out for somewhere in the other world. */
  readonly at?: { readonly x: number; readonly z: number; readonly headingRad: number };
  readonly travel?: Destination;
}

const MISSION_FARES: readonly Fare[] = Object.freeze([
  {
    id: 'cafe',
    label: 'The café',
    name: 'the café',
    line: 'On Valencia, by 16th.',
    dollars: 9,
    // On the pavement and facing the front, which stands from z = 1604 on.
    at: { x: -205, z: 1601.2, headingRad: 0 },
  },
  {
    id: 'home',
    label: 'Home',
    name: 'your corner',
    line: 'Your corner of 16th.',
    dollars: 7,
    at: { x: -221.5, z: 1602, headingRad: 0 },
  },
  {
    id: 'party',
    label: 'The party lot',
    name: 'the lot',
    line: 'The empty lot off Valencia.',
    dollars: 8,
    at: { x: -90, z: 1676, headingRad: 0 },
  },
  {
    id: 'airport',
    label: 'SFO',
    name: 'SFO',
    line: 'San Francisco International Airport.',
    dollars: 38,
    travel: 'airport',
  },
]);

/** The way back out of the Mission for somebody who began in the whole city. */
const WHOLE_CITY: Fare = Object.freeze({
  id: 'city',
  label: 'The whole city',
  name: 'the rest of San Francisco',
  line: 'The whole city',
  dollars: 34,
  travel: 'city',
});

const CITY_FARES: readonly Fare[] = Object.freeze([
  {
    id: 'mission',
    label: 'The Mission',
    name: 'the Mission',
    line: '16th and Valencia.',
    dollars: 34,
    travel: 'mission',
  },
  {
    id: 'airport',
    label: 'SFO',
    name: 'SFO',
    line: 'San Francisco International Airport.',
    dollars: 38,
    travel: 'airport',
  },
]);

/** Closer than this there is nothing to drive. */
const ALREADY_THERE_M = 22;
/** Past the end of the city it is all airport. */
const AIRPORT_Z = 15000;

export function faresFrom(
  world: WorldFrame['world'],
  x: number,
  z: number,
  isFreeRoam = false,
): readonly Fare[] {
  const inMission = isFreeRoam ? [WHOLE_CITY, ...MISSION_FARES] : MISSION_FARES;
  // From the airport the city itself is somewhere to go. From inside it, it is not.
  const inCity = isFreeRoam && z >= AIRPORT_Z ? [WHOLE_CITY, ...CITY_FARES] : CITY_FARES;
  const fares = world === 'mission' ? inMission : inCity;
  return fares.filter(({ at, travel }) =>
    at === undefined
      ? travel !== 'airport' || z < AIRPORT_Z
      : Math.hypot(at.x - x, at.z - z) > ALREADY_THERE_M,
  );
}

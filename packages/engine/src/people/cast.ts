/** Everybody with a name, in one list. */

import { CAREER } from './cast-career.js';
import { CITY_HALL_PEOPLE } from './cast-city-hall.js';
import type { PersonId } from './cast-ids.js';
import { COUNTERS } from './cast-counters.js';
import { NEIGHBOURS } from './cast-neighbours.js';
import { OFFICE_HANDS } from './cast-offices.js';
import { SCENE } from './cast-scene.js';
import type { Person } from './person.js';

export const CAST: readonly Person[] = Object.freeze([
  ...NEIGHBOURS,
  ...SCENE,
  ...COUNTERS,
  ...CAREER,
  ...CITY_HALL_PEOPLE,
  ...OFFICE_HANDS,
]);

const BY_ID: ReadonlyMap<PersonId, Person> = new Map(CAST.map((person) => [person.id, person]));

export function personById(id: PersonId): Person {
  const person = BY_ID.get(id);
  if (person === undefined) throw new Error(`nobody in the cast is called ${id}`);
  return person;
}

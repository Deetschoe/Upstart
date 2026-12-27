/** Who is at the airport, where, and what they have to say about it. */

import type { StagedPerson } from '../runtime/world-layer.js';
import type { PersonId } from '../people/cast-ids.js';

import { worldX, worldZ } from './hall-plan.js';
import { FLOOR_Y } from './site.js';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

function person(
  id: PersonId,
  a: number,
  b: number,
  headingRad: number,
  says: readonly string[],
  seated = false,
): StagedPerson {
  return Object.freeze({
    id,
    at: Object.freeze({ x: worldX(a), z: worldZ(b), headingRad }),
    y: FLOOR_Y,
    says: Object.freeze(says),
    seated,
  });
}

/** Staff stand well back from where the player stands, or talking would win over buying. */
export const CROWD: readonly StagedPerson[] = Object.freeze([
  person('ticketAgent', 32.6, -13, WEST, [
    'Karl Air. We will get you there when we can see it.',
    'Window or aisle? It is the same view.',
    'Checked bags are $40. Unchecked bags are how we got the new carpet.',
  ]),
  person('securityOfficer', 44.8, -3.4, WEST, [
    'Boarding pass. No, that is a parking ticket.',
    'Everybody goes in the shorter line. That is why it is the longer line.',
    'Did you pack this bag yourself? Did anybody help? Did they do it better?',
  ]),
  person('gateAgent', 82.8, -8, WEST, [
    'We are now boarding group nine, in spirit.',
    'Please do not stand up yet. Please do not stand up. They have stood up.',
    'I have done this job eleven years. One of the planes left once.',
  ]),
  person('tourist', 17, 3.2, EAST, [
    'It says delayed. All of it says delayed. Is that a place?',
    'I packed shorts. For California. Look at me.',
  ]),
  person('newcomer', 8.2, 17.5, WEST, [
    'I moved here an hour ago. I have two co-founders already.',
    'Is it true the rent is a typo?',
  ], true),
  person('doomer', 25.1, 19.5, EAST, [
    'The runway is 11 months. The other kind too.',
    'I am not scared of flying. I am scared of the demo after.',
  ], true),
  person('investor', 20.5, 25.8, 0, [
    'I would lead the round on that pillow shop. If it opened.',
    'I love your energy. Let us circle back when we land. So, never.',
  ]),
  person('fogWatcher', 84, -14, EAST, [
    'There he is. Karl. Look at him go. Nowhere.',
    'Everybody else came for a flight. I came for the fog.',
  ]),
  person('optimist', 80, 6.5, WEST, [
    'It is lifting! No. That was my glasses.',
    'Six hours of delay is six hours of runway. Think about it.',
  ], true),
]); // prettier-ignore

export const NOBODY: readonly StagedPerson[] = Object.freeze([]);

/** Home on the map, on the phone and in the search. */

import { beside, STAND_M } from '../places/doors.js';
import type { MapPin } from '../ui/map-pins.js';
import { HOME_DOOR } from './site.js';

/** The id is the one it has always had, so a star somebody gave it long ago is still its star. */
export const HOME_PIN: MapPin = Object.freeze({
  id: 'career-home',
  name: 'Home',
  kind: 'home',
  headingRad: HOME_DOOR.headingRad,
  ...beside(HOME_DOOR, 0, STAND_M),
});

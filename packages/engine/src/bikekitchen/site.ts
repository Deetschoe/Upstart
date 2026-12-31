/**
 * Where the Bike Kitchen is: 650 Florida Street, a volunteer workshop since 2003.
 *
 * The real roll-up door is in the yard behind the building. In the city model that yard has no
 * way in, so the door and the sign hang on the same building's wall on Florida Street.
 */

import type { WallFoot } from '../places/wall-foot.js';

export const KITCHEN_NAME = 'Bike Kitchen';

export const KITCHEN_DOOR: WallFoot = Object.freeze({ x: 703.3, z: 1998, headingRad: 1.649 });

export const KITCHEN_FRONT_M = 8.6;

/** Where the free ones lean: metres along the wall from the door, and out from it. */
export const KITCHEN_RACK: readonly { readonly alongM: number; readonly outM: number }[] =
  Object.freeze([
    { alongM: 2.55, outM: 0.72 },
    { alongM: -2.55, outM: 0.72 },
  ]);

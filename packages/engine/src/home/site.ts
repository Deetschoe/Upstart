/**
 * Where the player lives: the doors in the front of the one house on Valencia Street that is
 * drawn by hand. Worked out from its lot, so that the house, its doors and its pin stay together
 * when the street is laid out again.
 */

import { lotsOf, toWorld, type Lot } from '../district/plan.js';
import { beside, type WallFoot } from '../places/wall-foot.js';

/** Metres along the front from its northern end, which is the left for whoever looks at it. */
export const FRONT = Object.freeze({
  shop: 3.22,
  shopWide: 6,
  /** The residents' own, narrow, and the keypad in the wall beside it. */
  door: 7.33,
  keypad: 8.13,
});

/** The keypad, from the residents' door and up from the doorstep. */
export const KEYPAD = Object.freeze({ along: FRONT.keypad - FRONT.door, y: 1.34, out: 0.4 });

function homeLot(): Lot {
  const lot = lotsOf().find(({ landmark }) => landmark === 'home');
  if (lot === undefined) throw new Error('Nobody has a home on Valencia Street.');
  return lot;
}

/** The foot of the wall so far along the front, facing the street. */
function footAt(along: number): WallFoot {
  const [south, north] = homeLot().corners;
  if (south === undefined || north === undefined) throw new Error('A house has four corners.');
  const [ax, az] = toWorld(south[0], south[1]);
  const [bx, bz] = toWorld(north[0], north[1]);
  const long = Math.hypot(bx - ax, bz - az);
  const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
  return Object.freeze({
    x: bx - dx * along,
    z: bz - dz * along,
    headingRad: Math.atan2(dz, -dx),
  });
}

export const HOME_DOOR: WallFoot = footAt(FRONT.door);
export const SUSHI_DOOR: WallFoot = footAt(FRONT.shop);

/**
 * On the pavement in front of the house and looking at it: the first picture has the shop, the
 * door and the keypad in it, and the camera is out over the street, clear of parklet and awning.
 */
const START_ALONG_M = -1.5;
const START_OUT_M = 3.1;
export const HOME_SPAWN = Object.freeze({
  ...beside(HOME_DOOR, START_ALONG_M, START_OUT_M),
  // Out of the wall is the way the door looks. A little past straight, or he hides the door.
  headingRad: HOME_DOOR.headingRad + Math.PI - 0.15,
});

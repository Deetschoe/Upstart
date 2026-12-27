/**
 * Where the doors are, for everybody who needs to agree on it: the shops that hang them and the
 * story that sends people through them.
 *
 * A pose is where somebody stands having just come out: on the pavement, facing the street, with
 * the door behind them. Read off the mission16th bake, on the south side of 16th between the
 * start and Valencia, so all three are passed on the first walk of the game.
 * `story-route.bake.test.ts` checks them again.
 */

export type SiteId = 'cafe' | 'corner-store' | 'clothes-shop';

export interface DoorPose {
  readonly x: number;
  readonly z: number;
  /** Out of the door and into the street. Forward is `(sin θ, cos θ)`. */
  readonly headingRad: number;
  /** From here straight back to the front wall. */
  readonly wallM: number;
}

export const PLACE_SITES: Readonly<Record<SiteId, DoorPose>> = Object.freeze({
  /** Corner building, 16th and Valencia. */
  cafe: Object.freeze({ x: -206, z: 1603.5, headingRad: -3.09, wallM: 2.1 }),
  /** Across Valencia from it. */
  'corner-store': Object.freeze({ x: -247, z: 1605.7, headingRad: -3.04, wallM: 2.3 }),
  /** Round the corner from the lane the game starts on. */
  'clothes-shop': Object.freeze({ x: -128, z: 1598.8, headingRad: -3.1, wallM: 1.9 }),
});

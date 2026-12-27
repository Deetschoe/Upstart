/**
 * Where people are put down, and what happens when that turns out to be indoors.
 *
 * The Mission used to start at the exact centre of its middle tile. That is inside a block of
 * flats, and it only worked because the building's collision box happened to spit people out
 * onto the lane. The start is a real piece of pavement now, and anybody who is still sent
 * indoors, as the relay does after a death, is walked out to the street rather than to whichever
 * wall is nearest, which as often as not is the one facing the back yards.
 */

import type { SurfaceProbe } from '../gameplay/trash-site.js';
import { pushOut, type Blocker } from './blockers.js';

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** On the lane's west pavement, looking down it at the parked car. */
export const MISSION_START: Spot & { readonly headingRad: number } = Object.freeze({
  x: -115.6,
  z: 1621.5,
  headingRad: 0.078,
});

/**
 * What the ring of multiplayer starts is drawn around: the middle of the lane beside
 * {@link MISSION_START}, because a five-metre ring round the pavement is half inside the wall.
 */
export const MISSION_RING_CENTRE: Spot = Object.freeze({ x: -110.7, z: 1618 });

/** A body, and enough air that it does not arrive touching the wall. */
const CLEARANCE_M = 0.6;
const SEARCH_STEP_M = 1;
const SEARCH_RADIUS_M = 35;
/** Close enough together at the far end of the search that no lane slips between them. */
const DIRECTIONS = 32;
/** How far back from the carriageway they may be stood, and in what steps that is felt out. */
const PAVEMENT_M = 3;
const PAVEMENT_STEP_M = 0.5;

/**
 * The pavement of the nearest street to `spot`, which may well be indoors.
 *
 * It looks for the carriageway and then steps back towards the spot. Being clear of walls and on
 * something grey proves nothing: the bake paints light wells and walled yards like the pavement,
 * and there is no way out of those.
 *
 * For a teleport, not for every frame. With no street in reach, or no tile to look at yet, the
 * spot is returned as it was and the ordinary collision does what it can.
 */
export function streetSpot(
  spot: Spot,
  blockers: readonly Blocker[],
  surfaceAt: SurfaceProbe,
): Spot {
  const isClear = (x: number, z: number, radiusM: number): boolean =>
    blockers.every((blocker) => pushOut(x, z, radiusM, blocker) === null);
  for (let radiusM = 0; radiusM <= SEARCH_RADIUS_M; radiusM += SEARCH_STEP_M) {
    for (let turn = 0; turn < DIRECTIONS; turn += 1) {
      const angle = (turn / DIRECTIONS) * Math.PI * 2;
      const outX = Math.sin(angle);
      const outZ = Math.cos(angle);
      const at = (awayM: number): Spot => ({ x: spot.x + outX * awayM, z: spot.z + outZ * awayM });
      let best = at(radiusM);
      if (!isClear(best.x, best.z, CLEARANCE_M) || surfaceAt(best.x, best.z) !== 'road') {
        continue;
      }
      for (
        let backM = PAVEMENT_STEP_M;
        backM <= Math.min(PAVEMENT_M, radiusM);
        backM += PAVEMENT_STEP_M
      ) {
        const closer = at(radiusM - backM);
        if (!isClear(closer.x, closer.z, CLEARANCE_M)) {
          break;
        }
        if (surfaceAt(closer.x, closer.z) === 'pavement') {
          best = closer;
        }
      }
      return best;
    }
  }
  return spot;
}

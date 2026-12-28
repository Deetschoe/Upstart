/**
 * Where the police think the player is, which is not where the player is.
 *
 * Everything that looks for somebody goes by this, cars that start again out of sight included:
 * if any of it went by the player's own position, hiding would be no use. Now and then somebody
 * rings them up, which is right about the neighbourhood and wrong about the street.
 */

import { WANTED } from './rules.js';

export const TIP_EVERY_S = 30;
/** Further off than they can see by day, or every call would be the end of hiding. */
export const TIP_NEAR_M = 110;
export const TIP_FAR_M = 190;

export interface Whereabouts {
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
}

export interface Belief {
  readonly known: Whereabouts;
  /**
   * @param isKnown Whether they know: somebody can see the player, or nobody can get away.
   * @returns Whether a call has just sent them somewhere else.
   */
  step(deltaS: number, isKnown: boolean, suspect: Whereabouts, sinceS: number): boolean;
}

export function createBelief(random: () => number): Belief {
  const known = { x: 0, z: 0, vx: 0, vz: 0 };
  let tipS = TIP_EVERY_S;
  return {
    known,
    step(deltaS, isKnown, { x, z, vx, vz }, sinceS): boolean {
      if (isKnown) {
        Object.assign(known, { x, z, vx, vz });
        tipS = TIP_EVERY_S;
        return false;
      }
      known.vx = 0;
      known.vz = 0;
      tipS -= deltaS;
      // Nobody rings once two minutes are over, or it would never end.
      if (tipS > 0 || sinceS > WANTED.leastS) return false;
      tipS = TIP_EVERY_S;
      const way = random() * Math.PI * 2;
      const offM = TIP_NEAR_M + random() * (TIP_FAR_M - TIP_NEAR_M);
      known.x = x + Math.sin(way) * offM;
      known.z = z + Math.cos(way) * offM;
      return true;
    },
  };
}

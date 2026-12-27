/** Who trusts the player, by person and by company. Both run from -5 to 10 and start at nothing. */

import { GOOD_SCORE, GREAT_SCORE } from './skills.js';

export const LOWEST_REPUTATION = -5;
export const HIGHEST_REPUTATION = 10;

/** Somebody who thinks this much of the player will say so to others. */
export const VOUCHES_AT = 8;
/** Where an invented company has had enough. A real one never gets here: see {@link afterShift}. */
export const LETS_GO_AT = -3;
/** What they think after letting somebody go: not much, but the door is open. */
export const SECOND_CHANCE = -1;

export type Standing = Readonly<Record<string, number>>;

export function standingWith(standing: Standing, id: string): number {
  return standing[id] ?? 0;
}

export function changed(standing: Standing, id: string, by: number): Standing {
  const next = Math.round(standingWith(standing, id) + by);
  return {
    ...standing,
    [id]: Math.min(HIGHEST_REPUTATION, Math.max(LOWEST_REPUTATION, next)),
  };
}

/** What a shift does to it. */
export function reputationFor(score: number, finished: boolean): number {
  if (!finished) return -2;
  if (score >= GREAT_SCORE) return 2;
  return score >= GOOD_SCORE ? 1 : -1;
}

/**
 * The company's opinion after a shift. Nobody falls out with a real company in this game, so
 * with one of those the worst there is is a blank page.
 */
export function afterShift(standing: Standing, id: string, by: number, real: boolean): Standing {
  const next = changed(standing, id, by);
  return real && standingWith(next, id) < 0 ? { ...next, [id]: 0 } : next;
}

/** Everything anybody thinks of the player, good opinions only: a name is made of those. */
export function reputationIn(standing: Standing): number {
  return Object.values(standing).reduce((sum, value) => sum + Math.max(0, value), 0);
}

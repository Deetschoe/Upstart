/**
 * Who comes to the party in the story, when, and where they stand.
 *
 * Rules only, so they can be tested without a renderer; `world/party.ts` puts them on screen.
 */

import type { CharacterLook } from '../character/look.js';
import type { PersonId } from '../people/cast-ids.js';
import { personById } from '../people/cast.js';
import type { Blocker } from '../world/blockers.js';
import type { StoryView } from './story.js';
import type { PartyStage, Spot } from './story-script.js';

/** Guests, lights and all, go once the player is this far off. The lot is out of sight by then. */
export const PARTY_LEAVE_M = 75;

/**
 * What of the party should be standing, given what is standing now.
 *
 * Only the chapter can start one: a finished story keeps the party it has and never makes a new
 * one, so walking away from the ending really is the end of it.
 */
export function partyStage(
  view: StoryView | null,
  standing: PartyStage | null,
  distanceM: number,
): PartyStage | null {
  if (view === null || !view.active) return null;
  if (view.finished) return standing !== null && distanceM < PARTY_LEAVE_M ? 'on' : null;
  return view.party ?? null;
}

export type DanceMove = 'wave' | 'pump' | 'groove' | 'clap' | 'shoulders';

export interface Guest {
  readonly id: PersonId;
  readonly name: string;
  readonly look: CharacterLook;
  /** From the middle of the lot, in metres. */
  readonly x: number;
  readonly z: number;
  readonly move: DanceMove;
  /** A share of a beat, so they dance to one song and not as one person. */
  readonly offBeat: number;
}

/** Everybody at the party is somebody from the street, in what they wear every day. */
function invited(id: PersonId, x: number, z: number, move: DanceMove, offBeat: number): Guest {
  const { name, look } = personById(id);
  return { id, name, look, x, z, move, offBeat };
}

/** One cell of the crowd's shared face texture each, so no more than `CROWD_CELLS`. */
export const GUESTS: readonly Guest[] = Object.freeze([
  invited('lupe', -3.5, -3.4, 'wave', 0),
  invited('gus', 4.7, 1.9, 'shoulders', 0.1),
  invited('optimist', -5.7, -0.3, 'pump', 0.06),
  invited('skater', -4.2, 3.7, 'groove', 0.5),
  invited('barista', -0.7, 5.6, 'clap', 0),
  invited('tourist', 2.9, 4.9, 'wave', 0.55),
  invited('fogWatcher', 3.6, -2.4, 'groove', 0.03),
  invited('muralist', -2.2, -6.9, 'clap', 0.04),
]);

function isOpen(x: number, z: number, radiusM: number, blockers: readonly Blocker[]): boolean {
  return blockers.every(
    (box) =>
      x + radiusM < box.minX ||
      x - radiusM > box.maxX ||
      z + radiusM < box.minZ ||
      z - radiusM > box.maxZ,
  );
}

const SEARCH_STEP_M = 0.8;
const SEARCH_RINGS = 24;

/**
 * The nearest place to `at` that nothing stands on.
 *
 * The player has just put a building of any size anywhere on this lot, so nowhere on it can be
 * assumed free. If everything within twenty metres is taken, the spot is returned as it was:
 * somebody dancing inside a tower is not seen, which is as good as moving them.
 */
export function openSpot(at: Spot, radiusM: number, blockers: readonly Blocker[]): Spot {
  for (let ring = 0; ring <= SEARCH_RINGS; ring += 1) {
    const around = Math.max(1, ring * 6);
    for (let turn = 0; turn < around; turn += 1) {
      const angle = (turn / around) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * ring * SEARCH_STEP_M;
      const z = at.z + Math.sin(angle) * ring * SEARCH_STEP_M;
      if (isOpen(x, z, radiusM, blockers)) return { x, z };
    }
  }
  return at;
}

/** Places each want in turn, keeping them apart as well as out of the walls. */
export function seat(
  wants: readonly { readonly x: number; readonly z: number; readonly radiusM: number }[],
  blockers: readonly Blocker[],
): readonly Spot[] {
  const taken: Blocker[] = [...blockers];
  return wants.map((want) => {
    const spot = openSpot(want, want.radiusM, taken);
    taken.push({
      minX: spot.x - want.radiusM,
      maxX: spot.x + want.radiusM,
      minZ: spot.z - want.radiusM,
      maxZ: spot.z + want.radiusM,
      maxY: Infinity,
    });
    return spot;
  });
}

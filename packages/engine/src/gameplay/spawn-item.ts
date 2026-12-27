/**
 * `/trash`, `/food` and `/drink` — put one of a thing on the ground in front of you.
 *
 * Testing tools that are honest about being testing tools, and the reason they are worth
 * shipping is the same reason `/car` is: the world is scattered once, around the spawn, and
 * everything the loop needs runs out. Walk four blocks, or type `/sf` and stand in North Beach,
 * and there is nothing left to punch and nothing left to eat. These put one back.
 *
 * The three share everything except what gets placed, so they are one factory rather than three
 * files. Like `summon-car.ts`, the command owns the arithmetic and the runtime owns the scene:
 * this decides *where*, and hands it over.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';
import type { ItemKind } from './inventory.js';
import { summonSpot, type SummonSpot } from './summon-car.js';

/** A bag to punch, or a pickup to walk over. */
export type SpawnKind = 'trash' | ItemKind;

/**
 * How far ahead of the player things land, in metres.
 *
 * Half of `/car`'s four, and for the opposite reason. A car has to arrive clear of you; an item
 * has to arrive where you can *use* it, and `PICKUP_RADIUS_M` is 1.4 — so at two metres a
 * spawned pickup is a single step away rather than something to go and find. A bag at two
 * metres is inside `PUNCH_REACH_M` of 1.9 the moment you lean into it, which is the point.
 */
export const SPAWN_DISTANCE_M = 2;

export interface SpawnItemCommandOptions {
  /** Where the player is and which way they are facing, sampled when the command runs. */
  readonly player: () => { readonly x: number; readonly z: number; readonly facingRad: number };
  /** Places it. The runtime owns the trash field, the ground probe and the sound. */
  readonly spawn: (kind: SpawnKind, spot: SummonSpot) => void;
}

interface Spec {
  readonly name: string;
  readonly kind: SpawnKind;
  readonly usage: string;
  /**
   * The `/help` index entry. Says what appears and nothing else.
   *
   * These used to end in which key eats the thing, which put a keyboard tutorial in the middle
   * of a list of commands — four times over, for a key the player has known since the first
   * pickup. What belongs in an index is what distinguishes `/food` from `/drink`.
   */
  readonly summary: string;
  readonly done: string;
}

const SPECS: readonly Spec[] = Object.freeze([
  {
    name: 'trash',
    kind: 'trash',
    usage: 'Usage: /trash — drops a trash cart in front of you. It bursts when punched.',
    summary: 'Drop a trash cart.',
    done: 'Trash cart dropped in front of you.',
  },
  {
    name: 'food',
    kind: 'food',
    usage: 'Usage: /food — drops food in front of you to walk over and pick up.',
    summary: 'Drop something to eat.',
    done: 'Food dropped in front of you. Walk over it to pick it up.',
  },
  {
    name: 'drink',
    kind: 'drink',
    usage: 'Usage: /drink — drops a drink in front of you to walk over and pick up.',
    summary: 'Drop something to drink.',
    done: 'Drink dropped in front of you. Walk over it to pick it up.',
  },
  {
    name: 'building',
    kind: 'building',
    // The only way a survival player gets one. Creative places without spending anything, so
    // there the command is a convenience rather than the supply line.
    usage: 'Usage: /building — drops a building you can pick up, carry and place.',
    summary: 'Drop a building you can carry and place.',
    done: 'Building dropped in front of you. Walk over it to pick it up.',
  },
]);

export function spawnItemCommands(options: SpawnItemCommandOptions): readonly ChatCommand[] {
  const { player, spawn } = options;

  return SPECS.map((spec) => ({
    name: spec.name,
    usage: spec.usage,
    summary: spec.summary,
    group: 'items' as const,
    run(args: readonly string[]): ChatReply {
      const [first] = args;
      if (first !== undefined) {
        return {
          tone: 'error',
          text: `Not something /${spec.name} takes: "${first}". ${spec.usage}`,
        };
      }
      const here = player();
      spawn(spec.kind, summonSpot(here.x, here.z, here.facingRad, SPAWN_DISTANCE_M));
      return { tone: 'system', text: spec.done };
    },
  }));
}

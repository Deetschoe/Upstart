/**
 * `/tp` — move the player somewhere else in the city.
 *
 * Positions are local ENU metres, the same frame everything else in the runtime uses: `+x`
 * east, `+z` south, origin at City Hall. There is deliberately no way to give this command a
 * street address or a geographic coordinate. Converting one happens once, offline, in the
 * pipeline; a runtime that can do it grows a second conversion that drifts from the first.
 *
 * The command reports whether anything is actually built where it just put you, because the
 * baked city is much smaller than San Francisco and a teleport into unbaked space looks
 * exactly like a broken teleport: a flat plane and nothing on it.
 */

import { tileCoordFromLocal, tileIdFromCoord } from '@grandfun/shared';

import type { ChatCommand, ChatReply } from '../ui/chat.js';

export interface TeleportTarget {
  /** Where the player is now, in local metres. */
  position(): { readonly x: number; readonly z: number };
  /** Drops the player at `(x, z)`, resting on whatever ground is there. */
  moveTo(x: number, z: number): void;
  /**
   * Whether a built tile covers `(x, z)`.
   *
   * Answering "is it resident" rather than "was it baked" is the honest question to ask a
   * streaming runtime — the client is never told what exists, only what has arrived. A
   * destination that reads as empty may simply not have streamed in yet, which is why the
   * reply below says "nothing built here *yet*" rather than claiming the city ends.
   */
  built(x: number, z: number): boolean;
}

/** Where `/tp spawn` goes back to. */
export interface TeleportOptions {
  readonly target: TeleportTarget;
  readonly spawnX: number;
  readonly spawnZ: number;
  /**
   * Destinations that are not positions, by the word a player types for them.
   *
   * `sf` is the one that exists. It is a whole separate world rather than a coordinate, so
   * `/tp` cannot implement it and `/sf` owns it — but `/tp sf` is what people actually type,
   * and a command that answers "not a position" to the obvious guess is a command that looks
   * broken. Forwarding costs one map lookup and removes the entire failure.
   */
  readonly places?: ReadonlyMap<string, () => ChatReply>;
}

/** Metres, formatted the way the F3 overlay formats them, so the two can be compared. */
function metres(value: number): string {
  return value.toFixed(1);
}

function describe(x: number, z: number): string {
  return `${metres(x)}, ${metres(z)} m · tile ${tileIdFromCoord(tileCoordFromLocal({ x, y: 0, z }))}`;
}

/**
 * Rejects the values that would strand the player somewhere unrecoverable.
 *
 * `NaN` is the one that matters: it propagates into the camera arm and the tile residency
 * query, and the result is a black screen with no error, from which the only way back is a
 * reload. Refusing to move is a much better outcome than moving nowhere.
 */
function parseMetres(word: string): number | null {
  const value = Number(word);
  return Number.isFinite(value) ? value : null;
}

export function teleportCommand(options: TeleportOptions): ChatCommand {
  const { target, spawnX, spawnZ, places } = options;
  const named = places ?? new Map<string, () => ChatReply>();
  const usage =
    named.size === 0
      ? 'Usage: /tp <x> <z> — local metres, +x east +z south. Or /tp spawn.'
      : `Usage: /tp <x> <z> — local metres, +x east +z south. Or /tp ${['spawn', ...named.keys()].join(', /tp ')}.`;

  const arrive = (x: number, z: number): ChatReply => {
    target.moveTo(x, z);
    if (target.built(x, z)) {
      return { tone: 'system', text: `Moved to ${describe(x, z)}.` };
    }
    // Not an error: the move happened exactly as asked. But arriving on an empty plane
    // reads as a bug unless the reason is on screen.
    return {
      tone: 'system',
      text: `Moved to ${describe(x, z)} — nothing built here yet, so this may stay empty.`,
    };
  };

  return {
    name: 'tp',
    usage,
    summary: 'Jump to a position, or back to spawn.',
    group: 'travel',
    run(args: readonly string[]): ChatReply {
      const [first, second] = args;

      if (first === undefined) {
        const here = target.position();
        return { tone: 'error', text: `${usage} You are at ${describe(here.x, here.z)}.` };
      }

      if (first.toLowerCase() === 'spawn') {
        return arrive(spawnX, spawnZ);
      }

      const place = named.get(first.toLowerCase());
      if (place !== undefined) {
        return place();
      }

      if (second === undefined) {
        return { tone: 'error', text: `Needs both x and z. ${usage}` };
      }

      const x = parseMetres(first);
      const z = parseMetres(second);
      if (x === null || z === null) {
        return { tone: 'error', text: `Not a position: "${first} ${second}". ${usage}` };
      }

      return arrive(x, z);
    },
  };
}

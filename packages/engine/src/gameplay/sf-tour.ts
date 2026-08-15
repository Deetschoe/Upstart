/**
 * `/sf` — leave the baked Mission and go and look at the whole city.
 *
 * The tiled bake is nine tiles, 750 m across. `san_francisco_california_usa.glb` is 6.8 km by
 * 4.8 km with the hills in it, and there is no way to see it from inside the game except to
 * stop being inside the game for a moment: hide the streamed world, hang the whole model in
 * the scene, and hand the viewport to the detached camera. This command is that switch.
 *
 * It is not a teleport, which is why it is not a `/tp` destination. `/tp` moves the player
 * within one world and reports which tile they landed on; this replaces the world, takes the
 * player off screen entirely, and blows through every budget in `CLAUDE.md` for as long as it
 * is on. Those are different enough that giving them the same name would be a lie about what
 * pressing enter is going to do.
 *
 * ## Why the host does the talking
 *
 * {@link ChatCommand.run} answers synchronously. Entering starts an 84 MB download, so the
 * only honest synchronous answer is "started" — progress, success and failure all arrive
 * later, through the host, on the chat log's own `print`. That also keeps this file free of
 * Three.js, the scene graph and `fetch`: it is the rules about *when* entering is allowed,
 * and nothing else, which is the same split `gamemode.ts` and `teleport.ts` already use.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';

/** Where the preview is in its lifecycle. `loading` exists because the download is not fast. */
export type SfTourStatus = 'off' | 'loading' | 'on';

export interface SfTourHost {
  status(): SfTourStatus;
  /**
   * Begins the download and the transition. Returns immediately; everything it has to say it
   * says through the chat log.
   */
  enter(): void;
  /** Restores the streamed city. Also the way to abandon a load that is still running. */
  leave(): void;
}

/**
 * The words that mean "put it back".
 *
 * More than one, because this is the command a player reaches for when the frame rate has
 * just fallen through the floor, and making them guess which synonym was implemented is a
 * poor thing to do to someone at four frames a second.
 */
const LEAVE_WORDS: ReadonlySet<string> = new Set(['off', 'out', 'exit', 'leave', 'stop', 'back']);

const USAGE = 'Usage: /sf to fly over all of San Francisco, /sf off to come back.';

export function sfTourCommand(host: SfTourHost): ChatCommand {
  return {
    name: 'sf',
    usage: USAGE,
    summary: 'Fly over the scanned city. /sf off comes back.',
    group: 'travel',
    run(args: readonly string[]): ChatReply {
      const [first] = args;
      const status = host.status();

      if (first !== undefined && LEAVE_WORDS.has(first.toLowerCase())) {
        if (status === 'off') {
          return { tone: 'error', text: 'Not in the San Francisco preview.' };
        }
        host.leave();
        return {
          tone: 'system',
          text: status === 'loading' ? 'Load cancelled.' : 'Back in the Mission.',
        };
      }

      if (first !== undefined) {
        return { tone: 'error', text: `Not something /sf does: "${first}". ${USAGE}` };
      }

      if (status === 'loading') {
        return { tone: 'system', text: 'Still downloading San Francisco. /sf off to give up.' };
      }
      if (status === 'on') {
        return { tone: 'system', text: 'Already over San Francisco. /sf off to come back.' };
      }

      host.enter();
      // The size is in the reply on purpose. It is the one number that tells the player
      // whether a blank ten seconds is the download or a hang.
      return {
        tone: 'system',
        text: 'Loading San Francisco — 84 MB, one object, no LOD. Right-drag to look, WASD to fly.',
      };
    },
  };
}

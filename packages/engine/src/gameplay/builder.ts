/**
 * Builder mode: the switch between playing the city and editing it.
 *
 * It is deliberately **not** a keybind. Every key on the keyboard is already a verb — WASD
 * walks, Space flies, F enters the car, T opens chat — and a mode that changes what all of
 * them mean should not itself be one keystroke away from a misplaced thumb. `/build` is
 * typed, which takes about a second and cannot happen by accident, and it puts the toggle
 * in the same place as `/gamemode` where anyone looking for it will look.
 *
 * ## Why this is not `GameMode`
 *
 * `gamemode.ts` decides what the *character* is allowed to do — take damage, fly, sprint
 * forever. Builder mode decides whether there is a character in play at all: the body stays
 * standing where it was and the camera detaches. The two are orthogonal on purpose. You can
 * build from survival, and being in creative does not mean you are editing.
 *
 * The sky used to be builder-owned too. It is not any more — `time-of-day.ts` has it, and
 * the module docstring there says why.
 *
 * This module is Three.js-free and DOM-free, so the whole state machine is testable in Node.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';

/** Notified after {@link BuilderState.set} actually changes the mode, never on a no-op. */
export type BuilderListener = (active: boolean) => void;

export interface BuilderState {
  readonly active: boolean;
  /** @returns Whether the mode actually changed, so the caller can say "already building". */
  set(active: boolean): boolean;
  /** Subscribes to mode changes. @returns An unsubscribe function. */
  onChange(listener: BuilderListener): () => void;
}

export function createBuilderState(): BuilderState {
  let active = false;
  const listeners = new Set<BuilderListener>();

  return {
    get active(): boolean {
      return active;
    },

    set(next: boolean): boolean {
      if (next === active) {
        return false;
      }
      active = next;
      for (const listener of listeners) {
        listener(active);
      }
      return true;
    },

    onChange(listener: BuilderListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Reads `on`, `off`, `toggle`, or nothing at all.
 *
 * The bare `/build` toggles, because that is what it is for and typing the current state
 * back at yourself to negate it is not a workflow.
 */
export function parseBuilderToggle(word: string | undefined, current: boolean): boolean | null {
  if (word === undefined) {
    return !current;
  }
  switch (word.toLowerCase()) {
    case 'on':
    case 'start':
    case '1':
      return true;
    case 'off':
    case 'stop':
    case '0':
      return false;
    case 'toggle':
      return !current;
    default:
      return null;
  }
}

export function builderCommand(
  state: BuilderState,
  isTouch: () => boolean = () => false,
): ChatCommand {
  const usage = 'Usage: /build [on|off]';
  return {
    name: 'build',
    usage,
    summary: 'Turn builder mode on or off.',
    group: 'build',
    run(args: readonly string[]): ChatReply {
      const [word] = args;
      const next = parseBuilderToggle(word, state.active);
      if (next === null) {
        return {
          tone: 'error',
          text: `Not something /build understands: "${String(word)}". ${usage}`,
        };
      }
      if (!state.set(next)) {
        return { tone: 'system', text: next ? 'Already building.' : 'Not building.' };
      }
      return next
        ? {
            tone: 'system',
            // The camera's three gestures, then the way out. There is no mode to explain any
            // more — the cursor is on screen for the whole of builder mode, so everything the
            // hint bar in the corner lists is live from this moment.
            text: isTouch()
              ? 'Builder mode on. One finger picks and drags, two turn and zoom, the stick moves. The door at the top leaves.'
              : 'Builder mode on — an overhead view of where you were standing. WASD moves it, the wheel zooms, right-drag turns. /time scrubs the sky, /build off puts you back in your body.',
          }
        : { tone: 'system', text: 'Builder mode off. Back in your body.' };
    },
  };
}

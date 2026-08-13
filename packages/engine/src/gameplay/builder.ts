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
 * ## Why the time scrub lives here
 *
 * The sky follows San Francisco's real clock, and that is the point of it — play at nine in
 * the morning and it is morning in the game. Scrubbing to golden hour is an *authoring*
 * need: you are lighting a building, not playing. So the override is only reachable while
 * builder mode is on, and leaving builder mode drops it. A player cannot end up in a world
 * that is permanently 4pm because they typed something once.
 *
 * This module is Three.js-free and DOM-free, so the whole state machine is testable in Node.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';

/** Notified after {@link BuilderState.set} actually changes the mode, never on a no-op. */
export type BuilderListener = (active: boolean) => void;

export interface BuilderState {
  readonly active: boolean;
  /**
   * The time override in force, or `null` when the sky follows the real San Francisco
   * clock. Always `null` while {@link active} is false — leaving builder mode clears it.
   */
  readonly timeOverrideMs: number | null;
  /** @returns Whether the mode actually changed, so the caller can say "already building". */
  set(active: boolean): boolean;
  /**
   * Freezes the sky at `utcMs`, or hands it back with `null`.
   *
   * @returns `false` when builder mode is off, in which case nothing is written.
   */
  setTimeOverride(utcMs: number | null): boolean;
  /** Subscribes to mode changes. @returns An unsubscribe function. */
  onChange(listener: BuilderListener): () => void;
}

export function createBuilderState(): BuilderState {
  let active = false;
  let timeOverrideMs: number | null = null;
  const listeners = new Set<BuilderListener>();

  return {
    get active(): boolean {
      return active;
    },

    get timeOverrideMs(): number | null {
      return timeOverrideMs;
    },

    set(next: boolean): boolean {
      if (next === active) {
        return false;
      }
      active = next;
      if (!active) {
        // Snapping back on exit rather than on entry, so that a scrub survives toggling
        // the camera off and on again mid-edit but never survives the session.
        timeOverrideMs = null;
      }
      for (const listener of listeners) {
        listener(active);
      }
      return true;
    },

    setTimeOverride(utcMs: number | null): boolean {
      if (!active) {
        return false;
      }
      timeOverrideMs = utcMs;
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

export function builderCommand(state: BuilderState): ChatCommand {
  const usage = 'Usage: /build [on|off]';
  return {
    name: 'build',
    usage,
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
            text: 'Builder mode on. WASD flies, Space up, Shift down, scroll changes speed, /time scrubs the sky.',
          }
        : {
            tone: 'system',
            text: 'Builder mode off. Back in your body, and the sky is San Francisco again.',
          };
    },
  };
}

/** Minutes in a day. The scrub wraps at this rather than rejecting 25:00 outright. */
const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60_000;

/**
 * Parses `18:30`, `18`, `6pm`, `6:30pm` into minutes past local midnight.
 *
 * Local wall-clock, not UTC, because the person typing it is thinking "golden hour", not
 * "01:30Z". @returns `null` if it is not a time at all.
 */
export function parseClockMinutes(word: string): number | null {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(word.trim());
  if (match === null) {
    return null;
  }
  const [, hourText, minuteText, meridiem] = match;
  if (hourText === undefined) {
    return null;
  }
  let hour = Number.parseInt(hourText, 10);
  const minute = minuteText === undefined ? 0 : Number.parseInt(minuteText, 10);
  if (minute > 59) {
    return null;
  }
  if (meridiem !== undefined) {
    if (hour < 1 || hour > 12) {
      return null;
    }
    // 12am is midnight and 12pm is noon, which is the one case the modulo is for.
    hour = (hour % 12) + (meridiem.toLowerCase() === 'pm' ? 12 : 0);
  } else if (hour > 23) {
    return null;
  }
  return hour * 60 + minute;
}

/**
 * Turns a wall-clock minute-of-day into the UTC instant it names *today*.
 *
 * `nowMs` supplies the date and the local offset, so this follows whatever timezone the
 * player's machine is in and needs no timezone database of its own. On a DST boundary the
 * offset is taken from `nowMs`, which can put the result an hour out for a scrub across the
 * changeover — acceptable for a lighting preview, and the alternative is shipping tzdata.
 */
export function clockMinutesToUtcMs(minutes: number, nowMs: number): number {
  const localMidnight = new Date(nowMs).setHours(0, 0, 0, 0);
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return localMidnight + wrapped * MS_PER_MINUTE;
}

export interface TimeCommandOptions {
  readonly state: BuilderState;
  /** Injected so a test does not have to move the machine's clock. Defaults to `Date.now`. */
  readonly now?: () => number;
}

/**
 * `/time 18:30` while building; `/time now` to hand the sky back.
 *
 * Refused outside builder mode by design — see the module docstring. The refusal names the
 * command that would fix it, because "not available" with no next step is the worst kind of
 * error message.
 */
export function timeCommand(options: TimeCommandOptions): ChatCommand {
  const { state, now = Date.now } = options;
  const usage = 'Usage: /time <hh:mm|now>';
  return {
    name: 'time',
    usage,
    run(args: readonly string[]): ChatReply {
      if (!state.active) {
        return {
          tone: 'error',
          text: 'The sky follows the real San Francisco clock. Type /build first to scrub it.',
        };
      }
      const [word] = args;
      if (word === undefined) {
        const override = state.timeOverrideMs;
        return {
          tone: 'error',
          text:
            override === null
              ? `${usage} — currently following the real clock.`
              : `${usage} — currently frozen at ${new Date(override).toLocaleTimeString()}.`,
        };
      }
      if (word.toLowerCase() === 'now' || word.toLowerCase() === 'real') {
        state.setTimeOverride(null);
        return { tone: 'system', text: 'Sky is following the real San Francisco clock again.' };
      }
      const minutes = parseClockMinutes(word);
      if (minutes === null) {
        return { tone: 'error', text: `Not a time: "${word}". ${usage}` };
      }
      const utcMs = clockMinutesToUtcMs(minutes, now());
      state.setTimeOverride(utcMs);
      return { tone: 'system', text: `Sky frozen at ${new Date(utcMs).toLocaleTimeString()}.` };
    },
  };
}

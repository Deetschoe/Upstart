/**
 * Who decides what time it is in the sky.
 *
 * **Online Mode has the time San Francisco has.** It is that city, so nine at night there is nine
 * at night here: the sky, the lamps, the windows and every clock on the screen. For a while every
 * mode started in the early afternoon instead, because a dark city was a poor first impression.
 * The first screen already shows the real sky, though, and the players who had just seen the night
 * on it took the daylight behind it for a mistake. So the night has to be good enough to be the
 * first impression, rather than be avoided.
 *
 * The Mission and the Neighborhood story are written for daylight, and start in it. In Story Mode
 * the day is a rule of the game, three parts and a night, and the sky follows the part the player
 * has got to: see `career/day-sky.ts`.
 *
 * A time chosen in the settings, or typed as `/time 18:30`, wins over all of that and is kept for
 * the next visit. Not in Story Mode, where it would argue with the day on the card for good: there
 * it lasts as long as the visit. `?time=` lasts as long as the page and is never kept.
 *
 * This module is Three.js-free and DOM-free, so the state machine is testable in Node.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';
import { clockMinutesToUtcMs, utcMsToClockMinutes } from './city-clock.js';
import type { StoryStorage } from './story-save.js';

export { clockMinutesToUtcMs, utcMsToClockMinutes };

/** The scrub wraps at this rather than rejecting 25:00 outright. */
const MINUTES_PER_DAY = 1440;

/** Notified after {@link TimeOfDayState.set} actually changes the override, never on a no-op. */
export type TimeOfDayListener = (overrideMs: number | null) => void;

export interface TimeOfDayState {
  /** The frozen instant, or `null` when the sky follows its clock. */
  readonly overrideMs: number | null;
  /** Whose clock that is, for the settings to name. */
  readonly follows: 'city' | 'story';
  /** @returns Whether the override actually changed. */
  set(utcMs: number | null): boolean;
  /** Subscribes to changes. @returns An unsubscribe function. */
  onChange(listener: TimeOfDayListener): () => void;
}

/**
 * Early afternoon — the sky a mode that is written for daylight starts in.
 *
 * Not noon. A sun at the zenith puts every shadow directly under the thing that casts it,
 * which with exactly one realtime shadow caster means the character loses the contact shadow
 * that tells you where their feet are. An hour past gives a sun that is unambiguously
 * midday-bright and still throws the shadow somewhere you can see it.
 */
export const DEFAULT_CLOCK_MINUTES = 13 * 60;

const CHOICE_KEY = 'upstart.time';
const CHOICE_VERSION = 1;

/** What the player chose: the real clock, a minute of the day, or nothing yet. */
type Choice = 'clock' | number | null;

function readChoice(storage: StoryStorage | null): Choice {
  try {
    const kept: unknown = JSON.parse(storage?.getItem(CHOICE_KEY) ?? 'null');
    if (typeof kept !== 'object' || kept === null) return null;
    const { version, at } = kept as { readonly version?: unknown; readonly at?: unknown };
    if (version !== CHOICE_VERSION) return null;
    if (at === 'clock') return at;
    return typeof at === 'number' && Number.isInteger(at) && at >= 0 && at < MINUTES_PER_DAY
      ? at
      : null;
  } catch {
    // Written by hand, or storage the browser will not open. The mode's own time will do.
    return null;
  }
}

export interface TimeOfDayOptions {
  /** The date a time of day is put on, injected for tests: yesterday's sun is out of place. */
  readonly nowMs?: number;
  /** What the sky does until somebody chooses. Left out, it follows the city's clock. */
  readonly starts?: 'clock' | 'daylight' | 'story';
  /** Where the choice is kept. Left out, nothing is remembered. */
  readonly storage?: StoryStorage | null;
  /** From the address. Beats whatever was kept and does not replace it. */
  readonly fixedMs?: number;
}

export function createTimeOfDayState(options: TimeOfDayOptions = {}): TimeOfDayState {
  const { nowMs = Date.now(), starts = 'clock', storage = null, fixedMs } = options;
  const isStory = starts === 'story';
  const choice = isStory ? null : readChoice(storage);
  const asMs = (minutes: number): number => clockMinutesToUtcMs(minutes, nowMs);
  let overrideMs: number | null =
    fixedMs !== undefined && Number.isFinite(fixedMs)
      ? fixedMs
      : typeof choice === 'number'
        ? asMs(choice)
        : choice === null && starts === 'daylight'
          ? asMs(DEFAULT_CLOCK_MINUTES)
          : null;

  function keep(): void {
    if (isStory) return;
    const at: Choice = overrideMs === null ? 'clock' : utcMsToClockMinutes(overrideMs);
    try {
      storage?.setItem(CHOICE_KEY, JSON.stringify({ version: CHOICE_VERSION, at }));
    } catch {
      // Full or closed: the choice still holds until the page goes.
    }
  }

  const listeners = new Set<TimeOfDayListener>();

  return {
    get overrideMs(): number | null {
      return overrideMs;
    },
    follows: isStory ? 'story' : 'city',

    set(utcMs: number | null): boolean {
      // A non-finite override reaches the solar position code and comes back as a NaN sun
      // direction, which renders as a black world with no error anywhere. Refusing is the
      // only outcome a caller can recover from.
      if (utcMs !== null && !Number.isFinite(utcMs)) {
        return false;
      }
      if (utcMs === overrideMs) {
        return false;
      }
      overrideMs = utcMs;
      keep();
      for (const listener of listeners) {
        listener(overrideMs);
      }
      return true;
    },

    onChange(listener: TimeOfDayListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Parses `18:30`, `18`, `6pm`, `6:30pm` into minutes past midnight in San Francisco.
 *
 * Neither UTC nor the player's own clock: the person typing it is thinking "golden hour" about
 * the city on the screen. @returns `null` if it is not a time at all.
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

/** `1110` → `18:30`. Zero-padded both halves, so the readout does not change width. */
export function formatClockMinutes(minutes: number): string {
  const wrapped = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour = Math.floor(wrapped / 60);
  return `${String(hour).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

export interface TimeCommandOptions {
  readonly state: TimeOfDayState;
  /** Injected so a test does not have to move the machine's clock. Defaults to `Date.now`. */
  readonly now?: () => number;
}

/**
 * `/time 18:30` to scrub the sky; `/time now` to hand it back.
 *
 * The typed half of the settings panel's time control, over the same state — see
 * `time-of-day.ts` for why this is no longer refused outside builder mode.
 */
export function timeCommand(options: TimeCommandOptions): ChatCommand {
  const { state, now = Date.now } = options;
  const usage = 'Usage: /time <hh:mm|now>';
  return {
    name: 'time',
    usage,
    summary: 'Set the sky to a time, or /time now to follow the clock.',
    group: 'world',
    run(args: readonly string[]): ChatReply {
      const [word] = args;
      if (word === undefined) {
        const override = state.overrideMs;
        return {
          tone: 'error',
          text:
            override === null
              ? `${usage} — currently following ${state.follows === 'story' ? 'the day' : 'the real clock'}.`
              : `${usage} — currently frozen at ${formatClockMinutes(utcMsToClockMinutes(override))}.`,
        };
      }
      if (word.toLowerCase() === 'now' || word.toLowerCase() === 'real') {
        state.set(null);
        return {
          tone: 'system',
          text:
            state.follows === 'story'
              ? 'The sky follows the day of the story again.'
              : 'Sky is following the real San Francisco clock again.',
        };
      }
      const minutes = parseClockMinutes(word);
      if (minutes === null) {
        return { tone: 'error', text: `Not a time: "${word}". ${usage}` };
      }
      state.set(clockMinutesToUtcMs(minutes, now()));
      return { tone: 'system', text: `Sky frozen at ${formatClockMinutes(minutes)}.` };
    },
  };
}

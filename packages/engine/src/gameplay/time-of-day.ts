/**
 * Who decides what time it is in the sky.
 *
 * **The default is daylight, and the real clock is the option.** That is the reverse of how
 * this shipped, and the reversal is deliberate. Following San Francisco's clock is the more
 * interesting behaviour and it is still one click away — but it means half of everyone who
 * opens the game gets a dark city, and a dark city is not a good first impression of a game
 * whose whole look is flat readable colour. Someone loading GrandFun at eleven at night should
 * see the thing that was built, not the thing at night. The clock is a preference, so it lives
 * where preferences live, and the initial value is a decision this module takes rather than a
 * consequence of when the tab happened to be opened.
 *
 * ## Why this is no longer part of builder mode
 *
 * It used to live in `builder.ts`, reachable only while building, and dropped on exit. The
 * reasoning was sound: a player must not end up in a world that is permanently 4pm because
 * they typed something once. What made that a real risk was that the override was invisible —
 * nothing on screen said the sky had been frozen, so the only evidence was a sun that would
 * not move.
 *
 * A settings panel removes that failure rather than guarding against it. The override is on
 * screen whenever it is in force, with the control that undoes it next to it, so it cannot be
 * forgotten about. That makes the builder-mode gate cost without buying anything, and it made
 * the panel useless outside builder mode — which is exactly where someone testing at night
 * wants it.
 *
 * This module is Three.js-free and DOM-free, so the state machine is testable in Node.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';

/** Notified after {@link TimeOfDayState.set} actually changes the override, never on a no-op. */
export type TimeOfDayListener = (overrideMs: number | null) => void;

export interface TimeOfDayState {
  /** The frozen instant, or `null` when the sky follows the real San Francisco clock. */
  readonly overrideMs: number | null;
  /** @returns Whether the override actually changed. */
  set(utcMs: number | null): boolean;
  /** Subscribes to changes. @returns An unsubscribe function. */
  onChange(listener: TimeOfDayListener): () => void;
}

/**
 * Early afternoon — the sky the game starts in.
 *
 * Not noon. A sun at the zenith puts every shadow directly under the thing that casts it,
 * which with exactly one realtime shadow caster means the character loses the contact shadow
 * that tells you where their feet are. An hour past gives a sun that is unambiguously
 * midday-bright and still throws the shadow somewhere you can see it.
 */
export const DEFAULT_CLOCK_MINUTES = 13 * 60;

/**
 * @param nowMs The clock the daylight default is dated against, injected for tests. The
 *   override is an instant, and it has to be an instant *today* or the sun is a day stale.
 */
export function createTimeOfDayState(nowMs: number = Date.now()): TimeOfDayState {
  let overrideMs: number | null = clockMinutesToUtcMs(DEFAULT_CLOCK_MINUTES, nowMs);
  const listeners = new Set<TimeOfDayListener>();

  return {
    get overrideMs(): number | null {
      return overrideMs;
    },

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

/**
 * The minute of the local day `utcMs` falls in — the inverse of
 * {@link clockMinutesToUtcMs}, for a slider that has to show where a typed `/time` left it.
 */
export function utcMsToClockMinutes(utcMs: number): number {
  const at = new Date(utcMs);
  return at.getHours() * 60 + at.getMinutes();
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
              ? `${usage} — currently following the real clock.`
              : `${usage} — currently frozen at ${new Date(override).toLocaleTimeString()}.`,
        };
      }
      if (word.toLowerCase() === 'now' || word.toLowerCase() === 'real') {
        state.set(null);
        return { tone: 'system', text: 'Sky is following the real San Francisco clock again.' };
      }
      const minutes = parseClockMinutes(word);
      if (minutes === null) {
        return { tone: 'error', text: `Not a time: "${word}". ${usage}` };
      }
      const utcMs = clockMinutesToUtcMs(minutes, now());
      state.set(utcMs);
      return { tone: 'system', text: `Sky frozen at ${new Date(utcMs).toLocaleTimeString()}.` };
    },
  };
}

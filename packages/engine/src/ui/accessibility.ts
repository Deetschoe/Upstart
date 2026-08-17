/**
 * Accessibility settings: the handful of things that decide whether the game is playable at
 * all, rather than how it looks.
 *
 * Three of them, and each one exists because some part of GrandFun is otherwise a barrier
 * rather than a difficulty. The drunk camera rolls the horizon, which for a player with a
 * vestibular disorder is not a mechanic, it is the end of the session. Mouse look is tuned
 * for a hand that can make a small precise sweep. Sprint is `Shift` held down for as long as
 * you want to move quickly, which is minutes at a time in a city 6.8 km across.
 *
 * ## Why this one remembers and the rest of the panel does not
 *
 * `ui/settings.ts` deliberately keeps nothing: it is a testing panel, and a knob that
 * persisted would be a default somebody else inherits. That argument does not survive contact
 * with accessibility. A player who needs reduced motion needs it on the second visit as much
 * as the first, and making them find the panel again every session is the same barrier with
 * an extra step in front of it. So these three persist, in `localStorage`, under one key.
 *
 * Storage is treated as advisory throughout. Private browsing throws on `setItem`, an
 * extension can leave anything at all under the key, and neither is a reason for the game not
 * to start — a bad read falls back to the defaults and a failed write is dropped.
 *
 * ## Defaults come from the operating system where the OS has an opinion
 *
 * `prefers-reduced-motion` is a setting the player has already made, once, for everything they
 * run. Asking them to make it again is both rude and unreliable, so the default is read from
 * the media query and only the explicit act of touching the control overrides it.
 */

import { clamp } from '../core/math.js';

/**
 * How `Shift` behaves on the ground.
 *
 * `hold` is the original binding and stays the default: it is what every other game in this
 * genre does, and a toggle surprises a hand that has learnt the other one. `toggle` is for
 * players who cannot hold a modifier down for minutes — the same reason operating systems
 * ship sticky keys.
 */
export type SprintMode = 'hold' | 'toggle';

/** The values, without the methods, so a listener can be handed a plain snapshot. */
export interface AccessibilityValues {
  /**
   * Suppresses camera motion the player did not ask for — currently the drunk sway.
   *
   * Not a difficulty setting: drunkenness still slows the character, still costs health and
   * still loosens the car. Only the part that moves the viewport is dropped.
   */
  readonly reduceMotion: boolean;
  /**
   * Multiplier on mouse-look speed, `0.25`–`3`.
   *
   * A multiplier rather than an absolute figure so the tuned default stays the centre of the
   * range and this reads as "more than normal" or "less than normal".
   */
  readonly lookSensitivity: number;
  readonly sprintMode: SprintMode;
}

export type AccessibilityListener = (values: AccessibilityValues) => void;

export interface AccessibilityState extends AccessibilityValues {
  /** Applies some of the values. @returns Whether anything actually changed. */
  set(patch: Partial<AccessibilityValues>): boolean;
  /** Subscribes to changes. @returns An unsubscribe function. */
  onChange(listener: AccessibilityListener): () => void;
}

export const MIN_LOOK_SENSITIVITY = 0.25;
export const MAX_LOOK_SENSITIVITY = 3;

const STORAGE_KEY = 'grandfun.accessibility';

/**
 * Reads the OS preference, defaulting to "no" where the question cannot be asked.
 *
 * `matchMedia` is missing in a jsdom-free test environment and in some embeds, and a missing
 * API is not a player who asked for reduced motion.
 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function defaults(): AccessibilityValues {
  return { reduceMotion: prefersReducedMotion(), lookSensitivity: 1, sprintMode: 'hold' };
}

/**
 * Narrows whatever was under the storage key, field by field.
 *
 * Hand-written and total, per the house rule against runtime schema libraries: anything that
 * is not the shape this file wrote is ignored in favour of the default for that one field, so
 * a single corrupt value cannot cost the player the other two.
 */
function parseStored(raw: string, base: AccessibilityValues): AccessibilityValues {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null) {
    return base;
  }
  const record = parsed as Record<string, unknown>;
  const reduceMotion = record['reduceMotion'];
  const sensitivity = record['lookSensitivity'];
  const sprintMode = record['sprintMode'];
  return {
    reduceMotion: typeof reduceMotion === 'boolean' ? reduceMotion : base.reduceMotion,
    lookSensitivity:
      typeof sensitivity === 'number' && Number.isFinite(sensitivity)
        ? clamp(sensitivity, MIN_LOOK_SENSITIVITY, MAX_LOOK_SENSITIVITY)
        : base.lookSensitivity,
    sprintMode: sprintMode === 'hold' || sprintMode === 'toggle' ? sprintMode : base.sprintMode,
  };
}

function load(storage: Storage | null, base: AccessibilityValues): AccessibilityValues {
  if (storage === null) {
    return base;
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw === null ? base : parseStored(raw, base);
  } catch {
    // Both `getItem` and `JSON.parse` can throw, and neither is worth a broken boot.
    return base;
  }
}

function save(storage: Storage | null, values: AccessibilityValues): void {
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Private browsing and a full quota both land here. The settings still apply to this
    // session; they simply will not outlive it.
  }
}

/** Where `localStorage` is unreachable — some embeds throw on the property access itself. */
function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export interface AccessibilityOptions {
  /** Injected for tests. `null` disables persistence; omitted uses `localStorage`. */
  readonly storage?: Storage | null;
}

export function createAccessibilityState(options: AccessibilityOptions = {}): AccessibilityState {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  let values = load(storage, defaults());
  const listeners = new Set<AccessibilityListener>();

  return {
    get reduceMotion(): boolean {
      return values.reduceMotion;
    },

    get lookSensitivity(): number {
      return values.lookSensitivity;
    },

    get sprintMode(): SprintMode {
      return values.sprintMode;
    },

    set(patch: Partial<AccessibilityValues>): boolean {
      const next: AccessibilityValues = {
        reduceMotion: patch.reduceMotion ?? values.reduceMotion,
        lookSensitivity: clamp(
          patch.lookSensitivity ?? values.lookSensitivity,
          MIN_LOOK_SENSITIVITY,
          MAX_LOOK_SENSITIVITY,
        ),
        sprintMode: patch.sprintMode ?? values.sprintMode,
      };
      if (
        next.reduceMotion === values.reduceMotion &&
        next.lookSensitivity === values.lookSensitivity &&
        next.sprintMode === values.sprintMode
      ) {
        return false;
      }
      values = next;
      save(storage, values);
      for (const listener of listeners) {
        listener(values);
      }
      return true;
    },

    onChange(listener: AccessibilityListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

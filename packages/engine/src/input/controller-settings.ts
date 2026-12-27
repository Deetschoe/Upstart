/**
 * What the player chose for their controller, and what became of the choice.
 *
 * The two are separate because the browser has the last word: "play through the controller" is
 * a preference that outlives the cable being pulled, and {@link ControllerSettings.status} is
 * the line that says why nothing is coming out of it right now. The preference persists; what
 * happened to it is worked out afresh each time.
 */

import { openControllerSpeaker, type SoundOutput } from '../audio/controller-speaker.js';
import type { Mixer } from '../audio/mixer.js';

/** How hard the controller vibrates. */
export type VibrationStrength = 'off' | 'light' | 'full';

export interface ControllerSettings {
  readonly vibration: VibrationStrength;
  setVibration(strength: VibrationStrength): void;
  /** Whether it vibrates at all. {@link ControllerSettings.vibration} says how much. */
  readonly rumble: boolean;
  /** On is full strength, unless it was already on. */
  setRumble(on: boolean): void;
  readonly sound: SoundOutput;
  /** Call from a click: it may have to ask for permission. */
  setSound(output: SoundOutput): Promise<void>;
  /** One line for the panel. */
  readonly status: string;
  onChange(listener: () => void): () => void;
  dispose(): void;
}

export interface ControllerSettingsOptions {
  readonly mixer: Pick<Mixer, 'setController'>;
  /** Injected for tests. */
  readonly open?: typeof openControllerSpeaker;
  readonly storage?: Storage | null;
}

const STORAGE_KEY = 'grandfun.controller';

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

interface Stored {
  readonly vibration: VibrationStrength;
  readonly sound: SoundOutput;
}

/**
 * The switch came before the strength, so a stored `rumble` with no `vibration` is a choice made
 * then: on was all the way on. Both are still written, and off is off if either says so.
 */
function readVibration(rumble: unknown, vibration: unknown): VibrationStrength {
  if (rumble === false || vibration === 'off') {
    return 'off';
  }
  return vibration === 'light' ? 'light' : 'full';
}

function load(storage: Storage | null): Stored {
  const fallback: Stored = { vibration: 'full', sound: 'computer' };
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) {
      return fallback;
    }
    const { rumble, vibration, sound } = parsed as Record<string, unknown>;
    return {
      vibration: readVibration(rumble, vibration),
      sound: sound === 'both' || sound === 'controller' ? sound : fallback.sound,
    };
  } catch {
    return fallback;
  }
}

export function createControllerSettings(options: ControllerSettingsOptions): ControllerSettings {
  const { mixer, open = openControllerSpeaker } = options;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const listeners = new Set<() => void>();
  let { vibration, sound } = load(storage);
  let status = 'Sound effects play on this computer';
  /** Which attempt is current, so a slow one cannot overwrite the choice that replaced it. */
  let attempt = 0;

  function changed(): void {
    try {
      storage?.setItem(
        STORAGE_KEY,
        JSON.stringify({ rumble: vibration !== 'off', vibration, sound }),
      );
    } catch {
      // Private browsing. The choice holds for this visit.
    }
    for (const listener of listeners) {
      listener();
    }
  }

  async function route(ask: boolean): Promise<void> {
    attempt += 1;
    const mine = attempt;
    if (sound === 'computer') {
      status = 'Sound effects play on this computer';
      changed();
      await mixer.setController(null);
      return;
    }
    if (ask) {
      status = 'Looking for the controller speaker';
      changed();
    }
    const found = await open(ask);
    if (mine !== attempt) {
      return;
    }
    const playing =
      found.ok &&
      (await mixer.setController({ sinkId: found.sinkId, computerToo: sound === 'both' }));
    if (mine !== attempt) {
      return;
    }
    if (playing) {
      status = sound === 'both' ? 'Playing on both' : 'Playing through the controller speaker';
    } else {
      status = found.ok ? 'This browser cannot play through the controller' : found.reason;
      await mixer.setController(null);
    }
    changed();
  }

  const onDeviceChange = (): void => {
    if (sound !== 'computer') {
      void route(false);
    }
  };
  const media =
    typeof navigator !== 'undefined' && 'mediaDevices' in navigator ? navigator.mediaDevices : null;
  media?.addEventListener('devicechange', onDeviceChange);
  onDeviceChange();

  return {
    get vibration(): VibrationStrength {
      return vibration;
    },

    setVibration(strength: VibrationStrength): void {
      vibration = strength;
      changed();
    },

    get rumble(): boolean {
      return vibration !== 'off';
    },

    setRumble(on: boolean): void {
      if (on !== (vibration !== 'off')) {
        vibration = on ? 'full' : 'off';
      }
      changed();
    },

    get sound(): SoundOutput {
      return sound;
    },

    setSound(output: SoundOutput): Promise<void> {
      sound = output;
      return route(true);
    },

    get status(): string {
      return status;
    },

    onChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    dispose(): void {
      attempt += 1;
      media?.removeEventListener('devicechange', onDeviceChange);
      listeners.clear();
    },
  };
}

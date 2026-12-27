/** Which voice the player speaks with, and whether what they say is written out as well. */

import { VOICES, type VoiceName } from './voice-lines.js';

export type VoiceChoice = VoiceName | 'off';

export interface VoiceValues {
  readonly voice: VoiceChoice;
  /** Off unless asked for: the game is meant to be heard and not read. */
  readonly captions: boolean;
}

export interface VoiceSettings extends VoiceValues {
  set(patch: Partial<VoiceValues>): void;
  /** Called after every change. @returns The way to stop listening. */
  onChange(listener: () => void): () => void;
}

export const VOICE_CHOICES: readonly { readonly value: VoiceChoice; readonly label: string }[] =
  Object.freeze([
    { value: 'low', label: 'Low' },
    { value: 'mellow', label: 'Mellow' },
    { value: 'clear', label: 'Clear' },
    { value: 'bright', label: 'Bright' },
    { value: 'off', label: 'Off' },
  ]);

const STORAGE_KEY = 'grandfun.voice';
const DEFAULTS: VoiceValues = Object.freeze({ voice: 'mellow', captions: false });

export function voiceChoice(value: unknown): VoiceChoice | null {
  return value === 'off' ? 'off' : (VOICES.find((name) => name === value) ?? null);
}

type VoiceStorage = Pick<Storage, 'getItem' | 'setItem'>;

function browserStorage(): VoiceStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on the property itself. The choice then lasts one visit.
    return null;
  }
}

function load(storage: VoiceStorage | null): VoiceValues {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return DEFAULTS;
    const { voice, captions } = saved as { voice?: unknown; captions?: unknown };
    return {
      voice: voiceChoice(voice) ?? DEFAULTS.voice,
      captions: typeof captions === 'boolean' ? captions : DEFAULTS.captions,
    };
  } catch {
    // Anything may be under that key, and none of it is a reason not to start.
    return DEFAULTS;
  }
}

export function createVoiceSettings(
  storage: VoiceStorage | null = browserStorage(),
): VoiceSettings {
  let values = load(storage);
  const listeners = new Set<() => void>();
  return {
    get voice() {
      return values.voice;
    },
    get captions() {
      return values.captions;
    },
    set(patch) {
      const next = { ...values, ...patch };
      if (next.voice === values.voice && next.captions === values.captions) return;
      values = next;
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify(values));
      } catch {
        // Full or blocked. It still holds for this visit.
      }
      for (const listener of listeners) listener();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

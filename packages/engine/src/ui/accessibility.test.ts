import { describe, expect, it, vi } from 'vitest';

import {
  MAX_LOOK_SENSITIVITY,
  MIN_LOOK_SENSITIVITY,
  createAccessibilityState,
} from './accessibility.js';

/** A `Storage` that lives in a Map, so a test never touches the machine's real one. */
function memoryStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed));
  return {
    get length(): number {
      return map.size;
    },
    clear: (): void => {
      map.clear();
    },
    getItem: (key: string): string | null => map.get(key) ?? null,
    key: (index: number): string | null => [...map.keys()][index] ?? null,
    removeItem: (key: string): void => {
      map.delete(key);
    },
    setItem: (key: string, value: string): void => {
      map.set(key, value);
    },
  };
}

const KEY = 'grandfun.accessibility';

describe('createAccessibilityState', () => {
  it('starts on the defaults with nothing stored', () => {
    const state = createAccessibilityState({ storage: memoryStorage() });

    expect(state.lookSensitivity).toBe(1);
    expect(state.sprintMode).toBe('hold');
    // `matchMedia` is absent in this environment, and a missing API is not a player who asked
    // for reduced motion.
    expect(state.reduceMotion).toBe(false);
  });

  it('remembers across sessions, which the rest of the panel deliberately does not', () => {
    const storage = memoryStorage();
    createAccessibilityState({ storage }).set({ reduceMotion: true, sprintMode: 'toggle' });

    const next = createAccessibilityState({ storage });
    expect(next.reduceMotion).toBe(true);
    expect(next.sprintMode).toBe('toggle');
  });

  it('clamps a sensitivity out of range, whether set or stored', () => {
    const state = createAccessibilityState({ storage: memoryStorage() });
    state.set({ lookSensitivity: 99 });
    expect(state.lookSensitivity).toBe(MAX_LOOK_SENSITIVITY);
    state.set({ lookSensitivity: 0 });
    expect(state.lookSensitivity).toBe(MIN_LOOK_SENSITIVITY);

    const stored = memoryStorage({ [KEY]: JSON.stringify({ lookSensitivity: -12 }) });
    expect(createAccessibilityState({ storage: stored }).lookSensitivity).toBe(
      MIN_LOOK_SENSITIVITY,
    );
  });

  it('keeps the fields it can read out of a value it cannot', () => {
    // One corrupt field must not cost the player the other two — an extension, or an older
    // build, can leave anything at all under this key.
    const storage = memoryStorage({
      [KEY]: JSON.stringify({ reduceMotion: true, lookSensitivity: 'loud', sprintMode: 7 }),
    });
    const state = createAccessibilityState({ storage });

    expect(state.reduceMotion).toBe(true);
    expect(state.lookSensitivity).toBe(1);
    expect(state.sprintMode).toBe('hold');
  });

  it('starts anyway when storage is unusable', () => {
    const broken = memoryStorage();
    vi.spyOn(broken, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(broken, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    const state = createAccessibilityState({ storage: broken });
    // Private browsing throws on both halves, and neither is a reason for the game not to run
    // or for the setting not to apply to this session.
    expect(state.reduceMotion).toBe(false);
    expect(state.set({ reduceMotion: true })).toBe(true);
    expect(state.reduceMotion).toBe(true);
  });

  it('notifies only on a real change', () => {
    const state = createAccessibilityState({ storage: null });
    const seen = vi.fn();
    const off = state.onChange(seen);

    expect(state.set({ sprintMode: 'toggle' })).toBe(true);
    expect(state.set({ sprintMode: 'toggle' })).toBe(false);
    expect(seen).toHaveBeenCalledTimes(1);

    off();
    state.set({ sprintMode: 'hold' });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('leaves the fields a patch does not name alone', () => {
    const state = createAccessibilityState({ storage: null });
    state.set({ reduceMotion: true, lookSensitivity: 1.5 });
    state.set({ sprintMode: 'toggle' });

    expect(state.reduceMotion).toBe(true);
    expect(state.lookSensitivity).toBe(1.5);
  });
});

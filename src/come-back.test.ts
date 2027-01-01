import { describe, expect, it } from 'vitest';

import { keepComeback, STALE_MS, takeComeback, type Comeback } from './come-back.js';

function storage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

const HERE: Comeback = Object.freeze({
  mode: 'career',
  at: { x: -812.5, z: 1204, headingRad: 1.2 },
  sinceMs: 1000,
  losses: 1,
});

describe('coming back', () => {
  it('gives the place once, so that a start that fails ends at the menu', () => {
    const tab = storage();
    keepComeback(tab, HERE);
    expect(takeComeback(tab, 2000)).toEqual(HERE);
    expect(takeComeback(tab, 2000)).toBeNull();
  });

  it('forgets after a while, and when it is told to', () => {
    const tab = storage();
    keepComeback(tab, HERE);
    expect(takeComeback(tab, HERE.sinceMs + STALE_MS + 1)).toBeNull();
    keepComeback(tab, HERE);
    keepComeback(tab, null);
    expect(takeComeback(tab, 2000)).toBeNull();
  });

  it('does not trust what it reads', () => {
    const tab = storage();
    for (const text of ['{', '7', '{"mode":"other","sinceMs":1,"losses":0}', '{"mode":"free"}']) {
      tab.setItem('upstart.comeback', text);
      expect(takeComeback(tab, 2)).toBeNull();
    }
    tab.setItem('upstart.comeback', '{"mode":"free","at":{"x":"1"},"sinceMs":1,"losses":0}');
    expect(takeComeback(tab, 2)?.at).toBeNull();
  });

  it('lives without a storage', () => {
    const refuses = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
      removeItem: () => {
        throw new Error('no');
      },
    };
    expect(() => {
      keepComeback(refuses, HERE);
    }).not.toThrow();
    expect(takeComeback(refuses, 2)).toBeNull();
    expect(takeComeback(null, 2)).toBeNull();
  });
});

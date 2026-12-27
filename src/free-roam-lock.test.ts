import { describe, expect, it } from 'vitest';

import { FREE_ROAM_KEY, isFreeRoamOpen, noteFirstVisit } from './free-roam-lock.js';

function memory(from: Record<string, string> = {}) {
  const kept = new Map(Object.entries(from));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

describe('the lock on Free Roam', () => {
  it('is shut for a new player until the first pay, and stays open after that', () => {
    const storage = memory();
    noteFirstVisit(storage);
    expect(isFreeRoamOpen(storage, false)).toBe(false);
    expect(isFreeRoamOpen(storage, true)).toBe(true);
    expect(isFreeRoamOpen(storage, false)).toBe(true);
  });

  it('does not take a name made on this visit for an old save', () => {
    const storage = memory();
    noteFirstVisit(storage);
    storage.setItem('grandfun.identity', '{}');
    noteFirstVisit(storage);
    expect(isFreeRoamOpen(storage, false)).toBe(false);
  });

  it.each(['grandfun.identity', 'grandfun.wallet', 'grandfun.story'])(
    'leaves it open for whoever had %s already',
    (key) => {
      const storage = memory({ [key]: '1' });
      noteFirstVisit(storage);
      expect(storage.getItem(FREE_ROAM_KEY)).toBe('open');
      expect(isFreeRoamOpen(storage, false)).toBe(true);
    },
  );

  it('is open where nothing can be saved', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
    };
    noteFirstVisit(blocked);
    expect(isFreeRoamOpen(blocked, false)).toBe(true);
    expect(isFreeRoamOpen(null, false)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';

import {
  FREE_ROAM_KEY,
  isFreeRoamOpen,
  isUnderWay,
  isWelcomeDue,
  noteFirstVisit,
  noteWelcomed,
} from './free-roam-lock.js';

function memory(from: Record<string, string> = {}) {
  const kept = new Map(Object.entries(from));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

describe('the lock on Online Mode', () => {
  it('is shut for a new player until the introduction is over, which is given once', () => {
    const storage = memory();
    noteFirstVisit(storage);
    expect(isFreeRoamOpen(storage, false)).toBe(false);
    expect(isWelcomeDue(storage)).toBe(true);
    noteWelcomed(storage);
    expect(isFreeRoamOpen(storage, false)).toBe(true);
    expect(isWelcomeDue(storage)).toBe(false);
  });

  it('counts a career as under way after a shift or a night, not on its first morning', () => {
    expect(isUnderWay(null)).toBe(false);
    expect(isUnderWay({ day: 1, hasBeenPaid: false })).toBe(false);
    expect(isUnderWay({ day: 1, hasBeenPaid: true })).toBe(true);
    expect(isUnderWay({ day: 2, hasBeenPaid: false })).toBe(true);
  });

  it('opens for a career that is older than the introduction, and stays open after that', () => {
    const storage = memory();
    noteFirstVisit(storage);
    expect(isFreeRoamOpen(storage, false)).toBe(false);
    expect(isFreeRoamOpen(storage, true)).toBe(true);
    expect(isFreeRoamOpen(storage, false)).toBe(true);
  });

  it('does not take a name made on this visit for an old save', () => {
    const storage = memory();
    noteFirstVisit(storage);
    storage.setItem('upstart.identity', '{}');
    noteFirstVisit(storage);
    expect(isFreeRoamOpen(storage, false)).toBe(false);
  });

  it.each(['upstart.identity', 'upstart.wallet', 'upstart.story'])(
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
    noteWelcomed(blocked);
    expect(isWelcomeDue(blocked)).toBe(true);
  });
});

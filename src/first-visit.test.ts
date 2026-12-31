import { describe, expect, it } from 'vitest';

import {
  isNewPlayer,
  isStoryWelcomeDue,
  isUnderWay,
  knowsKeys,
  noteFirstVisit,
  noteWelcomed,
} from './first-visit.js';

function memory(from: Record<string, string> = {}) {
  const kept = new Map(Object.entries(from));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

describe('the first visit', () => {
  it('is over after Story Mode has told everything', () => {
    const storage = memory();
    noteFirstVisit(storage);
    expect(isNewPlayer(storage, false)).toBe(true);
    expect(knowsKeys(storage)).toBe(false);
    expect(isStoryWelcomeDue(storage)).toBe(true);
    noteWelcomed(storage, 'career');
    expect(isNewPlayer(storage, false)).toBe(false);
    expect(isStoryWelcomeDue(storage)).toBe(false);
  });

  it('leaves Story Mode its own part to tell when Online Mode was first', () => {
    const storage = memory();
    noteFirstVisit(storage);
    noteWelcomed(storage, 'free');
    expect(isNewPlayer(storage, false)).toBe(false);
    expect(knowsKeys(storage)).toBe(true);
    expect(isStoryWelcomeDue(storage)).toBe(true);
  });

  it('counts a career as under way after a shift or a night, not on its first morning', () => {
    expect(isUnderWay(null)).toBe(false);
    expect(isUnderWay({ day: 1, hasBeenPaid: false })).toBe(false);
    expect(isUnderWay({ day: 1, hasBeenPaid: true })).toBe(true);
    expect(isUnderWay({ day: 2, hasBeenPaid: false })).toBe(true);
  });

  it('is behind whoever has a career older than the introduction, for good', () => {
    const storage = memory();
    noteFirstVisit(storage);
    expect(isNewPlayer(storage, true)).toBe(false);
    expect(isNewPlayer(storage, false)).toBe(false);
  });

  it('does not take a name made on this visit for an old save', () => {
    const storage = memory();
    noteFirstVisit(storage);
    storage.setItem('upstart.identity', '{}');
    noteFirstVisit(storage);
    expect(isNewPlayer(storage, false)).toBe(true);
  });

  it.each(['upstart.identity', 'upstart.wallet', 'upstart.story'])(
    'is not this one for whoever had %s already',
    (key) => {
      const storage = memory({ [key]: '1' });
      noteFirstVisit(storage);
      expect(isNewPlayer(storage, false)).toBe(false);
    },
  );

  it('hides nothing where nothing can be saved, and tells everything', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    for (const storage of [blocked, null]) {
      noteFirstVisit(storage);
      noteWelcomed(storage, 'career');
      expect(isNewPlayer(storage, true)).toBe(false);
      expect(knowsKeys(storage)).toBe(false);
      expect(isStoryWelcomeDue(storage)).toBe(true);
    }
  });
});

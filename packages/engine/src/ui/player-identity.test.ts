import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_LOOK } from '../character/look.js';
import {
  plainName,
  figureOf,
  identityOf,
  readStoredIdentity,
  writeStoredIdentity,
} from './player-identity.js';

const OLD = { avatarId: 'female', tints: ['#112233', null, null, null, null] } as const;

function storage(entries: Readonly<Record<string, string>>): Map<string, string> {
  const kept = new Map(Object.entries(entries));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  return kept;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a stored identity', () => {
  it('saved before the creator still skips the screen and keeps its colours', () => {
    storage({ 'upstart.identity': JSON.stringify({ name: 'Sam', appearance: OLD }) });
    const identity = readStoredIdentity();
    expect(identity).toEqual({ name: 'Sam', appearance: OLD });
    expect(figureOf(identity)).toMatchObject({
      avatarId: 'female',
      look: { topColour: '#112233' },
    });
  });

  it('comes back as it was saved', () => {
    storage({});
    const identity = identityOf('Sam', {
      avatarId: 'male',
      look: { ...DEFAULT_LOOK, hair: 'mohawk', topColour: '#abcdef' },
    });
    expect(writeStoredIdentity(identity)).toBe(true);
    expect(readStoredIdentity()).toEqual(identity);
    expect(identity.appearance.tints[0]).toBe('#abcdef');
  });

  it('with a damaged look is repaired rather than thrown away', () => {
    storage({
      'upstart.identity': JSON.stringify({
        name: 'Sam',
        appearance: OLD,
        look: { hair: 'tentacles', prints: 'none' },
      }),
    });
    const look = readStoredIdentity()?.look;
    expect(look?.hair).toBe(DEFAULT_LOOK.hair);
    expect(look?.prints).toEqual([]);
    expect(look?.topColour).toBe('#112233');
  });

  it('gets the backpack everybody has, unless it was taken off since they came in', () => {
    const bare = { ...DEFAULT_LOOK, extra: 'none' } as const;
    storage({
      'upstart.identity': JSON.stringify({ name: 'Sam', appearance: OLD, look: bare }),
    });
    const returning = readStoredIdentity();
    expect(returning?.look?.extra).toBe('backpack');

    writeStoredIdentity(identityOf('Sam', { avatarId: 'female', look: bare }));
    expect(readStoredIdentity()?.look?.extra).toBe('none');
  });

  it('keeps whatever else an old save carried', () => {
    storage({
      'upstart.identity': JSON.stringify({
        name: 'Sam',
        appearance: OLD,
        look: { ...DEFAULT_LOOK, extra: 'tote' },
      }),
    });
    expect(readStoredIdentity()?.look?.extra).toBe('tote');
  });

  it('from the oldest overlay is a name and nothing else', () => {
    storage({ 'upstart.playerName': 'Sam', 'upstart.identity': 'oops' });
    expect(readStoredIdentity()).toBeNull();
    storage({ 'upstart.playerName': 'Sam' });
    expect(readStoredIdentity()?.name).toBe('Sam');
  });
});

describe('a name from the days of signing in', () => {
  const signedIn = (name: string) => {
    storage({
      'upstart.identity': JSON.stringify({ name, appearance: OLD, look: DEFAULT_LOOK }),
    });
    return readStoredIdentity();
  };

  it('is kept without its @, with the character that wears it', () => {
    expect(signedIn('@sam')?.name).toBe('sam');
    expect(signedIn('@sam')?.look?.hair).toBe(DEFAULT_LOOK.hair);
    storage({ 'upstart.playerName': '@sam' });
    expect(readStoredIdentity()?.name).toBe('sam');
  });

  it('is made up where nothing else was in it', () => {
    const name = signedIn('@')?.name ?? '';
    expect(plainName(name)).toBe(name);
  });

  it('cannot be typed either', () => {
    expect(plainName('@sam')).toBe('sam');
    expect(plainName('@ @')).toBeNull();
    expect(plainName('   ')).toBeNull();
    expect(plainName('Sam')).toBe('Sam');
    expect(plainName('sam@home')).toBe('sam@home');
  });
});

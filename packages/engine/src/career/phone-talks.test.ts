import { describe, expect, it, vi } from 'vitest';

import type { FriendLine, FriendsHost } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import type { PhonePage, PhoneRow } from './contract.js';
import { createPhoneTalks, FRIENDS_TALK } from './phone-talks.js';

const CAFE: MapPin = { id: 'cafe a', name: 'A Cafe', kind: 'cafe', x: 10, z: 20 };

function letter(id: string, from: string, unread: boolean, actions: string[] = []): PhoneRow {
  return {
    id,
    title: from,
    text: `${id} says hello`,
    meta: 'Tue 5',
    unread,
    target: null,
    actions: actions.map((label) => ({ id: label, label, blocked: null })),
    talk: {
      id: from,
      name: from,
      who: null,
      role: '',
      lines: [{ isMine: false, text: `${id} says hello` }],
    },
  };
}

function harness(first: readonly PhoneRow[]) {
  let rows = first;
  let revision = 1;
  const read = vi.fn((id: string) => {
    rows = rows.map((row) => (row.id === id ? { ...row, unread: false } : row));
    revision += 1;
  });
  const said: FriendLine[] = [];
  const names = new Map();
  let version = 1;
  const friends: FriendsHost = {
    get version() {
      return version;
    },
    names,
    lines: said,
    say: () => names.size > 0,
    pins: () => [],
    entries: () => [],
    goTo: () => false,
  };
  const talks = createPhoneTalks({
    director: {
      get revision() {
        return revision;
      },
      phone: (): readonly PhonePage[] => [
        { app: 'messages', title: 'Messages', summary: '', empty: '', unread: 0, rows },
      ],
      read,
    },
    friends,
    pins: () => [CAFE],
    clock: () => '9:41',
    signOf: () => null,
  });
  return {
    talks,
    read,
    comes(row: PhoneRow): void {
      rows = [row, ...rows];
      revision += 1;
    },
    friend(text: string, isMine = false): void {
      said.push({ id: said.length + 1, from: 'Robin', text, isMine });
      version += 1;
    },
    enter(): void {
      names.set(2, 'Robin');
      version += 1;
    },
    leave(): void {
      names.delete(2);
      version += 1;
    },
  };
}

describe('the conversations on the phone', () => {
  it('are one for each person, the oldest line first', () => {
    const { talks } = harness([letter('b', 'June', true), letter('a', 'June', false)]);
    expect(talks.list).toHaveLength(1);
    expect(talks.list[0]?.lines.map(({ text }) => text)).toEqual(['a says hello', 'b says hello']);
    expect(talks.unread).toBe(1);
  });

  it('do not announce what was there when the game began, and announce the next one once', () => {
    const { talks, comes } = harness([letter('a', 'June', true)]);
    expect(talks.take()).toBeNull();
    comes(letter('b', 'Sam', true));
    expect(talks.take()).toMatchObject({ talk: { id: 'Sam' }, text: 'b says hello' });
    expect(talks.take()).toBeNull();
    expect(talks.list[0]?.id).toBe('Sam');
  });

  it('tell the rules what has been read, and only that', () => {
    const { talks, read } = harness([letter('b', 'June', true), letter('a', 'Sam', true)]);
    talks.read('June');
    expect(read.mock.calls).toEqual([['b']]);
    expect(talks.unread).toBe(1);
    talks.read('June');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('keep the answers a story waits for, whatever came after them', () => {
    const { talks } = harness([letter('b', 'June', false), letter('a', 'June', true, ['Yes'])]);
    expect(talks.list[0]?.replies.map(({ label }) => label)).toEqual(['Yes']);
  });

  it('still lead to the place an unanswered letter is about, once another has come', () => {
    const target = { kind: 'company', companyId: 'acme' } as const;
    const asks = { ...letter('a', 'June', true, ['Yes']), target };
    const { talks } = harness([letter('b', 'June', false), asks]);
    expect(talks.list[0]?.target).toEqual(target);
  });

  it('have the friends at the top while they are here, and know a place when they get one', () => {
    const { talks, enter, friend } = harness([letter('a', 'June', false)]);
    expect(talks.list).toHaveLength(1);
    expect(talks.say('Hey')).toBe(false);
    enter();
    friend('A Cafe @10,21');
    const [room] = talks.list;
    expect(room).toMatchObject({ id: FRIENDS_TALK, name: 'Robin', unread: 1, canWrite: true });
    expect(room?.lines[0]).toMatchObject({ text: 'A Cafe', when: '9:41', place: CAFE });
    // The chat over the street has said it.
    expect(talks.take()).toMatchObject({ isShown: true, text: 'A Cafe' });
    talks.read(FRIENDS_TALK);
    expect(talks.unread).toBe(0);
    friend('On my way', true);
    expect(talks.unread).toBe(0);
  });

  it('keep the name of a friend who has gone on what they said', () => {
    const { talks, enter, leave, friend } = harness([]);
    enter();
    friend('Hey');
    leave();
    expect(talks.list).toMatchObject([{ id: FRIENDS_TALK, name: 'Robin', canWrite: false }]);
  });

  it('have what the city writes, with the place it is about', () => {
    const { talks } = harness([]);
    talks.fromCity({ from: 'A Cafe', text: 'Thank you!', kind: 'cafe', place: CAFE });
    expect(talks.take()).toMatchObject({ text: 'Thank you!', isShown: false });
    expect(talks.list[0]?.lines.map(({ place }) => place)).toEqual([null, CAFE]);
    talks.read('city A Cafe');
    expect(talks.unread).toBe(0);
  });

  it('are the same list until something happens', () => {
    const { talks, enter } = harness([letter('a', 'June', true)]);
    const before = talks.list;
    const at = talks.version;
    expect(talks.list).toBe(before);
    expect(talks.version).toBe(at);
    enter();
    expect(talks.version).toBeGreaterThan(at);
  });
});

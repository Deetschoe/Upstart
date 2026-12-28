import { parseRoomCode } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { linkTo, newRoom, roomInLink, roomsUrlFrom, searchWith, sessionOf } from './friend-link.js';

const HERE = { protocol: 'https:', host: 'game.test' };

describe('where the rooms are', () => {
  it('is wherever the page came from when nothing else is said', () => {
    expect(roomsUrlFrom(undefined, undefined, HERE)).toBe('wss://game.test/ws');
    expect(roomsUrlFrom('', '', { protocol: 'http:', host: 'localhost:1' })).toBe(
      'ws://localhost:1/ws',
    );
  });

  it('is nowhere in a build without a relay, unless it has rooms somewhere else', () => {
    expect(roomsUrlFrom(undefined, 'off', HERE)).toBeNull();
    expect(roomsUrlFrom('wss://rooms.test/ws', 'off', HERE)).toBe('wss://rooms.test/ws');
    expect(roomsUrlFrom('off', 'wss://mission.test/ws', HERE)).toBeNull();
  });
});

describe('a link', () => {
  const where = { origin: 'https://game.test', pathname: '/' };

  it('leads to the room it was made for', () => {
    const room = newRoom();
    const link = linkTo(room, where);
    expect(link).toBe(`https://game.test/?mode=free&room=${room}`);
    expect(roomInLink(new URL(link).search)).toBe(room);
  });

  it('is a different one every time', () => {
    expect(new Set(Array.from({ length: 50 }, newRoom)).size).toBe(50);
  });

  it('leads nowhere when it was cut short or made up', () => {
    const room = newRoom();
    for (const bad of ['', room.slice(1), `${room}0`, '../../etc', '<script>'.padEnd(24, 'a')]) {
      expect(roomInLink(`?mode=free&room=${encodeURIComponent(bad)}`)).toBeNull();
    }
    expect(roomInLink('?mode=free')).toBeNull();
  });

  it('is put into the address, and taken out, without losing the rest of it', () => {
    const room = newRoom();
    const search = searchWith('?time=17:30&room=old', room);
    expect(roomInLink(search)).toBe(room);
    expect(new URLSearchParams(search).get('time')).toBe('17:30');
    expect(searchWith(search, null)).toBe('?time=17%3A30&mode=free');
  });
});

describe('who a tab is', () => {
  it('stays the same through a reload', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    const session = sessionOf(storage);
    expect(sessionOf(storage)).toBe(session);
    expect(parseRoomCode(session + session)).not.toBeNull();
    kept.set([...kept.keys()][0] ?? '', 'nonsense');
    expect(sessionOf(storage)).not.toBe('nonsense');
  });

  it('is somebody where nothing can be kept', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
    };
    expect(sessionOf(blocked)).toHaveLength(12);
    expect(sessionOf(null)).toHaveLength(12);
  });
});

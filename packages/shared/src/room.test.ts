import { describe, expect, it } from 'vitest';

import { isPlainLook, plainLookOf, type PlainLook } from './look.js';
import { isJoinMessage } from './net-control.js';
import {
  createRoomCode,
  distinctName,
  friendName,
  isFriendRide,
  isPresenceMessage,
  isRoomMessage,
  parseRoomCode,
  rollRoomKey,
} from './room.js';

const fill = (bytes: Uint8Array<ArrayBuffer>): unknown => crypto.getRandomValues(bytes);

const LOOK: PlainLook = {
  version: 1,
  skin: '#d9a27c',
  build: 0.5,
  height: 0.5,
  headSize: 0.5,
  jaw: 0.5,
  nose: 0.5,
  eyeSize: 0.5,
  eyeSpacing: 0.5,
  eyeShape: 'round',
  eyeColour: '#5a7d4e',
  browWeight: 0.5,
  browAngle: 0.5,
  mouth: 'smile',
  freckles: false,
  hair: 'short',
  hairColour: '#4a2f20',
  facialHair: 'none',
  top: 'tee',
  topColour: '#2f7f86',
  bottom: 'trousers',
  bottomColour: '#39455c',
  shoeColour: '#e8e2d6',
  hat: 'none',
  hatColour: '#d9573b',
  eyewear: 'none',
  extra: 'backpack',
};

describe('the code of a room', () => {
  it('survives the trip through a link and a chat program', () => {
    const made = createRoomCode(fill);
    expect(made.code).toMatch(/^[0-9a-hjkmnp-tv-z]{24}$/u);
    expect(parseRoomCode(` ${made.code.toUpperCase()}\n`)).toEqual(made);
  });

  it('is never the same twice, and a new key keeps the room', () => {
    const codes = new Set(Array.from({ length: 200 }, () => createRoomCode(fill).code));
    expect(codes.size).toBe(200);
    const made = createRoomCode(fill);
    const rolled = rollRoomKey(made.id, fill);
    expect(rolled.id).toBe(made.id);
    expect(rolled.key).not.toBe(made.key);
  });

  it.each([null, 7, '', 'abc', 'a'.repeat(23), 'a'.repeat(25), 'u'.repeat(24), '../'.repeat(8)])(
    'refuses %j',
    (raw) => {
      expect(parseRoomCode(raw)).toBeNull();
    },
  );
});

describe('what a friend is seen as', () => {
  it('takes a look off the lists and leaves everything else behind', () => {
    const dressed = { ...LOOK, prints: [{ kind: 'image', imageId: 'holiday.jpg' }] };
    expect(isPlainLook(dressed)).toBe(false);
    const plain = plainLookOf(dressed);
    expect(isPlainLook(plain)).toBe(true);
    expect(JSON.stringify(plain)).not.toContain('holiday');
  });

  it.each([
    ['a word for a colour', { ...LOOK, topColour: 'url(//evil)' }],
    ['a slider off its end', { ...LOOK, build: 9 }],
    ['a hat nobody sells', { ...LOOK, hat: 'crown' }],
    ['a missing part', { ...LOOK, hair: undefined }],
  ])('refuses %s', (_, look) => {
    expect(isPlainLook(look)).toBe(false);
  });

  it('checks rides, presence and the two messages that carry them', () => {
    expect(isFriendRide({ kind: 'bus', paint: 3 })).toBe(true);
    expect(isFriendRide({ kind: 'tank', paint: 3 })).toBe(false);
    expect(isFriendRide({ kind: 'bus', paint: 1.5 })).toBe(false);
    expect(isPresenceMessage({ type: 'presence', ride: null })).toBe(true);
    expect(isPresenceMessage({ type: 'presence', look: LOOK, playerId: 4 })).toBe(true);
    expect(isPresenceMessage({ type: 'presence', look: { ...LOOK, note: 'hi' } })).toBe(false);
    const join = { type: 'join', name: 'Ana', schemaVersion: 1 };
    const { code } = createRoomCode(fill);
    expect(isJoinMessage({ ...join, room: code, look: LOOK })).toBe(true);
    expect(isJoinMessage({ ...join, room: 'mission' })).toBe(false);
    expect(isRoomMessage({ type: 'room', code, hostId: 1 })).toBe(true);
    expect(isRoomMessage({ type: 'room', code: 'x', hostId: 1 })).toBe(false);
  });
});

describe('names among friends', () => {
  it.each([
    ['Ana', 'Ana'],
    ['  Ana   María ', 'Ana María'],
    ['@elonmusk', 'elonmusk'],
    ['＠ @elonmusk', 'elonmusk'],
    ['\u200b@elonmusk', 'elonmusk'],
    ['\u202eanA', 'anA'],
    ['𝐀𝐧𝐚', 'Ana'],
    ['Еlоn Мusk', 'Elon Musk'],
    ['Алексей', 'Алексей'],
    ['Zoë', 'Zoë'],
    [`A${'\u0337'.repeat(40)}na`, 'A\u0337\u0337na'],
  ])('makes %j read %j', (raw, name) => {
    expect(friendName(raw)).toBe(name);
  });

  it.each(['', '   ', '@', '\u3164\u2800', '\u0000', 12, null, 'a'.repeat(500)])(
    'has nothing to call %j',
    (raw) => {
      expect(friendName(raw)).toBeNull();
    },
  );

  it('keeps a long one short, and two alike apart', () => {
    expect([...(friendName('x'.repeat(80)) ?? '')]).toHaveLength(24);
    expect(distinctName('Ana', ['Bo'])).toBe('Ana');
    expect(distinctName('Ana', ['ana'])).toBe('Ana 2');
    expect(distinctName('Bill', ['Bi11', 'Bill 2'])).toBe('Bill 3');
    expect(distinctName('Ana', ['Ana', 'Ana 2'])).toBe('Ana 3');
  });
});

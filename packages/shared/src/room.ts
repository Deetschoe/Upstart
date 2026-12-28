/**
 * A room of friends: the code that opens one, and the few messages only such a room has.
 *
 * A code is two halves. The first says **which** room and is in the address the socket opens,
 * because that is what a host routes by. The second is the **key** and only ever travels inside
 * the join message, so an address in somebody's log does not let anyone in. Rolling the key is
 * how a link is taken back while the friends already inside stay where they are.
 */

import { isNonNegativeInteger, isOneOf, isRecord } from './internal/guards.js';
import { isPlainLook, type PlainLook } from './look.js';
import type { PlayerId } from './net.js';

/** Friends, the one who invited them included. */
export const FRIEND_ROOM_CAPACITY = 8;

/** Crockford's base 32: no `i`, `l`, `o` or `u`, so a code read out loud arrives in one piece. */
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';
/** Five bits each, sixty bits a half: nobody finds a room by trying. */
export const ROOM_HALF_LENGTH = 12;
const HALF = new RegExp(`^[${ALPHABET}]{${String(ROOM_HALF_LENGTH)}}$`, 'u');

export interface RoomCode {
  readonly id: string;
  readonly key: string;
  /** Both, as they stand in a link. */
  readonly code: string;
}

/** Fills the bytes it is given: `crypto.getRandomValues`, wherever this runs. */
export type FillRandom = (bytes: Uint8Array<ArrayBuffer>) => unknown;

function randomHalf(fill: FillRandom): string {
  const bytes = new Uint8Array(ROOM_HALF_LENGTH);
  fill(bytes);
  let half = '';
  // 256 is a whole number of alphabets, so every letter is as likely as the next.
  for (const byte of bytes) half += ALPHABET.charAt(byte % ALPHABET.length);
  return half;
}

function join(id: string, key: string): RoomCode {
  return Object.freeze({ id, key, code: `${id}${key}` });
}

export function createRoomCode(fill: FillRandom): RoomCode {
  return join(randomHalf(fill), randomHalf(fill));
}

/** The same room behind a new key. */
export function rollRoomKey(id: string, fill: FillRandom): RoomCode {
  return join(id, randomHalf(fill));
}

export function isRoomId(value: unknown): value is string {
  return typeof value === 'string' && HALF.test(value);
}

/** Forgiving about what a chat program does to a link: capitals and stray spaces. */
export function parseRoomCode(raw: unknown): RoomCode | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toLowerCase();
  const id = code.slice(0, ROOM_HALF_LENGTH);
  const key = code.slice(ROOM_HALF_LENGTH);
  return isRoomId(id) && isRoomId(key) ? join(id, key) : null;
}

// ---- what a friend is seen as ---------------------------------------------------

/** The player's own car and bicycle, then whatever can be taken off the street. */
export const FRIEND_RIDES = Object.freeze([
  'car',
  'bike',
  'sedan',
  'hatch',
  'pickup',
  'van',
  'truck',
  'bus',
  'cyclist',
] as const);
export type FriendRideKind = (typeof FRIEND_RIDES)[number];

export interface FriendRide {
  readonly kind: FriendRideKind;
  /** Which of its paints, and which joke on its side. */
  readonly paint: number;
}

const MOST_PAINTS = 0xffff;

export function isFriendRide(value: unknown): value is FriendRide {
  if (!isRecord(value) || Object.keys(value).length !== 2) return false;
  const paint = value['paint'];
  return (
    isOneOf(value['kind'], FRIEND_RIDES) && isNonNegativeInteger(paint) && paint <= MOST_PAINTS
  );
}

function isPlayerId(value: unknown): value is PlayerId {
  return isNonNegativeInteger(value) && value <= 0xffff;
}

/**
 * C → S when either changes, S → C to everybody else with who it is about.
 *
 * Separate from the thirty byte snapshot because it changes a few times an hour, and separate
 * from the join because a player may dress up or get into a bus while somebody is watching.
 */
export interface PresenceMessage {
  readonly type: 'presence';
  /** The relay's word for who. Whatever a client puts here is overwritten. */
  readonly playerId?: PlayerId;
  readonly look?: PlainLook;
  /** `null` is on foot again. Left out, nothing about it has changed. */
  readonly ride?: FriendRide | null;
}

export function isPresenceMessage(value: unknown): value is PresenceMessage {
  if (!isRecord(value) || value['type'] !== 'presence') return false;
  const { playerId, look, ride } = value;
  return (
    (playerId === undefined || isPlayerId(playerId)) &&
    (look === undefined || isPlainLook(look)) &&
    (ride === undefined || ride === null || isFriendRide(ride))
  );
}

/** S → C after the ack, and again whenever the link or who looks after it changes. */
export interface RoomMessage {
  readonly type: 'room';
  /** What a link has to say to get in from now on. */
  readonly code: string;
  /** Whoever has been here longest. They can take the link back. */
  readonly hostId: PlayerId;
}

export function isRoomMessage(value: unknown): value is RoomMessage {
  return (
    isRecord(value) &&
    value['type'] === 'room' &&
    parseRoomCode(value['code']) !== null &&
    isPlayerId(value['hostId'])
  );
}

/**
 * Why a room shut the door. Codes and not prose, because each one means something else for what
 * the game does next: try again, stay alone, or ask for another link.
 */
export const ROOM_CLOSE = Object.freeze({
  /** The host rolled the key since this link was made. */
  linkClosed: 4020,
  full: 4021,
  badJoin: 4022,
  /** Opened a socket and said nothing. */
  tooLate: 4023,
  /** The page is older or newer than the relay. */
  outOfDate: 4024,
  tooMuch: 4029,
  /** The same player came back on another socket. */
  replaced: 4025,
} as const);

/** C → S from the host: the old link lets nobody in any more. */
export const RENEW_ROOM_MESSAGE = Object.freeze({ type: 'renew-room' } as const);

export function isRenewRoomMessage(value: unknown): boolean {
  return isRecord(value) && value['type'] === 'renew-room';
}

/**
 * Said now and then by somebody who is standing still, and answered word for word.
 *
 * Two fixed strings and not JSON, because a sleeping room on Cloudflare can answer a fixed
 * string without being woken, and waking it is what costs.
 */
export const KEEPALIVE_REQUEST = 'still';
export const KEEPALIVE_REPLY = 'here';

// ---- what a friend is called ----------------------------------------------------

/** Letters that are drawn as nothing at all but are not control characters. */
const BLANK_LETTERS = /[\u034f\u115f\u1160\u3164\uffa0\u2800]/gu;
const HIDDEN = /\p{C}/gu;
/** More than two marks on one letter is not a name, it is a drip down the screen. */
const PILED_MARKS = /(\p{M}{2})\p{M}+/gu;
const LEADING_AT = /^[@\s]+/u;
const LATIN = /\p{Script=Latin}/u;
const NAME_LENGTH = 24;

/** Cyrillic and Greek letters that cannot be told from a Latin one, and the one they pass for. */
const PASSES_FOR: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    (
      [
        ['аеорсухіјѕԁһӏԛԝ', 'aeopcyxijsdhlqw'],
        ['АВЕКМНОРСТУХІЈЅ', 'ABEKMHOPCTYXIJS'],
        ['οανικρ', 'oavikp'],
        ['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ', 'ABEZHIKMNOPTYX'],
      ] as const
    ).flatMap(([from, to]) => [...from].map((letter, i) => [letter, to.charAt(i)] as const)),
  ),
);

function asLatin(name: string): string {
  return [...name].map((letter) => PASSES_FOR[letter] ?? letter).join('');
}

/**
 * A name fit to float over a head among friends, or `null` when nothing is left of it.
 *
 * It cannot be made to look like an account on X (no leading `@`), cannot hide anything, and a
 * name that mixes alphabets to pass for another comes out as the one it was passing for. A name
 * wholly in Cyrillic or Greek is somebody's name and is left alone.
 */
export function friendName(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 400) return null;
  const name = raw
    // The compatibility form folds full-width and "mathematical bold" letters into plain ones,
    // the full-width @ included, so it has to come before that is looked for.
    .normalize('NFKC')
    .replace(HIDDEN, '')
    .replace(BLANK_LETTERS, '')
    .replace(PILED_MARKS, '$1')
    .replace(/\s+/gu, ' ')
    .replace(LEADING_AT, '');
  const short = [...(LATIN.test(name) ? asLatin(name) : name)]
    .slice(0, NAME_LENGTH)
    .join('')
    .trim();
  return short.length === 0 ? null : short;
}

/** The same for two names a glance would take for each other. */
export function nameSkeleton(name: string): string {
  return asLatin(name)
    .toLowerCase()
    .replace(/[\s._-]+/gu, '')
    .replace(/[1|]/gu, 'l')
    .replace(/i/gu, 'l')
    .replace(/0/gu, 'o')
    .replace(/rn/gu, 'm');
}

/** Two friends called Ana are "Ana" and "Ana 2", so nobody can pass for somebody inside. */
export function distinctName(name: string, taken: readonly string[]): string {
  const known = new Set(taken.map(nameSkeleton));
  if (!known.has(nameSkeleton(name))) return name;
  const base = [...name].slice(0, NAME_LENGTH - 2).join('');
  for (let i = 2; ; i += 1) {
    const next = `${base} ${String(i)}`;
    if (!known.has(nameSkeleton(next))) return next;
  }
}

import { describe, expect, it } from 'vitest';
import {
  NET_MAX_NAME_LENGTH,
  isAckMessage,
  isErrorMessage,
  isJoinMessage,
  isLeaveMessage,
  isPingMessage,
  isPongMessage,
  isRosterMessage,
  sanitisePlayerName,
} from './net-control.js';
import { NET_SCHEMA_VERSION } from './version.js';

// Every hostile character is built by code point rather than pasted in, on purpose: a
// literal U+202E in a source file reorders the source itself in the reviewer's editor,
// which is the very attack the sanitiser exists to stop.
const NUL = String.fromCodePoint(0x0000);
const BELL = String.fromCodePoint(0x0007);
const ZERO_WIDTH_SPACE = String.fromCodePoint(0x200b);
const LEFT_TO_RIGHT_MARK = String.fromCodePoint(0x200e);
const RIGHT_TO_LEFT_OVERRIDE = String.fromCodePoint(0x202e);
const COMBINING_ACUTE_ACCENT = String.fromCodePoint(0x0301);

describe('sanitisePlayerName', () => {
  it('trims surrounding whitespace', () => {
    expect(sanitisePlayerName('  Ada  ')).toBe('Ada');
  });

  it('collapses internal whitespace runs to a single space', () => {
    expect(sanitisePlayerName('Ada   \t  Lovelace')).toBe('Ada Lovelace');
  });

  it('deletes embedded control characters rather than replacing them', () => {
    expect(sanitisePlayerName(`a${NUL}b`)).toBe('ab');
    expect(sanitisePlayerName(`a${BELL}b`)).toBe('ab');
  });

  it('deletes newlines, which would otherwise forge a second roster line', () => {
    expect(sanitisePlayerName('Ada\nLovelace')).toBe('AdaLovelace');
  });

  it('deletes zero-width and bidi format characters', () => {
    const name = `A${ZERO_WIDTH_SPACE}d${LEFT_TO_RIGHT_MARK}a${RIGHT_TO_LEFT_OVERRIDE}`;
    expect(sanitisePlayerName(name)).toBe('Ada');
  });

  it('rejects a name made only of a bidi override', () => {
    expect(sanitisePlayerName(RIGHT_TO_LEFT_OVERRIDE)).toBeNull();
  });

  it('rejects a name that is empty or whitespace-only after sanitising', () => {
    expect(sanitisePlayerName('')).toBeNull();
    expect(sanitisePlayerName('   ')).toBeNull();
    expect(sanitisePlayerName(ZERO_WIDTH_SPACE.repeat(4))).toBeNull();
  });

  it('passes markup through as literal text, because sanitising is not escaping', () => {
    // The server bounds the string; the DOM escapes it via textContent. Adding HTML
    // escaping here would double-escape every name that reaches a correct renderer.
    expect(sanitisePlayerName('<script>alert(1)</script>')).toBe('<script>alert(1)</script>');
    expect(sanitisePlayerName('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>');
  });

  it('accepts exactly NET_MAX_NAME_LENGTH code points and rejects one more', () => {
    expect(sanitisePlayerName('a'.repeat(NET_MAX_NAME_LENGTH))).toBe(
      'a'.repeat(NET_MAX_NAME_LENGTH),
    );
    expect(sanitisePlayerName('a'.repeat(NET_MAX_NAME_LENGTH + 1))).toBeNull();
  });

  it('counts code points, not UTF-16 units, so an emoji costs one character', () => {
    const rocket = '\u{1f680}'; // a surrogate pair: two UTF-16 units, one code point
    expect(rocket.length).toBe(2);
    expect(sanitisePlayerName(rocket.repeat(NET_MAX_NAME_LENGTH))).not.toBeNull();
    expect(sanitisePlayerName(rocket.repeat(NET_MAX_NAME_LENGTH + 1))).toBeNull();
  });

  it('normalises to NFC, so the same name typed two ways compares equal', () => {
    const composed = 'é'; // é
    const decomposed = `e${COMBINING_ACUTE_ACCENT}`;
    expect(composed).not.toBe(decomposed);
    expect(sanitisePlayerName(decomposed)).toBe(sanitisePlayerName(composed));
    expect(sanitisePlayerName(decomposed)).toBe(composed);
  });

  it('rejects anything that is not a string', () => {
    expect(sanitisePlayerName(null)).toBeNull();
    expect(sanitisePlayerName(undefined)).toBeNull();
    expect(sanitisePlayerName(42)).toBeNull();
    expect(sanitisePlayerName({ name: 'Ada' })).toBeNull();
    expect(sanitisePlayerName(['Ada'])).toBeNull();
    expect(sanitisePlayerName(true)).toBeNull();
  });
});

describe('isJoinMessage', () => {
  const join = { type: 'join', name: 'Ada', schemaVersion: NET_SCHEMA_VERSION };

  it('accepts a well-formed join', () => {
    expect(isJoinMessage(join)).toBe(true);
  });

  it('accepts a stale client, which must get past the guard to be told it is stale', () => {
    expect(isJoinMessage({ ...join, schemaVersion: 999 })).toBe(true);
  });

  it('rejects a wrong-typed field', () => {
    expect(isJoinMessage({ ...join, name: 7 })).toBe(false);
    expect(isJoinMessage({ ...join, schemaVersion: '1' })).toBe(false);
    expect(isJoinMessage({ ...join, type: 'ack' })).toBe(false);
  });

  it('rejects a missing field', () => {
    expect(isJoinMessage({ type: 'join', name: 'Ada' })).toBe(false);
    expect(isJoinMessage({ type: 'join', schemaVersion: NET_SCHEMA_VERSION })).toBe(false);
    expect(isJoinMessage({ name: 'Ada', schemaVersion: NET_SCHEMA_VERSION })).toBe(false);
  });

  it('rejects a non-record', () => {
    expect(isJoinMessage(null)).toBe(false);
    expect(isJoinMessage('join')).toBe(false);
    expect(isJoinMessage([join])).toBe(false);
  });
});

describe('isAckMessage', () => {
  const ack = {
    type: 'ack',
    playerId: 7,
    instanceId: 1,
    serverTimeMs: 1_786_000_000_000,
    name: 'Ada',
  };

  it('accepts a well-formed ack', () => {
    expect(isAckMessage(ack)).toBe(true);
  });

  it('rejects a wrong-typed field', () => {
    expect(isAckMessage({ ...ack, playerId: '7' })).toBe(false);
    expect(isAckMessage({ ...ack, serverTimeMs: -1 })).toBe(false);
    expect(isAckMessage({ ...ack, name: null })).toBe(false);
  });

  it('rejects a playerId that does not fit the uint16 the wire layout reserves', () => {
    expect(isAckMessage({ ...ack, playerId: 0x10000 })).toBe(false);
  });

  it('rejects a missing field', () => {
    expect(isAckMessage({ type: 'ack', playerId: 7, instanceId: 1, serverTimeMs: 1 })).toBe(false);
    expect(isAckMessage({ type: 'ack', playerId: 7, instanceId: 1, name: 'Ada' })).toBe(false);
  });

  it('rejects a non-record', () => {
    expect(isAckMessage(undefined)).toBe(false);
    expect(isAckMessage([ack])).toBe(false);
  });
});

describe('isRosterMessage', () => {
  const roster = {
    type: 'roster',
    players: [
      { playerId: 1, name: 'Ada' },
      { playerId: 2, name: 'Grace' },
    ],
  };

  it('accepts a well-formed roster, including an empty one', () => {
    expect(isRosterMessage(roster)).toBe(true);
    expect(isRosterMessage({ type: 'roster', players: [] })).toBe(true);
  });

  it('rejects a wrong-typed field', () => {
    expect(isRosterMessage({ type: 'roster', players: {} })).toBe(false);
    expect(isRosterMessage({ type: 'roster', players: [{ playerId: 1, name: 3 }] })).toBe(false);
    expect(isRosterMessage({ type: 'roster', players: ['Ada'] })).toBe(false);
  });

  it('rejects a missing field, on the message and on an entry', () => {
    expect(isRosterMessage({ type: 'roster' })).toBe(false);
    expect(isRosterMessage({ players: roster.players })).toBe(false);
    expect(isRosterMessage({ type: 'roster', players: [{ playerId: 1 }] })).toBe(false);
    expect(isRosterMessage({ type: 'roster', players: [{ name: 'Ada' }] })).toBe(false);
  });

  it('rejects a non-record', () => {
    expect(isRosterMessage(null)).toBe(false);
    expect(isRosterMessage(roster.players)).toBe(false);
  });
});

describe('isLeaveMessage', () => {
  const leave = { type: 'leave', playerId: 3 };

  it('accepts a well-formed leave', () => {
    expect(isLeaveMessage(leave)).toBe(true);
  });

  it('rejects a wrong-typed field', () => {
    expect(isLeaveMessage({ ...leave, playerId: '3' })).toBe(false);
    expect(isLeaveMessage({ ...leave, playerId: 3.5 })).toBe(false);
    expect(isLeaveMessage({ ...leave, type: 'left' })).toBe(false);
  });

  it('rejects a missing field', () => {
    expect(isLeaveMessage({ type: 'leave' })).toBe(false);
    expect(isLeaveMessage({ playerId: 3 })).toBe(false);
  });

  it('rejects a non-record', () => {
    expect(isLeaveMessage(3)).toBe(false);
    expect(isLeaveMessage([leave])).toBe(false);
  });
});

describe('isErrorMessage', () => {
  const error = { type: 'error', reason: 'your client is out of date, reload' };

  it('accepts a well-formed error', () => {
    expect(isErrorMessage(error)).toBe(true);
  });

  it('rejects a wrong-typed field', () => {
    expect(isErrorMessage({ ...error, reason: 4001 })).toBe(false);
    expect(isErrorMessage({ ...error, reason: '' })).toBe(false);
    expect(isErrorMessage({ ...error, type: 'err' })).toBe(false);
  });

  it('rejects a missing field', () => {
    expect(isErrorMessage({ type: 'error' })).toBe(false);
    expect(isErrorMessage({ reason: 'nope' })).toBe(false);
  });

  it('rejects a non-record', () => {
    expect(isErrorMessage(null)).toBe(false);
    expect(isErrorMessage('error')).toBe(false);
  });
});

describe('appearance on the control channel', () => {
  const join = { type: 'join', name: 'Ada', schemaVersion: NET_SCHEMA_VERSION };
  const appearance = { avatarId: 'female', tints: ['#ff0044', null, null, null, null] };

  it('accepts a join without an appearance, for a client that predates the field', () => {
    expect(isJoinMessage(join)).toBe(true);
  });

  it('accepts a join carrying a valid appearance', () => {
    expect(isJoinMessage({ ...join, appearance })).toBe(true);
  });

  it('rejects a join carrying a malformed appearance', () => {
    expect(isJoinMessage({ ...join, appearance: { avatarId: 'goblin', tints: [] } })).toBe(false);
    expect(isJoinMessage({ ...join, appearance: 'male' })).toBe(false);
  });

  it('accepts a roster entry with and without an appearance', () => {
    const players = [
      { playerId: 1, name: 'Ada' },
      { playerId: 2, name: 'Grace', appearance },
    ];
    expect(isRosterMessage({ type: 'roster', players })).toBe(true);
  });

  it('rejects a roster entry with a malformed appearance', () => {
    const players = [{ playerId: 1, name: 'Ada', appearance: { avatarId: 'x', tints: [] } }];
    expect(isRosterMessage({ type: 'roster', players })).toBe(false);
  });
});

describe('isPingMessage', () => {
  const ping = { type: 'ping', sentAtMs: 1234.5 };

  it('accepts a ping, including a fractional performance.now() clock', () => {
    expect(isPingMessage(ping)).toBe(true);
    expect(isPingMessage({ type: 'ping', sentAtMs: 0 })).toBe(true);
  });

  it('rejects a wrong-typed or missing field', () => {
    expect(isPingMessage({ type: 'ping', sentAtMs: 'now' })).toBe(false);
    expect(isPingMessage({ type: 'ping', sentAtMs: Number.NaN })).toBe(false);
    expect(isPingMessage({ type: 'pong', sentAtMs: 1 })).toBe(false);
    expect(isPingMessage({ type: 'ping' })).toBe(false);
    expect(isPingMessage(null)).toBe(false);
  });
});

describe('isPongMessage', () => {
  const pong = { type: 'pong', sentAtMs: 1234.5, serverTimeMs: 1_700_000_000_000 };

  it('accepts a pong', () => {
    expect(isPongMessage(pong)).toBe(true);
  });

  it('rejects a wrong-typed or missing field', () => {
    expect(isPongMessage({ ...pong, serverTimeMs: -1 })).toBe(false);
    expect(isPongMessage({ ...pong, serverTimeMs: 1.5 })).toBe(false);
    expect(isPongMessage({ ...pong, sentAtMs: 'then' })).toBe(false);
    expect(isPongMessage({ type: 'pong', sentAtMs: 1 })).toBe(false);
    expect(isPongMessage(null)).toBe(false);
  });
});

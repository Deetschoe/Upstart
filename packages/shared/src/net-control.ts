/**
 * The control channel: the text half of the relay protocol.
 *
 * WebSocket distinguishes TEXT from BINARY frames natively, so the split is free:
 * **binary = snapshot, text = JSON control message**. No envelope byte, no discriminator
 * field, no second socket. `net.ts`'s "never JSON on this path" governs the snapshot path;
 * this is the other path, and it carries the things a fixed-stride binary frame is the
 * wrong shape for — a variable-length name sent once per join, and a roster.
 *
 * ## Versioning
 *
 * {@link import('./version.js').NET_SCHEMA_VERSION} stays **1**. Adding these types changes
 * nothing existing: no field changes meaning and no required field is added to an existing
 * type, so the rules in `version.ts` call for no bump.
 *
 * The constant nonetheless **gates the join handshake**. There is no version field anywhere
 * in `NET_SNAPSHOT_LAYOUT` — spending a byte per frame on a constant would be silly — and the
 * connection is long-lived, so the handshake is the only place a version check can live. The
 * client puts its `NET_SCHEMA_VERSION` in `join`, the server compares, and a mismatch closes
 * with a human-readable reason. That is also why {@link JoinMessage.schemaVersion} is typed
 * `number` rather than pinned to the constant, and why {@link isJoinMessage} accepts any
 * integer: a stale tab after a deploy must get past the guard in order to be told it is stale.
 */

import { isAvatarAppearance } from './avatar.js';
import type { AvatarAppearance } from './avatar.js';
import {
  isArrayOf,
  isFiniteNumber,
  isNonEmptyString,
  isNonNegativeInteger,
  isRecord,
} from './internal/guards.js';
import { isPlainLook, type PlainLook } from './look.js';
import type { InstanceId, PlayerId } from './net.js';
import { isFriendRide, isRoomId, parseRoomCode, type FriendRide } from './room.js';

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/**
 * Code points, not UTF-16 units — an emoji is one character to the player who typed it.
 * 32 is generous for a name floating over a head at 30 metres.
 */
export const NET_MAX_NAME_LENGTH = 32;

/**
 * Unicode General_Category=Other: control (Cc), format (Cf), surrogate (Cs), private use
 * (Co) and unassigned (Cn). Deleting the whole category in one pass is what closes the
 * bidi-override attack (U+202E, category Cf) without maintaining a blocklist of the
 * individual troublemakers, and it takes newlines and tabs with it.
 */
const CONTROL_OR_FORMAT = /\p{C}/gu;

/** Any remaining whitespace run, including the exotic spaces, collapses to one ASCII space. */
const WHITESPACE_RUN = /\s+/gu;

/**
 * Bound an attacker-controlled name, or reject it. Returns the name the whole instance will
 * see, so the server echoes this back in `ack` rather than what the client sent.
 *
 * **Sanitising is not escaping.** `"<script>alert(1)</script>"` comes out of here as that
 * literal string, on purpose. The server's job is to bound the text — normal form, no
 * invisible characters, a length — and escaping is the renderer's job, done at the DOM with
 * `textContent` (or `canvas.fillText`), where the browser knows what a delimiter is. Do not
 * add HTML escaping here: it would double-escape every name that reaches a correct renderer,
 * and it would not make an incorrect `innerHTML` renderer safe.
 */
export function sanitisePlayerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // NFC first: strip-then-normalise could recombine into something we already inspected.
  const name = raw
    .normalize('NFC')
    .replace(CONTROL_OR_FORMAT, '')
    .replace(WHITESPACE_RUN, ' ')
    .trim();
  if (name.length === 0) return null;
  if ([...name].length > NET_MAX_NAME_LENGTH) return null;
  return name;
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/**
 * C → S, once, before any snapshot is accepted.
 *
 * `appearance` is optional with a documented default ({@link DEFAULT_AVATAR_APPEARANCE}
 * on the relay), so its addition needs no `NET_SCHEMA_VERSION` bump under the rules in
 * `version.ts`. A *present but invalid* appearance is a distinct case: the relay closes
 * the connection rather than silently dressing the player in the default, because a
 * malformed appearance is either a broken client or an attack, and both deserve to hear
 * about it (goal 01 Step 10: "drop the connection rather than the field").
 */
export interface JoinMessage {
  readonly type: 'join';
  readonly name: string;
  readonly schemaVersion: number;
  readonly appearance?: AvatarAppearance;
  /** The whole code of a room of friends. Absent for the open Mission. */
  readonly room?: string;
  /** What friends see of this player: see `room.ts`. Only a room of friends passes them on. */
  readonly look?: PlainLook;
  readonly ride?: FriendRide;
  /**
   * The same twelve letters every time this visit connects, known to nobody else: somebody
   * whose connection dropped gets their own place back and not a second one beside it.
   */
  readonly session?: string;
}

export function isJoinMessage(value: unknown): value is JoinMessage {
  if (!isRecord(value)) return false;
  return (
    value['type'] === 'join' &&
    isNonEmptyString(value['name']) &&
    isNonNegativeInteger(value['schemaVersion']) &&
    (value['appearance'] === undefined || isAvatarAppearance(value['appearance'])) &&
    (value['room'] === undefined || parseRoomCode(value['room']) !== null) &&
    (value['session'] === undefined || isRoomId(value['session'])) &&
    isSeenAs(value)
  );
}

function isSeenAs(value: Record<string, unknown>): boolean {
  return (
    (value['look'] === undefined || isPlainLook(value['look'])) &&
    (value['ride'] === undefined || isFriendRide(value['ride']))
  );
}

/** S → C, answering a `join`. `name` is the *sanitised* name, so the client shows what everyone else sees. */
export interface AckMessage {
  readonly type: 'ack';
  readonly playerId: PlayerId;
  readonly instanceId: InstanceId;
  readonly serverTimeMs: number;
  readonly name: string;
}

export function isAckMessage(value: unknown): value is AckMessage {
  if (!isRecord(value)) return false;
  const playerId = value['playerId'];
  return (
    value['type'] === 'ack' &&
    isNonNegativeInteger(playerId) &&
    playerId <= 0xffff &&
    isNonNegativeInteger(value['instanceId']) &&
    isNonNegativeInteger(value['serverTimeMs']) &&
    isNonEmptyString(value['name'])
  );
}

/**
 * One line of the roster. `appearance` is the relay-validated appearance from that
 * player's `join`; absent for a client that predates the field, in which case the
 * renderer uses {@link DEFAULT_AVATAR_APPEARANCE}.
 */
export interface RosterEntry {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly appearance?: AvatarAppearance;
  readonly look?: PlainLook;
  readonly ride?: FriendRide;
}

export function isRosterEntry(value: unknown): value is RosterEntry {
  if (!isRecord(value)) return false;
  const playerId = value['playerId'];
  return (
    isNonNegativeInteger(playerId) &&
    playerId <= 0xffff &&
    isNonEmptyString(value['name']) &&
    (value['appearance'] === undefined || isAvatarAppearance(value['appearance'])) &&
    isSeenAs(value)
  );
}

/** S → C, on join and on every subsequent join or leave. The whole list, never a diff. */
export interface RosterMessage {
  readonly type: 'roster';
  readonly players: readonly RosterEntry[];
}

export function isRosterMessage(value: unknown): value is RosterMessage {
  if (!isRecord(value)) return false;
  return value['type'] === 'roster' && isArrayOf(value['players'], isRosterEntry);
}

/** S → C. The id is freed and reused, so the client must drop its avatar on this, not on a timeout. */
export interface LeaveMessage {
  readonly type: 'leave';
  readonly playerId: PlayerId;
}

export function isLeaveMessage(value: unknown): value is LeaveMessage {
  if (!isRecord(value)) return false;
  const playerId = value['playerId'];
  return value['type'] === 'leave' && isNonNegativeInteger(playerId) && playerId <= 0xffff;
}

/**
 * C → S, every few seconds, to measure the client/relay clock offset from round trips.
 *
 * Distinct from the WebSocket protocol-level ping the relay sends for liveness: that one
 * keeps proxies and peers honest, this one measures time. Conflating them would couple
 * liveness policy to sampling rate. `sentAtMs` is the client's own clock and is only ever
 * echoed back — the relay never interprets it, so it may be a `performance.now()` float.
 */
export interface PingMessage {
  readonly type: 'ping';
  readonly sentAtMs: number;
}

export function isPingMessage(value: unknown): value is PingMessage {
  if (!isRecord(value)) return false;
  return value['type'] === 'ping' && isFiniteNumber(value['sentAtMs']);
}

/** S → C, answering a `ping`. `sentAtMs` is echoed verbatim so the client can match pairs. */
export interface PongMessage {
  readonly type: 'pong';
  readonly sentAtMs: number;
  /** Relay clock at the moment of the echo, epoch milliseconds. */
  readonly serverTimeMs: number;
}

export function isPongMessage(value: unknown): value is PongMessage {
  if (!isRecord(value)) return false;
  return (
    value['type'] === 'pong' &&
    isFiniteNumber(value['sentAtMs']) &&
    isNonNegativeInteger(value['serverTimeMs'])
  );
}

/** S → C, immediately before a close. `reason` is shown to the player, so it is prose, not a code. */
export interface ErrorMessage {
  readonly type: 'error';
  readonly reason: string;
}

export function isErrorMessage(value: unknown): value is ErrorMessage {
  if (!isRecord(value)) return false;
  return value['type'] === 'error' && isNonEmptyString(value['reason']);
}

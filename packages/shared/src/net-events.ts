/**
 * The event channel: discrete gameplay facts on the existing socket.
 *
 * The 15 Hz binary frame is lossy-in-effect state — latest wins, a dropped frame costs
 * smoothness only. Events are the opposite: discrete facts (a punch, a burst, a grant)
 * that must arrive exactly once, in one order, for everyone. TCP already gives
 * reliability and ordering, so events are JSON text frames on the existing socket with a
 * **server-assigned** monotonic `seq`. State never rides events; events never ride the
 * snapshot.
 *
 * The consistency model is echo-based: the relay broadcasts every accepted event to every
 * joined member, **sender included**, and the sender applies its own event when the echo
 * arrives. Parts that need local prediction (combat) must say so explicitly. The one
 * deliberate variation: `vehicle_deny` (see `vehicle-events.ts`) is sent to the requester
 * alone rather than broadcast — a refusal is not a fact the room needs. And a
 * {@link DirectEvent} is no fact for the room at all: it goes to one player and its sender.
 *
 * ## Versioning
 *
 * Events are additive text messages and never bump {@link
 * import('./version.js').NET_SCHEMA_VERSION} on their own. The version is 2 because the
 * animation-sync part repacked the snapshot's `state` byte — the goal's one batched bump,
 * per `goals/multiplayer-gameplay/README.md`.
 */

import { isNonEmptyString, isNonNegativeInteger, isOneOf, isRecord } from './internal/guards.js';
import type { PlayerId } from './net.js';

/**
 * Code points a chat line may carry, counted the way {@link sanitiseChatText} counts them.
 *
 * 256 is a couple of sentences — the shell's own input stops at 140, so this bound only
 * ever bites a client that skipped the field, which is exactly the client it exists for.
 */
export const NET_MAX_CHAT_LENGTH = 256;

/**
 * The chat-specific rate limit: {@link NET_CHAT_RATE_LIMIT} messages per
 * {@link NET_CHAT_RATE_WINDOW_MS}. A sub-limit of the event sub-limit, because chat is the
 * one event a hostile client can fill with arbitrary text bound for everyone's log —
 * three lines in five seconds is a conversation, thirty is a hose. Exceeding it drops the
 * message and answers the sender with a targeted {@link ChatRefusedEvent}: chat is the one
 * place silence reads as a bug.
 */
export const NET_CHAT_RATE_LIMIT = 3;
export const NET_CHAT_RATE_WINDOW_MS = 5000;

/** Same categories {@link sanitisePlayerName} deletes, restated because that constant is
 * file-local there: control, format, surrogate, private-use and unassigned. */
const CHAT_CONTROL_OR_FORMAT = /\p{C}/gu;
const CHAT_WHITESPACE_RUN = /\s+/gu;

/**
 * Bound an attacker-controlled chat line, or reject it — `sanitisePlayerName`'s shape at
 * chat's length. NFC first, the whole `\p{C}` category deleted, whitespace runs collapsed,
 * empty and over-{@link NET_MAX_CHAT_LENGTH} rejected (rejected, not truncated: a message
 * cut mid-sentence misquotes its author).
 *
 * **Sanitising is not escaping**, exactly as for names: `<img src=x onerror=alert(1)>`
 * comes out as that literal string on purpose, and the renderer's `textContent` is what
 * keeps it text. Do not add HTML escaping here.
 */
export function sanitiseChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw
    .normalize('NFC')
    .replace(CHAT_CONTROL_OR_FORMAT, '')
    .replace(CHAT_WHITESPACE_RUN, ' ')
    .trim();
  if (text.length === 0) return null;
  if ([...text].length > NET_MAX_CHAT_LENGTH) return null;
  return text;
}

/**
 * One chat line. C → S it carries what the player typed; S → C the relay has already run
 * {@link sanitiseChatText} over it and rebuilt the event, so the broadcast text is bounded
 * whatever arrived. Rendered as `name: text` with the name resolved from the roster by the
 * envelope's `senderId` — never from the payload, which does not carry one.
 */
export interface ChatEvent extends GameEvent {
  readonly kind: 'chat';
  readonly text: string;
}

export function isChatEvent(value: unknown): value is ChatEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'chat' && isNonEmptyString(value['text']);
}

/**
 * S → C, to the throttled sender alone: the message was dropped by the chat rate limit.
 * Targeted rather than broadcast for the same reason `vehicle_deny` is — a refusal is not
 * a fact the room needs — and it exists at all because a silently eaten chat line reads as
 * a bug, not as a limit.
 */
export interface ChatRefusedEvent extends GameEvent {
  readonly kind: 'chat_refused';
}

export function isChatRefusedEvent(value: unknown): value is ChatRefusedEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'chat_refused';
}

/**
 * One line for one player, and for nobody else in the room.
 *
 * C → S it says who it is for, twice: `to` is where it goes, and `name` who the sender believes
 * is there. Ids are handed out again, so between somebody leaving and the sender hearing of it
 * the same number can already be a stranger; where the two disagree it goes nowhere. S → C the
 * server has rebuilt it around {@link sanitiseChatText}, and sends it to that player and back to
 * the sender, whose echo it is. It counts against {@link NET_CHAT_RATE_LIMIT} together with
 * {@link ChatEvent}, and over that is answered with the same {@link ChatRefusedEvent}.
 *
 * A server that forwards kinds it does not know must never see this as one of them: whatever has
 * this `kind` and is not a {@link isDirectEvent} is dropped.
 */
export interface DirectEvent extends GameEvent {
  readonly kind: typeof DIRECT_KIND;
  readonly to: PlayerId;
  readonly name: string;
  readonly text: string;
}

export const DIRECT_KIND = 'direct';

export function isDirectEvent(value: unknown): value is DirectEvent {
  if (!isRecord(value)) return false;
  const to = value['to'];
  return (
    value['kind'] === DIRECT_KIND &&
    isNonNegativeInteger(to) &&
    to <= 0xffff &&
    isNonEmptyString(value['name']) &&
    isNonEmptyString(value['text'])
  );
}

/** S → C, to the sender alone: whoever a {@link DirectEvent} was for is not there any more. */
export interface DirectLostEvent extends GameEvent {
  readonly kind: 'direct_lost';
}

export function isDirectLostEvent(value: unknown): value is DirectLostEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'direct_lost';
}

/**
 * How many events one member may send per second before the relay starts dropping them.
 *
 * A sub-limit of the 60/s message cap, so a chatty client cannot starve its own
 * snapshots. Exceeding it drops the event, never the socket — events are gameplay, and a
 * close over an enthusiastic brawl is worse than a lost punch.
 */
export const NET_EVENT_RATE_LIMIT_PER_S = 10;

/**
 * One gameplay event. This file *starts* the shape — a `kind` discriminator and nothing
 * else — and the gameplay parts (animation, vehicles, combat, world state) narrow it into
 * a discriminated union as they land. Until then any record with a non-empty `kind`
 * passes {@link isGameEvent}, which is deliberate: the relay forwards events it does not
 * understand, because interpreting them is the clients' job.
 */
export interface GameEvent {
  readonly kind: string;
}

export function isGameEvent(value: unknown): value is GameEvent {
  if (!isRecord(value)) return false;
  return isNonEmptyString(value['kind']);
}

/**
 * The clips a swing event may name. An **allowlist**, not a passthrough: the animator can
 * also play `death`, and a network-driven animator without an allowlist lets any client
 * puppet fake deaths on other people's screens.
 */
export const SWING_CLIPS = ['punch', 'punchCombo'] as const;
export type SwingEventClip = (typeof SWING_CLIPS)[number];

/**
 * One swing thrown by the sender — emitted per swing *start*, never per contact, so the
 * sustained rate cannot exceed roughly one per second per player (a swing boundary cannot
 * come faster than the jab clip allows). The receiver plays the clip and infers the
 * combo's repeated contacts from it, exactly as the local animator does.
 */
export interface SwingEvent extends GameEvent {
  readonly kind: 'swing';
  readonly clip: SwingEventClip;
}

export function isSwingEvent(value: unknown): value is SwingEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'swing' && isOneOf(value['clip'], SWING_CLIPS);
}

/**
 * The sender's horn starts, or is let go of. Which horn that is, everybody knows from what the
 * sender drives. Whoever does not know the event ignores it.
 */
export interface HornEvent extends GameEvent {
  readonly kind: 'horn';
  readonly isOn: boolean;
}

export function isHornEvent(value: unknown): value is HornEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'horn' && typeof value['isOn'] === 'boolean';
}

/**
 * C → S. No `seq` and no `senderId` — the server owns both. A client that includes
 * either anyway is ignored on those fields: the relay stamps identity from the socket,
 * exactly as it does for snapshots.
 */
export interface ClientEventMessage {
  readonly type: 'event';
  readonly event: GameEvent;
}

export function isClientEventMessage(value: unknown): value is ClientEventMessage {
  if (!isRecord(value)) return false;
  return value['type'] === 'event' && isGameEvent(value['event']);
}

/**
 * S → C. `seq` is instance-wide and strictly increasing in arrival order, so every
 * client sees every event in the same order — and a late joiner can cheaply tell how
 * stale its world knowledge is. `senderId` is stamped by the relay from the socket the
 * event arrived on, never trusted from the payload.
 */
export interface GameEventEnvelope {
  readonly type: 'event';
  readonly seq: number;
  readonly senderId: PlayerId;
  readonly event: GameEvent;
}

export function isGameEventEnvelope(value: unknown): value is GameEventEnvelope {
  if (!isRecord(value)) return false;
  const senderId = value['senderId'];
  return (
    value['type'] === 'event' &&
    isNonNegativeInteger(value['seq']) &&
    isNonNegativeInteger(senderId) &&
    senderId <= 0xffff &&
    isGameEvent(value['event'])
  );
}

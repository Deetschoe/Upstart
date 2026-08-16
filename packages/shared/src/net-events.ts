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
 * alone rather than broadcast — a refusal is not a fact the room needs.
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

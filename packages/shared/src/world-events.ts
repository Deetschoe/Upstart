/**
 * Shared world objects: trash bags, and the food and drink that fall out of them.
 *
 * The authority model (`goals/multiplayer-gameplay/README.md`) makes world objects
 * **server-arbitrated**: which objects exist, how many hits a bag has left and who got the
 * sandwich are all decided by the relay, because they are the places two clients can
 * disagree about something a player can win. Everything here rides the Part 01 event
 * channel — these are `GameEvent` payloads, sequenced by the server's `seq` — plus one
 * control message, `world`, that hands a late joiner the world as it *is*.
 *
 * Client → server intents: {@link ObjectSpawnRequest}, {@link ObjectHitEvent},
 * {@link PickupRequestEvent}. Server → client facts: {@link ObjectSpawnEvent},
 * {@link ObjectShrinkEvent}, {@link ObjectBurstEvent}, {@link ObjectRemovedEvent}.
 * Bag *hit counts* live only on the server — clients see shrinks and a burst, never
 * `hitsLeft`, which is all the eye ever got locally anyway.
 */

import {
  isArrayOf,
  isFiniteNumber,
  isNonNegativeInteger,
  isOneOf,
  isRecord,
} from './internal/guards.js';
import type { PlayerId } from './net.js';
import { isVehicleStateEntry } from './vehicle-events.js';
import type { VehicleStateEntry } from './vehicle-events.js';

/** Everything the server will arbitrate. `building` is deliberately absent: placed
 * buildings are session-local per `docs/GAMEPLAY.md`, and sharing them is a delta-schema
 * change, not an event. */
export const WORLD_OBJECT_KINDS = Object.freeze(['trash', 'food', 'drink'] as const);
export type WorldObjectKind = (typeof WORLD_OBJECT_KINDS)[number];

/**
 * The `senderId` the relay stamps on world facts it authors itself.
 *
 * World facts share the one event `seq` stream, so they wear the same envelope as player
 * events — which requires a `senderId`. Real ids are assigned lowest-free under
 * `NET_INSTANCE_CAP` (30), so the top of the uint16 range can never name a player; using
 * it means the relay never impersonates one. The player who *caused* a fact, where one
 * exists, travels in the payload (`takenBy`), never in the envelope.
 */
export const WORLD_SENDER_ID: PlayerId = 0xffff;

/**
 * Every event kind the world arbiter owns. The relay consumes these instead of blind-
 * relaying them — crucially including the server-to-client kinds, so a hostile client
 * cannot forge a burst or a grant by sending one.
 */
export const WORLD_EVENT_KINDS = Object.freeze([
  'object_spawn',
  'object_hit',
  'object_shrink',
  'object_burst',
  'pickup_request',
  'object_removed',
] as const);

/** Server-assigned, positive, never reused within a process lifetime (plain counter). */
function isObjectId(value: unknown): value is number {
  return isNonNegativeInteger(value) && value > 0;
}

/** S → C. A new object exists. `y` is advisory — the client's own ground probe wins. */
export interface ObjectSpawnEvent {
  readonly kind: 'object_spawn';
  readonly objectId: number;
  readonly objectKind: WorldObjectKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function isObjectSpawnEvent(value: unknown): value is ObjectSpawnEvent {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'object_spawn' &&
    isObjectId(value['objectId']) &&
    isOneOf(value['objectKind'], WORLD_OBJECT_KINDS) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z'])
  );
}

/**
 * C → S. `/trash`, `/food` and `/drink` propose a spawn at a client-authored position —
 * placement is movement-adjacent and stays client-authored. Same `kind` as the fact; the
 * server assigns the id and re-broadcasts, and any id a client smuggles in is ignored.
 */
export interface ObjectSpawnRequest {
  readonly kind: 'object_spawn';
  readonly objectKind: WorldObjectKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function isObjectSpawnRequest(value: unknown): value is ObjectSpawnRequest {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'object_spawn' &&
    isOneOf(value['objectKind'], WORLD_OBJECT_KINDS) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z'])
  );
}

/** C → S. A punch connected with this bag, claims the sender. The server bounds-checks. */
export interface ObjectHitEvent {
  readonly kind: 'object_hit';
  readonly objectId: number;
}

/** S → C. The bag took a hit and survived: apply one visual shrink step. */
export interface ObjectShrinkEvent {
  readonly kind: 'object_shrink';
  readonly objectId: number;
}

/** S → C. The bag is gone. Its drop arrives as its own {@link ObjectSpawnEvent}. */
export interface ObjectBurstEvent {
  readonly kind: 'object_burst';
  readonly objectId: number;
}

/** C → S. The sender is standing on this pickup and has a free slot. First valid wins. */
export interface PickupRequestEvent {
  readonly kind: 'pickup_request';
  readonly objectId: number;
}

function isKindAndObjectId(value: unknown, kind: string): value is Record<string, unknown> {
  return isRecord(value) && value['kind'] === kind && isObjectId(value['objectId']);
}

export function isObjectHitEvent(value: unknown): value is ObjectHitEvent {
  return isKindAndObjectId(value, 'object_hit');
}

export function isObjectShrinkEvent(value: unknown): value is ObjectShrinkEvent {
  return isKindAndObjectId(value, 'object_shrink');
}

export function isObjectBurstEvent(value: unknown): value is ObjectBurstEvent {
  return isKindAndObjectId(value, 'object_burst');
}

export function isPickupRequestEvent(value: unknown): value is PickupRequestEvent {
  return isKindAndObjectId(value, 'pickup_request');
}

/**
 * S → C. The object no longer exists. `takenBy` names the one player whose inventory it
 * entered, or `null` when it simply expired — which is the loser's whole UX in a pickup
 * race: the cube vanishes underfoot.
 */
export interface ObjectRemovedEvent {
  readonly kind: 'object_removed';
  readonly objectId: number;
  readonly takenBy: PlayerId | null;
}

export function isObjectRemovedEvent(value: unknown): value is ObjectRemovedEvent {
  if (!isKindAndObjectId(value, 'object_removed')) return false;
  const takenBy = value['takenBy'];
  return takenBy === null || (isNonNegativeInteger(takenBy) && takenBy <= 0xffff);
}

/**
 * One live object in the catch-up. `shrinks` is the *visual* — how many shrink steps a
 * half-punched bag has taken — not the server's secret `hitsLeft`. Always `0` for pickups.
 */
export interface WorldObjectState {
  readonly objectId: number;
  readonly objectKind: WorldObjectKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly shrinks: number;
}

export function isWorldObjectState(value: unknown): value is WorldObjectState {
  if (!isRecord(value)) return false;
  return (
    isObjectId(value['objectId']) &&
    isOneOf(value['objectKind'], WORLD_OBJECT_KINDS) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z']) &&
    isNonNegativeInteger(value['shrinks'])
  );
}

/**
 * S → C control message: the whole live world, once, at join. `seq` is the event sequence
 * the snapshot was taken at, so a client can ignore any event at or below it — though the
 * relay sends this in the same synchronous block as the `ack`, so nothing stale can
 * follow it on an ordered socket. `vehicles` is the Part 03 seam this message shipped
 * with, now carrying every shared car and its occupied seats — see `vehicle-events.ts`.
 */
export interface WorldMessage {
  readonly type: 'world';
  readonly seq: number;
  readonly objects: readonly WorldObjectState[];
  readonly vehicles: readonly VehicleStateEntry[];
}

export function isWorldMessage(value: unknown): value is WorldMessage {
  if (!isRecord(value)) return false;
  return (
    value['type'] === 'world' &&
    isNonNegativeInteger(value['seq']) &&
    isArrayOf(value['objects'], isWorldObjectState) &&
    isArrayOf(value['vehicles'], isVehicleStateEntry)
  );
}

// ---------------------------------------------------------------------------
// Ring placement — the one piece of trash-field math both sides run
// ---------------------------------------------------------------------------

export interface RingSpot {
  readonly x: number;
  readonly z: number;
}

export interface ScatterRingOptions {
  readonly count: number;
  readonly centreX: number;
  readonly centreZ: number;
  readonly innerRadiusM: number;
  readonly outerRadiusM: number;
  /** Two draws per spot, in order: angle jitter, then radius. Fix it to fix the field. */
  readonly rng: () => number;
}

/**
 * Even angular spacing with a jitter, rather than pure random: uniform random on a disc
 * clumps, and a clump of trash bags looks like a bug rather than like litter. Extracted
 * from the trash field's construction so the server can seed the same street the client
 * used to scatter for itself — positions on the wire are the contract, and this is how
 * they are made.
 */
export function scatterTrashRing(options: ScatterRingOptions): readonly RingSpot[] {
  const { count, centreX, centreZ, innerRadiusM, outerRadiusM, rng } = options;
  const spots: RingSpot[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = ((index + rng()) / count) * Math.PI * 2;
    const radius = innerRadiusM + rng() * (outerRadiusM - innerRadiusM);
    spots.push({ x: centreX + Math.sin(angle) * radius, z: centreZ + Math.cos(angle) * radius });
  }
  return spots;
}

/**
 * Applies the relay's world facts to the trash field, and speaks its intents.
 *
 * This is the client half of `server/src/world.ts`: the arbiter owns which objects exist,
 * how many hits a bag has left and who got the sandwich; this module owns nothing — it
 * routes. Punches and walk-overs leave through the {@link TrashRemotePort} it installs,
 * and every change to the street arrives back as a server-sequenced fact, our own echoes
 * included, which is the Part 01 consistency model doing exactly what it was built for.
 *
 * The shell owns the socket — `packages/engine` has no business opening one — so the wire
 * arrives here as {@link WorldEventSource}, a structural sliver of `RelayClient` that a
 * test can fake with three arrays.
 */

import type {
  GameEvent,
  GameEventEnvelope,
  ObjectHitEvent,
  ObjectSpawnRequest,
  PickupRequestEvent,
  PlayerId,
  WorldMessage,
} from '@grandfun/shared';
import {
  isObjectBurstEvent,
  isObjectRemovedEvent,
  isObjectShrinkEvent,
  isObjectSpawnEvent,
} from '@grandfun/shared';

import type { Inventory } from './inventory.js';
import type { TrashField } from './trash.js';

/**
 * How often the field may ask for a pickup, per second.
 *
 * Standing on a cube retries every frame; five a second is plenty to win a race while
 * keeping a full-inventory client circling a cube from spending the relay's 10/s event
 * budget on refusals.
 */
export const WORLD_PICKUP_REQUEST_RATE_PER_S = 5;

/** The sliver of `RelayClient` this module needs. Structural, so tests fake it flat. */
export interface WorldEventSource {
  readonly playerId: PlayerId;
  sendEvent(event: GameEvent): void;
  onEvent(listener: (envelope: GameEventEnvelope) => void): void;
  onWorld(listener: (message: WorldMessage) => void): void;
}

export interface WorldSyncOptions {
  readonly field: TrashField;
  readonly inventory: Inventory;
  readonly client: WorldEventSource;
  /** Injectable clock for the pickup throttle. Defaults to `Date.now`. */
  readonly now?: () => number;
}

/**
 * Attach the field to the relay's world. Lives for the connection: `RelayClient`
 * listeners die with their socket, and a reconnect wires a fresh sync onto the same field
 * — `attachRemote` resets it for the catch-up that follows.
 */
export function createWorldSync(options: WorldSyncOptions): void {
  const { field, inventory, client } = options;
  const now = options.now ?? Date.now;

  let nextPickupAtMs = Number.NEGATIVE_INFINITY;

  field.attachRemote({
    hit: (objectId) => {
      const event: ObjectHitEvent = { kind: 'object_hit', objectId };
      client.sendEvent(event);
    },
    pickup: (objectId) => {
      const atMs = now();
      if (atMs < nextPickupAtMs) return;
      nextPickupAtMs = atMs + 1000 / WORLD_PICKUP_REQUEST_RATE_PER_S;
      const event: PickupRequestEvent = { kind: 'pickup_request', objectId };
      client.sendEvent(event);
    },
    spawn: (kind, x, y, z) => {
      const event: ObjectSpawnRequest = { kind: 'object_spawn', objectKind: kind, x, y, z };
      client.sendEvent(event);
    },
  });

  client.onEvent(({ event }) => {
    if (isObjectSpawnEvent(event)) {
      field.remoteSpawn(event.objectId, event.objectKind, event.x, event.y, event.z);
      return;
    }
    if (isObjectShrinkEvent(event)) {
      field.remoteShrink(event.objectId);
      return;
    }
    if (isObjectBurstEvent(event)) {
      field.remoteBurst(event.objectId);
      return;
    }
    if (isObjectRemovedEvent(event)) {
      const kind = field.remoteRemove(event.objectId);
      // The grant. Only the named taker banks it, and `add` re-checks fullness: a bag
      // that filled while the request was in flight forfeits the item — the server is
      // told nothing, which at 100 ms windows is invisible.
      if (event.takenBy === client.playerId && kind !== null) {
        inventory.add(kind);
      }
    }
  });

  // The catch-up. Staleness needs no bookkeeping here: the relay sends `world` in the
  // same synchronous block as the `ack`, so on an ordered socket every event after it
  // carries a `seq` above the catch-up's — and `remoteSpawn` is idempotent by objectId
  // anyway, so a replayed catch-up applies once.
  client.onWorld((message) => {
    for (const object of message.objects) {
      field.remoteSpawn(
        object.objectId,
        object.objectKind,
        object.x,
        object.y,
        object.z,
        object.shrinks,
      );
    }
  });
}

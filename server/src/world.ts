/**
 * The world arbiter: the relay's scoreboard for shared objects.
 *
 * The relay stays a relay — it does not simulate the trash loop, it *arbitrates* the three
 * places two clients can disagree about it: which objects exist, how many hits a bag has
 * left, and who got the sandwich. Randomness (hit counts, drop kinds) lives here for the
 * same reason: a client rolling its own dice is two worlds again.
 *
 * Everything this module says to clients rides the Part 01 event channel through the
 * `broadcast` the relay hands it, so world facts share the one instance-wide `seq` with
 * player events — which is what makes the late-join catch-up's "ignore anything at or
 * below this seq" check meaningful.
 */

import type {
  GameEvent,
  ObjectBurstEvent,
  ObjectRemovedEvent,
  ObjectShrinkEvent,
  ObjectSpawnEvent,
  PlayerId,
  WorldMessage,
  WorldObjectKind,
} from '@grandfun/shared';
import {
  TILE_SIZE_M,
  isObjectHitEvent,
  isObjectSpawnRequest,
  isPickupRequestEvent,
  scatterTrashRing,
  tileOriginLocal,
  WORLD_EVENT_KINDS,
} from '@grandfun/shared';

/**
 * The registry cap. A bounded world is what keeps the relay's memory flat against the
 * ~0 MB/min budget: the 257th spawn expires the oldest object, whatever it is.
 */
export const MAX_WORLD_OBJECTS = 256;

/**
 * Dropped and spawned food and drink live five minutes, then expire with `takenBy: null`.
 * Bags persist until burst — a street that stays punched-out is Part 06's spawn-spreading
 * problem, not a leak, because bags are capped by {@link MAX_WORLD_OBJECTS} like
 * everything else.
 */
export const WORLD_FOOD_TTL_MS = 5 * 60_000;

/**
 * How far from a bag a claimed hit is still believed, in metres.
 *
 * `PUNCH_REACH_M` is 1.9; the rest is generosity for interpolation delay and snapshot
 * skew — the same bound philosophy Part 04 uses. This caps what a hostile client can do,
 * it does not simulate combat twice.
 */
export const WORLD_HIT_RANGE_M = 10;

/** The seeded field: same count and ring as the client's own offline scatter. */
export const WORLD_SEED_BAGS = 14;
const SEED_INNER_RADIUS_M = 8;
const SEED_OUTER_RADIUS_M = 34;

/**
 * The instance spawn: the centre of the runtime's `CITY_SPAWN_TILE` (-1, 6) in
 * `packages/engine/src/runtime/runtime.ts`. Duplicated here rather than shared because
 * the lint rule against `server` importing `engine` is right — and drift is loudly
 * visible: the bags scatter around the wrong corner of the Mission.
 */
export const SPAWN_TILE_X = -1;
export const SPAWN_TILE_Z = 6;

/** Same band as the client's offline bags — `trash.ts`'s MIN_HITS..MAX_HITS. */
const MIN_HITS = 2;
const MAX_HITS = 4;

/** Slightly more food than drink, exactly as the client rolled offline. */
const FOOD_DROP_CHANCE = 0.6;

const WORLD_KIND_SET: ReadonlySet<string> = new Set(WORLD_EVENT_KINDS);

interface WorldObject {
  readonly objectId: number;
  readonly objectKind: WorldObjectKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Server secret. Clients see shrinks and a burst, never this. */
  hitsLeft: number;
  /** The visual mirror of the secret, carried into the catch-up. */
  shrinks: number;
  readonly spawnedAtMs: number;
}

export interface WorldArbiterDeps {
  /** Wraps the relay's envelope: stamps `WORLD_SENDER_ID`, assigns `seq`, broadcasts. */
  readonly broadcast: (event: GameEvent) => void;
  /** The last `seq` assigned, for the catch-up's staleness line. */
  readonly currentSeq: () => number;
  /** Injectable for the expiry tests. Defaults to `Date.now`. */
  readonly now?: () => number;
  /** Injectable so tests can script hit counts and drops. Defaults to `Math.random`. */
  readonly rng?: () => number;
}

export interface WorldArbiter {
  /**
   * Offer an inbound event to the arbiter. Returns `true` when the kind is world-owned —
   * whether or not the payload was valid — so the relay never blind-forwards a world
   * kind: a client sending a forged `object_burst` finds it consumed and dropped here.
   */
  handleEvent(
    senderId: PlayerId,
    senderPosition: { readonly x: number; readonly z: number } | null,
    event: GameEvent,
  ): boolean;
  /** The catch-up for a member that just joined. The first call seeds the field. */
  onJoin(): WorldMessage;
  /** The expiry sweep. Runs on the relay's existing tick; no second timer. */
  sweep(): void;
  /** Live object count. Exists for the tests; the relay never reads it. */
  size(): number;
}

export function createWorldArbiter(deps: WorldArbiterDeps): WorldArbiter {
  const now = deps.now ?? Date.now;
  const rng = deps.rng ?? Math.random;
  /** Insertion-ordered by construction, which is what makes "oldest first" one line. */
  const objects = new Map<number, WorldObject>();
  let nextObjectId = 1;
  let seeded = false;

  const remove = (object: WorldObject, takenBy: PlayerId | null): void => {
    objects.delete(object.objectId);
    const event: ObjectRemovedEvent = {
      kind: 'object_removed',
      objectId: object.objectId,
      takenBy,
    };
    deps.broadcast(event);
  };

  const insert = (objectKind: WorldObjectKind, x: number, y: number, z: number): WorldObject => {
    if (objects.size >= MAX_WORLD_OBJECTS) {
      const oldest = objects.values().next().value;
      if (oldest !== undefined) remove(oldest, null);
    }
    const object: WorldObject = {
      objectId: nextObjectId,
      objectKind,
      x,
      y,
      z,
      // Rolled at spawn, server-side, so every client converges on the same burst.
      hitsLeft:
        objectKind === 'trash' ? MIN_HITS + Math.floor(rng() * (MAX_HITS - MIN_HITS + 1)) : 0,
      shrinks: 0,
      spawnedAtMs: now(),
    };
    nextObjectId += 1;
    objects.set(object.objectId, object);
    return object;
  };

  const spawn = (objectKind: WorldObjectKind, x: number, y: number, z: number): void => {
    const object = insert(objectKind, x, y, z);
    const event: ObjectSpawnEvent = {
      kind: 'object_spawn',
      objectId: object.objectId,
      objectKind,
      x,
      y,
      z,
    };
    deps.broadcast(event);
  };

  return {
    handleEvent(senderId, senderPosition, event): boolean {
      if (!WORLD_KIND_SET.has(event.kind)) return false;

      if (isObjectSpawnRequest(event)) {
        // Position is client-proposed — placement is movement-adjacent and stays
        // client-authored. The id is not: whatever arrived, the server assigns its own.
        spawn(event.objectKind, event.x, event.y, event.z);
        return true;
      }

      if (isObjectHitEvent(event)) {
        const object = objects.get(event.objectId);
        // Valid means: the bag exists, and the sender is physically near it. An absurd
        // claim is dropped silently — refusing louder would hand a probe a diagnostic.
        if (object === undefined || object.objectKind !== 'trash') return true;
        if (
          senderPosition === null ||
          Math.hypot(senderPosition.x - object.x, senderPosition.z - object.z) > WORLD_HIT_RANGE_M
        ) {
          return true;
        }
        object.hitsLeft -= 1;
        if (object.hitsLeft > 0) {
          object.shrinks += 1;
          const shrink: ObjectShrinkEvent = { kind: 'object_shrink', objectId: object.objectId };
          deps.broadcast(shrink);
          return true;
        }
        objects.delete(object.objectId);
        const burst: ObjectBurstEvent = { kind: 'object_burst', objectId: object.objectId };
        deps.broadcast(burst);
        // The drop is a first-class registry object: exclusive, expiring, catch-up-visible.
        spawn(rng() < FOOD_DROP_CHANCE ? 'food' : 'drink', object.x, object.y, object.z);
        return true;
      }

      if (isPickupRequestEvent(event)) {
        const object = objects.get(event.objectId);
        // First valid request wins by arrival order; the second finds the entry gone and
        // is dropped — the loser's answer is watching the cube vanish.
        if (object === undefined || object.objectKind === 'trash') return true;
        remove(object, senderId);
        return true;
      }

      // A world kind that failed its guard, or a client forging a server-to-client fact
      // (shrink, burst, removed). Consumed, never relayed.
      return true;
    },

    onJoin(): WorldMessage {
      if (!seeded) {
        seeded = true;
        // Once per instance, not once per tab: everyone gets the same fourteen bags in
        // the same places. `y` 0 is advisory — each client seats bags on its own probe.
        // Inserted without a broadcast, deliberately: at seed time the joiner triggering
        // it is the only member, and the catch-up returned below already carries every
        // bag — broadcasting too would double-deliver the field to its one audience and
        // put fourteen envelopes into an event stream everything else observes.
        const origin = tileOriginLocal({ x: SPAWN_TILE_X, z: SPAWN_TILE_Z });
        const spots = scatterTrashRing({
          count: WORLD_SEED_BAGS,
          centreX: origin.x + TILE_SIZE_M / 2,
          centreZ: origin.z + TILE_SIZE_M / 2,
          innerRadiusM: SEED_INNER_RADIUS_M,
          outerRadiusM: SEED_OUTER_RADIUS_M,
          rng,
        });
        for (const spot of spots) insert('trash', spot.x, 0, spot.z);
      }
      return {
        type: 'world',
        seq: deps.currentSeq(),
        objects: [...objects.values()].map((object) => ({
          objectId: object.objectId,
          objectKind: object.objectKind,
          x: object.x,
          y: object.y,
          z: object.z,
          shrinks: object.shrinks,
        })),
        vehicles: [],
      };
    },

    sweep(): void {
      const cutoffMs = now() - WORLD_FOOD_TTL_MS;
      for (const object of objects.values()) {
        if (object.objectKind === 'trash') continue;
        if (object.spawnedAtMs <= cutoffMs) remove(object, null);
      }
    },

    size(): number {
      return objects.size;
    },
  };
}

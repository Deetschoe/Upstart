/**
 * The vehicle arbiter: the relay's seat table.
 *
 * Same shape as `world.ts` and `combat.ts` on purpose: facts ride the event channel
 * through the relay's envelope stamp, the despawn sweep rides the relay's existing tick,
 * and an invalid claim is dropped silently — except the deliberate exception, a targeted
 * {@link VehicleDenyEvent}, because a refused seat is policy the requester must hear
 * about or the boarding key just looks broken.
 *
 * What is arbitrated here is exactly what two clients can disagree about: which cars
 * exist, who holds which seat, and what happens when a driver's socket dies mid-ride.
 * The car's *transform* is deliberately absent — it is the driver's ordinary snapshot
 * stream, per the movement doctrine. The only pose this module keeps is `lastPose`, so a
 * parked car and a late joiner have somewhere to agree on.
 */

import type {
  GameEvent,
  PlayerId,
  PlayerTransformSnapshot,
  VehicleDenyEvent,
  VehicleDespawnEvent,
  VehicleId,
  VehicleSeatEvent,
  VehicleSpawnEvent,
  VehicleStateEntry,
  VehicleUnseatEvent,
} from '@grandfun/shared';
import {
  MAX_SHARED_VEHICLES,
  TILE_SIZE_M,
  VEHICLE_DESPAWN_GRACE_S,
  VEHICLE_EVENT_KINDS,
  isVehicleEnterRequest,
  isVehicleSpawnRequest,
  isVehicleUnseatRequest,
  tileOriginLocal,
} from '@grandfun/shared';

import { SPAWN_TILE_X, SPAWN_TILE_Z } from './world.js';

const VEHICLE_KIND_SET: ReadonlySet<string> = new Set(VEHICLE_EVENT_KINDS);

/**
 * Where the world's own car — vehicle 1 — is seeded, relative to the instance spawn.
 *
 * The same `(+6, +4)` the runtime's pre-shared local car used, duplicated here for the
 * reason `world.ts` duplicates the spawn tile: the lint rule against `server` importing
 * `engine` is right, and drift is loudly visible — the car seeds on the wrong kerb.
 */
const SEED_CAR_OFFSET_X = 6;
const SEED_CAR_OFFSET_Z = 4;

interface VehicleRecord {
  readonly vehicleId: VehicleId;
  /** Who may re-park it with `/car`. `null` for the seeded world car, which nobody owns. */
  ownerId: PlayerId | null;
  driverId: PlayerId | null;
  passengerId: PlayerId | null;
  /** Last known pose — the spawn pose until driven, then the driver's final snapshot. */
  x: number;
  y: number;
  z: number;
  headingRad: number;
  /** When the car lost both its owner and its occupants, or `null` while it has either. */
  orphanedAtMs: number | null;
}

export interface VehicleArbiterDeps {
  /** Wraps the relay's envelope: stamps `WORLD_SENDER_ID`, assigns `seq`, broadcasts. */
  readonly broadcast: (event: GameEvent) => void;
  /** Same stamp, one socket — a deny is the requester's business only. */
  readonly sendTo: (playerId: PlayerId, event: GameEvent) => void;
  /** The member's last relayed snapshot, or `null` before the first one. */
  readonly snapshotOf: (playerId: PlayerId) => PlayerTransformSnapshot | null;
  /** Injectable for the tests. Defaults to `Date.now`. */
  readonly now?: () => number;
  /** Test override for the orphan grace; production takes the shared constant. */
  readonly despawnGraceMs?: number;
}

export interface VehicleArbiter {
  /**
   * Offer an inbound event to the arbiter. Returns `true` when the kind is vehicle-owned
   * — valid or not — so the relay never blind-forwards one: a client sending a forged
   * `vehicle_seat` or `vehicle_despawn` finds it consumed and dropped here.
   */
  handleEvent(senderId: PlayerId, event: GameEvent): boolean;
  /**
   * The vehicle half of the late-join catch-up. The first call seeds vehicle 1 at the
   * instance spawn, so `F` near the "starter" car is the same code path as any summon.
   */
  onJoin(): readonly VehicleStateEntry[];
  /**
   * A member is gone — clean close and heartbeat reap alike. Unseats them everywhere;
   * a driven car with a passenger promotes that passenger to driver, in that order on
   * the one `seq` stream, which is README risk #3's whole answer. Must run while the
   * leaver's last snapshot is still readable, so `lastPose` can be captured from it.
   */
  onLeave(playerId: PlayerId): void;
  /** Despawn orphans past their grace. Runs on the relay's tick; no second timer. */
  sweep(): void;
  /** Live vehicle count. Exists for the tests; the relay never reads it. */
  size(): number;
}

/**
 * Yaw from a snapshot quaternion. The poses this reads are authored as pure yaw — the
 * runtime writes `rotation.set(0, heading, 0)` for both walkers and drivers — so the
 * two-argument form is exact, and anything else in the quaternion was noise anyway.
 */
function yawFromQuaternion(rotation: { readonly y: number; readonly w: number }): number {
  return 2 * Math.atan2(rotation.y, rotation.w);
}

export function createVehicleArbiter(deps: VehicleArbiterDeps): VehicleArbiter {
  const now = deps.now ?? Date.now;
  const despawnGraceMs = deps.despawnGraceMs ?? VEHICLE_DESPAWN_GRACE_S * 1000;
  const vehicles = new Map<VehicleId, VehicleRecord>();
  let seeded = false;

  const deny = (playerId: PlayerId, vehicleId: VehicleId | 0, reason: string): void => {
    const event: VehicleDenyEvent = { kind: 'vehicle_deny', vehicleId, reason };
    deps.sendTo(playerId, event);
  };

  const broadcastSpawn = (record: VehicleRecord): void => {
    const event: VehicleSpawnEvent = {
      kind: 'vehicle_spawn',
      vehicleId: record.vehicleId,
      x: record.x,
      y: record.y,
      z: record.z,
      headingRad: record.headingRad,
    };
    deps.broadcast(event);
  };

  /**
   * The driver's transform *is* the car's, so the last word on where a car stopped is the
   * driver's final snapshot. It is the seat's world pose, not the car's centre — the seat
   * offset is an engine constant this process rightly cannot see — which parks the car a
   * forearm's length off true. Clients that watched the car keep their own exact derived
   * pose; this number only seats late joiners, whose next 15 Hz tick corrects nothing
   * because there is no driver left to correct it. A forearm is the accepted error.
   */
  const capturePose = (record: VehicleRecord, playerId: PlayerId): void => {
    const snapshot = deps.snapshotOf(playerId);
    if (snapshot === null) return;
    record.x = snapshot.position.x;
    record.y = snapshot.position.y;
    record.z = snapshot.position.z;
    record.headingRad = yawFromQuaternion(snapshot.rotation);
  };

  const seatedIn = (playerId: PlayerId): VehicleRecord | null => {
    for (const record of vehicles.values()) {
      if (record.driverId === playerId || record.passengerId === playerId) return record;
    }
    return null;
  };

  const ownedBy = (playerId: PlayerId): VehicleRecord | null => {
    for (const record of vehicles.values()) {
      if (record.ownerId === playerId) return record;
    }
    return null;
  };

  const broadcastUnseat = (record: VehicleRecord, playerId: PlayerId): void => {
    const event: VehicleUnseatEvent = {
      kind: 'vehicle_unseat',
      vehicleId: record.vehicleId,
      playerId,
    };
    deps.broadcast(event);
  };

  const broadcastSeat = (
    record: VehicleRecord,
    seat: 'driver' | 'passenger',
    playerId: PlayerId,
  ): void => {
    const event: VehicleSeatEvent = {
      kind: 'vehicle_seat',
      vehicleId: record.vehicleId,
      seat,
      playerId,
    };
    deps.broadcast(event);
  };

  const insert = (
    ownerId: PlayerId | null,
    x: number,
    y: number,
    z: number,
    headingRad: number,
  ): VehicleRecord | null => {
    if (vehicles.size >= MAX_SHARED_VEHICLES) return null;
    // Lowest-free in 1..254: ids are a uint8 on the snapshot wire, 255 is NET_NO_VEHICLE,
    // and 0 is left unallocated as the unset-field tripwire.
    let vehicleId = 1;
    while (vehicles.has(vehicleId)) vehicleId += 1;
    const record: VehicleRecord = {
      vehicleId,
      ownerId,
      driverId: null,
      passengerId: null,
      x,
      y,
      z,
      headingRad,
      orphanedAtMs: null,
    };
    vehicles.set(vehicleId, record);
    return record;
  };

  return {
    handleEvent(senderId, event): boolean {
      if (!VEHICLE_KIND_SET.has(event.kind)) return false;

      // Every client `vehicle_spawn` is a request, whatever else it carries: a smuggled
      // `vehicleId` is simply not read, and the server's allocation is what broadcasts.
      if (isVehicleSpawnRequest(event)) {
        const owned = ownedBy(senderId);
        if (owned !== null) {
          // `/car` with your car already in the world moves it — the re-park path — but
          // never out from under somebody sitting in it.
          const occupant = owned.driverId ?? owned.passengerId;
          if (occupant !== null && occupant !== senderId) {
            deny(senderId, owned.vehicleId, 'Your car is in use.');
            return true;
          }
          owned.x = event.x;
          owned.y = event.y;
          owned.z = event.z;
          owned.headingRad = event.headingRad;
          broadcastSpawn(owned);
          return true;
        }
        const record = insert(senderId, event.x, event.y, event.z, event.headingRad);
        if (record === null) {
          deny(senderId, 0, 'Too many cars — remove one first.');
          return true;
        }
        broadcastSpawn(record);
        return true;
      }

      if (isVehicleEnterRequest(event)) {
        const record = vehicles.get(event.vehicleId);
        if (record === undefined) {
          deny(senderId, event.vehicleId, 'That car is gone.');
          return true;
        }
        // One body, one seat: a player already seated anywhere is refused, which is the
        // invariant that makes "exactly one driver" mean something across cars too.
        if (seatedIn(senderId) !== null) {
          deny(senderId, event.vehicleId, 'You are already in a car.');
          return true;
        }
        const taken = event.seat === 'driver' ? record.driverId : record.passengerId;
        if (taken !== null) {
          deny(senderId, event.vehicleId, 'Seat taken.');
          return true;
        }
        if (event.seat === 'driver') record.driverId = senderId;
        else record.passengerId = senderId;
        // An occupied orphan is not an orphan: whoever boards adopts it, which restarts
        // the grace against a player who is actually here when they in turn leave. The
        // old ownerId is a departed — possibly since-reused — id and must not be kept.
        if (record.orphanedAtMs !== null) {
          record.orphanedAtMs = null;
          record.ownerId = senderId;
        }
        broadcastSeat(record, event.seat, senderId);
        return true;
      }

      if (isVehicleUnseatRequest(event)) {
        const record = vehicles.get(event.vehicleId);
        // Only your own seat, whatever the payload claims: identity is the socket's.
        if (record === undefined) return true;
        if (record.driverId === senderId) {
          capturePose(record, senderId);
          record.driverId = null;
        } else if (record.passengerId === senderId) {
          record.passengerId = null;
        } else {
          return true;
        }
        broadcastUnseat(record, senderId);
        return true;
      }

      // A vehicle kind that failed its guard, or a client forging a server-to-client
      // fact (seat, unseat, despawn, deny). Consumed, never relayed.
      return true;
    },

    onJoin(): readonly VehicleStateEntry[] {
      if (!seeded) {
        seeded = true;
        // Once per instance: the car the offline game pre-parks beside the spawn becomes
        // shared vehicle 1, so there is exactly one boarding code path. Inserted without
        // a broadcast for the reason the trash seed is: the joiner triggering this is
        // the only member, and the catch-up below already carries it.
        const origin = tileOriginLocal({ x: SPAWN_TILE_X, z: SPAWN_TILE_Z });
        insert(
          null,
          origin.x + TILE_SIZE_M / 2 + SEED_CAR_OFFSET_X,
          0,
          origin.z + TILE_SIZE_M / 2 + SEED_CAR_OFFSET_Z,
          0,
        );
      }
      return [...vehicles.values()].map((record) => {
        // A driven car's freshest pose is its driver's, not the one captured at the last
        // unseat — refresh so a late joiner parks it under the driver, not a lap behind.
        if (record.driverId !== null) capturePose(record, record.driverId);
        return {
          vehicleId: record.vehicleId,
          x: record.x,
          y: record.y,
          z: record.z,
          headingRad: record.headingRad,
          driverId: record.driverId,
          passengerId: record.passengerId,
        };
      });
    },

    onLeave(playerId): void {
      for (const record of vehicles.values()) {
        if (record.passengerId === playerId) {
          record.passengerId = null;
          broadcastUnseat(record, playerId);
        }
        if (record.driverId === playerId) {
          // The one runtime authority handoff in the game, server-sequenced: the pose is
          // captured from the dead driver's final snapshot, the unseat goes out, and —
          // when someone is still aboard — the promotion follows on the very next seq.
          // A client applying these in order can never see two drivers, and a passenger
          // is never left sealed in a car whose stream just died.
          capturePose(record, playerId);
          record.driverId = null;
          broadcastUnseat(record, playerId);
          if (record.passengerId !== null) {
            record.driverId = record.passengerId;
            record.passengerId = null;
            broadcastSeat(record, 'driver', record.driverId);
          }
        }
        if (record.ownerId === playerId) {
          const occupant = record.driverId ?? record.passengerId;
          if (occupant !== null) {
            // The car outlives its summoner while somebody is using it.
            record.ownerId = occupant;
          } else {
            record.orphanedAtMs = now();
          }
        }
      }
    },

    sweep(): void {
      const cutoffMs = now() - despawnGraceMs;
      for (const record of vehicles.values()) {
        if (record.orphanedAtMs === null || record.orphanedAtMs > cutoffMs) continue;
        // Belt and braces: an occupied car is never despawned, whatever the clock says.
        if (record.driverId !== null || record.passengerId !== null) {
          record.orphanedAtMs = null;
          continue;
        }
        vehicles.delete(record.vehicleId);
        const event: VehicleDespawnEvent = {
          kind: 'vehicle_despawn',
          vehicleId: record.vehicleId,
        };
        deps.broadcast(event);
      }
    },

    size(): number {
      return vehicles.size;
    },
  };
}

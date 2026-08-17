/**
 * Shared vehicles: server-arbitrated seats, driver-authoritative transforms.
 *
 * The authority model (`goals/multiplayer-gameplay/README.md`) splits a car in two.
 * **Seats are server-arbitrated** because two clients can press the boarding key on the
 * same door in the same tick and only one machine can pick a winner. The car's
 * **transform is driver-authoritative** because it is movement, and movement is the
 * client's: once seated, the driver's ordinary 15 Hz snapshot — `state: 'driving'` plus
 * the `vehicleId` byte the wire has carried since day one — doubles as the car's position
 * stream, so a moving car costs zero additional steady-state bytes.
 *
 * Client → server intents: {@link VehicleSpawnRequest}, {@link VehicleEnterRequest},
 * {@link VehicleUnseatRequest}. Server → client facts: {@link VehicleSpawnEvent},
 * {@link VehicleSeatEvent}, {@link VehicleUnseatEvent}, {@link VehicleDespawnEvent},
 * and {@link VehicleDenyEvent} — the one event in the game sent to a single socket
 * rather than broadcast, because a refusal is the requester's business only.
 */

import {
  isFiniteNumber,
  isInteger,
  isNonEmptyString,
  isNullOr,
  isOneOf,
  isRecord,
} from './internal/guards.js';
import type { PlayerId, VehicleId } from './net.js';

/**
 * How many shared vehicles one instance may hold at once.
 *
 * Sized against the draw-call budget, not against fun: each shared car is a remote-driven
 * mesh at 3 draw calls (merged shell, glazing, instanced wheels — see
 * `packages/engine/src/vehicle/car-mesh.ts`), so 8 cars is 24 calls, already a real bite
 * of the 150-call frame budget next to 8 remote avatars at 40. The ninth `/car` is
 * refused with a {@link VehicleDenyEvent}, not queued.
 */
export const MAX_SHARED_VEHICLES = 8;

/**
 * Seconds an unoccupied car outlives its departed owner before the server despawns it.
 *
 * Long enough that a player who reconnects (Part 01's reconnect is well under a minute)
 * finds their car at the kerb where they left it; short enough that the instance does not
 * silt up with abandoned sedans against {@link MAX_SHARED_VEHICLES}.
 */
export const VEHICLE_DESPAWN_GRACE_S = 60;

/**
 * Every event kind the vehicle arbiter owns. The relay consumes these instead of
 * blind-relaying them — including the server-to-client kinds, so a hostile client cannot
 * forge a seat grant, an unseat, or a despawn by sending one.
 */
export const VEHICLE_EVENT_KINDS = Object.freeze([
  'vehicle_spawn',
  'vehicle_enter_request',
  'vehicle_seat',
  'vehicle_unseat',
  'vehicle_despawn',
  'vehicle_deny',
] as const);

/** The two seats a saloon has. Exactly one driver; the arbiter's whole point. */
export const VEHICLE_SEATS = Object.freeze(['driver', 'passenger'] as const);
export type VehicleSeat = (typeof VEHICLE_SEATS)[number];

/**
 * Server-assigned, lowest-free in `1..254`. 255 is `NET_NO_VEHICLE` on the wire and 0 is
 * deliberately never allocated — a zero in a `vehicleId` field is an unset field, and
 * leaving it invalid keeps that bug loud.
 */
function isVehicleIdValue(value: unknown): value is VehicleId {
  return isInteger(value) && value >= 1 && value <= 254;
}

function isPlayerIdValue(value: unknown): value is PlayerId {
  return isInteger(value) && value >= 0 && value <= 0xffff;
}

/**
 * C → S. `/car` proposes a spawn at a client-authored pose — placement is
 * movement-adjacent and stays client-authored. Same `kind` as the fact: the server
 * assigns the `vehicleId` and re-broadcasts, and any id a client smuggles in is ignored.
 * `y` is advisory, exactly as world spawns are — each client seats the car on its own
 * ground probe.
 */
export interface VehicleSpawnRequest {
  readonly kind: 'vehicle_spawn';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
}

export function isVehicleSpawnRequest(value: unknown): value is VehicleSpawnRequest {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'vehicle_spawn' &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z']) &&
    isFiniteNumber(value['headingRad'])
  );
}

/** S → C. A shared car exists (or, for an id already live, has been re-parked) here. */
export interface VehicleSpawnEvent extends VehicleSpawnRequest {
  readonly vehicleId: VehicleId;
}

export function isVehicleSpawnEvent(value: unknown): value is VehicleSpawnEvent {
  if (!isRecord(value)) return false;
  return isVehicleIdValue(value['vehicleId']) && isVehicleSpawnRequest(value);
}

/** C → S. "Let me into this seat." Answered with a seat fact, or a targeted deny. */
export interface VehicleEnterRequest {
  readonly kind: 'vehicle_enter_request';
  readonly vehicleId: VehicleId;
  readonly seat: VehicleSeat;
}

export function isVehicleEnterRequest(value: unknown): value is VehicleEnterRequest {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'vehicle_enter_request' &&
    isVehicleIdValue(value['vehicleId']) &&
    isOneOf(value['seat'], VEHICLE_SEATS)
  );
}

/**
 * S → C. The seat is granted — the requester boards on this echo, never on the keypress,
 * which is what makes two racing clients converge on one driver. Also the promotion fact:
 * a passenger named here with `seat: 'driver'` takes local control of the car.
 */
export interface VehicleSeatEvent {
  readonly kind: 'vehicle_seat';
  readonly vehicleId: VehicleId;
  readonly seat: VehicleSeat;
  readonly playerId: PlayerId;
}

export function isVehicleSeatEvent(value: unknown): value is VehicleSeatEvent {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'vehicle_seat' &&
    isVehicleIdValue(value['vehicleId']) &&
    isOneOf(value['seat'], VEHICLE_SEATS) &&
    isPlayerIdValue(value['playerId'])
  );
}

/**
 * C → S. The sender is stepping out. Leaving needs no arbitration — nobody else can
 * occupy *you* — so the client exits immediately and this intent just updates the table.
 * The server ignores any smuggled `playerId` and unseats the socket's own identity.
 */
export interface VehicleUnseatRequest {
  readonly kind: 'vehicle_unseat';
  readonly vehicleId: VehicleId;
}

export function isVehicleUnseatRequest(value: unknown): value is VehicleUnseatRequest {
  if (!isRecord(value)) return false;
  return value['kind'] === 'vehicle_unseat' && isVehicleIdValue(value['vehicleId']);
}

/** S → C. This player is out of this car — voluntarily, or because their socket died. */
export interface VehicleUnseatEvent extends VehicleUnseatRequest {
  readonly playerId: PlayerId;
}

export function isVehicleUnseatEvent(value: unknown): value is VehicleUnseatEvent {
  if (!isRecord(value)) return false;
  return isPlayerIdValue(value['playerId']) && isVehicleUnseatRequest(value);
}

/** S → C. The car no longer exists. Only ever emitted for an unoccupied car. */
export interface VehicleDespawnEvent {
  readonly kind: 'vehicle_despawn';
  readonly vehicleId: VehicleId;
}

export function isVehicleDespawnEvent(value: unknown): value is VehicleDespawnEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'vehicle_despawn' && isVehicleIdValue(value['vehicleId']);
}

/**
 * S → C, **to the requester only** — the one event in the game that is targeted rather
 * than broadcast, noted in `net-events.ts` where the echo default is stated. `reason` is
 * prose for the chat line. `vehicleId` is `0` when the refusal is not about any existing
 * car (the {@link MAX_SHARED_VEHICLES} cap), which is exactly what the never-allocated
 * zero exists to mean.
 */
export interface VehicleDenyEvent {
  readonly kind: 'vehicle_deny';
  readonly vehicleId: VehicleId | 0;
  readonly reason: string;
}

export function isVehicleDenyEvent(value: unknown): value is VehicleDenyEvent {
  if (!isRecord(value)) return false;
  const vehicleId = value['vehicleId'];
  return (
    value['kind'] === 'vehicle_deny' &&
    (vehicleId === 0 || isVehicleIdValue(vehicleId)) &&
    isNonEmptyString(value['reason'])
  );
}

/**
 * One live vehicle in the late-join catch-up, carried in the `world` control message's
 * `vehicles` seam. The pose is the seat table's `lastPose` — for a driven car that is the
 * driver's last relayed snapshot, which the joiner's first interpolated sample corrects
 * within a tick. `y` is advisory, as everywhere.
 */
export interface VehicleStateEntry {
  readonly vehicleId: VehicleId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly driverId: PlayerId | null;
  readonly passengerId: PlayerId | null;
}

export function isVehicleStateEntry(value: unknown): value is VehicleStateEntry {
  if (!isRecord(value)) return false;
  return (
    isVehicleIdValue(value['vehicleId']) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z']) &&
    isFiniteNumber(value['headingRad']) &&
    isNullOr(value['driverId'], isPlayerIdValue) &&
    isNullOr(value['passengerId'], isPlayerIdValue)
  );
}

/**
 * The player transform / network snapshot contract.
 *
 * This file describes **what** a snapshot contains and **how many bytes it occupies on
 * the wire**. It contains no encoder and no transport — those belong to
 * `@grandfun/net`, which is deferred. Freezing the shape and the layout here means the
 * client and the relay cannot disagree about the format while the implementation is
 * still unwritten.
 *
 * ## Why the movement layer is client-authoritative
 *
 * There is nothing to win by cruising around San Francisco, so movement needs no lag
 * compensation, no reconciliation and no anti-cheat. A player who teleports is a
 * curiosity. Money, ownership and progression are the opposite — those are
 * server-authoritative over HTTP and are not part of this contract.
 *
 * ## Budget
 *
 * 30 players × 15 Hz × {@link NET_SNAPSHOT_BYTE_LENGTH} bytes ≈ 13.5 KB/s per instance.
 */

import type { LocalPosition, LocalVelocity, Quaternion } from './coords.js';
import { isQuaternion, isVec3 } from './coords.js';
import {
  isBoolean,
  isInteger,
  isNonNegativeInteger,
  isNullOr,
  isOneOf,
  isRecord,
} from './internal/guards.js';
import { NET_SCHEMA_VERSION } from './version.js';

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

/** Relay-assigned, unique within an instance and reused after a player leaves. Fits uint16. */
export type PlayerId = number;

/** Identifies a vehicle within an instance. Fits uint8. `null` when on foot. */
export type VehicleId = number;

export const PLAYER_MOVEMENT_STATES = ['walking', 'driving', 'passenger'] as const;
export type PlayerMovementState = (typeof PLAYER_MOVEMENT_STATES)[number];

// ---------------------------------------------------------------------------
// Instance and timing constants
// ---------------------------------------------------------------------------

/** Snapshots per second, per player. */
export const NET_SNAPSHOT_RATE_HZ = 15;

/** Remote players are rendered this far in the past so interpolation always has two samples. */
export const NET_INTERPOLATION_DELAY_MS = 100;

/** Beyond this much packet loss, fade the avatar out rather than let it drift somewhere absurd. */
export const NET_MAX_EXTRAPOLATION_MS = 250;

/** Players per instance. Player 31 opens instance 2 — when sharding exists. */
export const NET_INSTANCE_CAP = 30;

/**
 * Instance identity is a parameter from day one even though the alpha ships exactly one
 * instance. Retrofitting it later is what turns "I can't find my friend" into the top
 * complaint.
 */
export type InstanceId = number;

export const DEFAULT_INSTANCE_ID: InstanceId = 1;

// ---------------------------------------------------------------------------
// Wire layout
// ---------------------------------------------------------------------------

/** Metres → fixed-point millimetres. int32 mm covers ±2,147 km; San Francisco is 12 km. */
export const NET_POSITION_SCALE = 1000;

/** Unit quaternion component → int16. */
export const NET_ROTATION_SCALE = 32767;

/** Metres/second → fixed-point millimetres/second in int16, i.e. ±32.7 m/s (≈73 mph). */
export const NET_VELOCITY_SCALE = 1000;

export const NET_WIRE_TYPES = ['uint8', 'uint16', 'int16', 'int32'] as const;
export type NetWireType = (typeof NET_WIRE_TYPES)[number];

const WIRE_TYPE_BYTES: Readonly<Record<NetWireType, number>> = Object.freeze({
  uint8: 1,
  uint16: 2,
  int16: 2,
  int32: 4,
});

export interface NetFieldSpec {
  readonly name: string;
  readonly type: NetWireType;
  /** Multiplier applied before quantisation. 1 for fields that are already integers. */
  readonly scale: number;
}

/**
 * The canonical per-player snapshot layout, little-endian, no padding.
 *
 * `@grandfun/net` must derive its `DataView` reads and writes from this array rather
 * than hard-coding offsets, so that the encoder, the decoder and this document cannot
 * drift apart. Never JSON on this path.
 */
export const NET_SNAPSHOT_LAYOUT: readonly NetFieldSpec[] = Object.freeze([
  { name: 'playerId', type: 'uint16', scale: 1 },
  { name: 'positionX', type: 'int32', scale: NET_POSITION_SCALE },
  { name: 'positionY', type: 'int32', scale: NET_POSITION_SCALE },
  { name: 'positionZ', type: 'int32', scale: NET_POSITION_SCALE },
  { name: 'rotationX', type: 'int16', scale: NET_ROTATION_SCALE },
  { name: 'rotationY', type: 'int16', scale: NET_ROTATION_SCALE },
  { name: 'rotationZ', type: 'int16', scale: NET_ROTATION_SCALE },
  { name: 'rotationW', type: 'int16', scale: NET_ROTATION_SCALE },
  { name: 'velocityX', type: 'int16', scale: NET_VELOCITY_SCALE },
  { name: 'velocityY', type: 'int16', scale: NET_VELOCITY_SCALE },
  { name: 'velocityZ', type: 'int16', scale: NET_VELOCITY_SCALE },
  { name: 'state', type: 'uint8', scale: 1 },
  { name: 'vehicleId', type: 'uint8', scale: 1 },
] as const satisfies readonly NetFieldSpec[]);

/** Bytes one player occupies in a snapshot frame. Derived, never hand-maintained. */
export const NET_SNAPSHOT_BYTE_LENGTH: number = NET_SNAPSHOT_LAYOUT.reduce(
  (total, field) => total + WIRE_TYPE_BYTES[field.type],
  0,
);

/** Byte offset of each field within a snapshot, in layout order. */
export const NET_SNAPSHOT_OFFSETS: Readonly<Record<string, number>> = Object.freeze(
  ((): Record<string, number> => {
    const offsets: Record<string, number> = {};
    let offset = 0;
    for (const field of NET_SNAPSHOT_LAYOUT) {
      offsets[field.name] = offset;
      offset += WIRE_TYPE_BYTES[field.type];
    }
    return offsets;
  })(),
);

/**
 * The movement codes in the low two bits of the `state` byte. Explicit rather than derived
 * from array order, because reordering {@link PLAYER_MOVEMENT_STATES} must not silently
 * change the wire. These are the schema-1 values unchanged, so the low bits of a version-2
 * byte happen to read correctly as a version-1 state.
 */
export const PLAYER_MOVEMENT_STATE_CODES: Readonly<Record<PlayerMovementState, number>> =
  Object.freeze({
    walking: 0,
    driving: 1,
    passenger: 2,
  });

/**
 * The `state` byte, schema 2: a bitfield instead of a bare enum, because the snapshot has
 * no spare bytes and the old encoding spent 8 bits on three values.
 *
 *     bits 0–1  movement state ({@link PLAYER_MOVEMENT_STATE_CODES}; code 3 is invalid)
 *     bit  2    drunk
 *     bit  3    airborne
 *     bits 4–7  reserved, must be zero (Parts 03–05 of goals/multiplayer-gameplay were
 *               audited and claim none of them; a non-zero reserved bit is a corrupt or
 *               future frame and is rejected rather than half-read)
 */
const STATE_BYTE_MOVEMENT_MASK = 0b0000_0011;
const STATE_BYTE_DRUNK = 0b0000_0100;
const STATE_BYTE_AIRBORNE = 0b0000_1000;

/** Reverse of {@link PLAYER_MOVEMENT_STATE_CODES}, so the codes stay stated once. */
const MOVEMENT_STATE_BY_CODE: Readonly<Record<number, PlayerMovementState>> = Object.freeze(
  PLAYER_MOVEMENT_STATES.reduce<Record<number, PlayerMovementState>>((map, state) => {
    map[PLAYER_MOVEMENT_STATE_CODES[state]] = state;
    return map;
  }, {}),
);

/** What the `state` byte carries, decoded. A subset of {@link PlayerTransformSnapshot}. */
export interface PlayerStateFields {
  readonly state: PlayerMovementState;
  readonly drunk: boolean;
  readonly airborne: boolean;
}

export function encodePlayerStateByte(fields: PlayerStateFields): number {
  return (
    PLAYER_MOVEMENT_STATE_CODES[fields.state] |
    (fields.drunk ? STATE_BYTE_DRUNK : 0) |
    (fields.airborne ? STATE_BYTE_AIRBORNE : 0)
  );
}

/** `null` for a reserved bit set, the invalid movement code 3, or a non-byte. */
export function decodePlayerStateByte(byte: number): PlayerStateFields | null {
  if (!Number.isInteger(byte) || byte < 0 || byte > 0xff) return null;
  if ((byte & ~(STATE_BYTE_MOVEMENT_MASK | STATE_BYTE_DRUNK | STATE_BYTE_AIRBORNE)) !== 0) {
    return null;
  }
  const state = MOVEMENT_STATE_BY_CODE[byte & STATE_BYTE_MOVEMENT_MASK];
  if (state === undefined) return null;
  return {
    state,
    drunk: (byte & STATE_BYTE_DRUNK) !== 0,
    airborne: (byte & STATE_BYTE_AIRBORNE) !== 0,
  };
}

/** Sentinel written to `vehicleId` when the player is not in a vehicle. */
export const NET_NO_VEHICLE = 255;

// ---------------------------------------------------------------------------
// The decoded snapshot
// ---------------------------------------------------------------------------

/**
 * One player's presence, decoded into local-frame metres.
 *
 * This is the shape the engine and the game consume. Quantisation exists only on the
 * wire; nothing above `@grandfun/net` ever sees a fixed-point integer.
 */
export interface PlayerTransformSnapshot {
  readonly schemaVersion: typeof NET_SCHEMA_VERSION;
  readonly playerId: PlayerId;
  readonly position: LocalPosition;
  readonly rotation: Quaternion;
  readonly velocity: LocalVelocity;
  readonly state: PlayerMovementState;
  /** The gait table swap — the same flag that drives the local animator's `setDrunk`. */
  readonly drunk: boolean;
  /** Not grounded, flying included. Continuous, so a late joiner converges on it. */
  readonly airborne: boolean;
  readonly vehicleId: VehicleId | null;
  /** Relay clock, epoch milliseconds. Drives the interpolation buffer. */
  readonly serverTimeMs: number;
}

export function isPlayerTransformSnapshot(value: unknown): value is PlayerTransformSnapshot {
  if (!isRecord(value)) return false;
  const playerId = value['playerId'];
  const vehicleId = value['vehicleId'];
  return (
    value['schemaVersion'] === NET_SCHEMA_VERSION &&
    isNonNegativeInteger(playerId) &&
    playerId <= 0xffff &&
    isVec3(value['position']) &&
    isQuaternion(value['rotation']) &&
    isVec3(value['velocity']) &&
    isOneOf(value['state'], PLAYER_MOVEMENT_STATES) &&
    isBoolean(value['drunk']) &&
    isBoolean(value['airborne']) &&
    isNullOr(vehicleId, (item): item is number => isInteger(item) && item >= 0 && item < 255) &&
    isNonNegativeInteger(value['serverTimeMs'])
  );
}

/** A relay frame: every player in an instance at one tick. */
export interface InstanceSnapshot {
  readonly schemaVersion: typeof NET_SCHEMA_VERSION;
  readonly instanceId: InstanceId;
  readonly serverTimeMs: number;
  readonly players: readonly PlayerTransformSnapshot[];
}

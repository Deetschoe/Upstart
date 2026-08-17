/**
 * The binary snapshot codec.
 *
 * Every read and write is derived from `NET_SNAPSHOT_LAYOUT`, as the contract comment in
 * `@grandfun/shared/src/net.ts` requires — no offset and no stride is written down twice.
 * Little-endian on every `DataView` call, no padding, never JSON.
 *
 * ## Clamping, not wrapping
 *
 * `NET_VELOCITY_SCALE` is 1000 into an int16, so the wire tops out at ±32.767 m/s and
 * flight and vehicle speeds reach past it. `DataView.setInt16` wraps silently, which
 * would send a car north at 32 m/s when it is driving south at 40. Every quantised value
 * is therefore clamped into its wire type's range before it is written: a clamped avatar
 * is briefly slower than it should be, a wrapped one is somewhere else entirely.
 *
 * ## Hostile input
 *
 * `decodeInstanceFrame` runs on socket bytes before anything has vetted them. It returns
 * `null` for every malformed frame and throws for none.
 */

import type {
  InstanceSnapshot,
  NetFieldSpec,
  NetWireType,
  PlayerStateFields,
  PlayerTransformSnapshot,
} from '@grandfun/shared';
import {
  NET_INSTANCE_CAP,
  NET_NO_VEHICLE,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_LAYOUT,
  NET_SNAPSHOT_OFFSETS,
  decodePlayerStateByte,
  encodePlayerStateByte,
} from '@grandfun/shared';

/** `float64 serverTimeMs` + `uint8 instanceId` + `uint8 playerCount`. */
export const NET_FRAME_HEADER_BYTES = 10;

const SERVER_TIME_OFFSET = 0;
const INSTANCE_ID_OFFSET = 8;
const PLAYER_COUNT_OFFSET = 9;

/** Inclusive wire ranges, in hex so no byte count can be mistaken for one of them. */
const WIRE_RANGES: Readonly<Record<NetWireType, readonly [number, number]>> = Object.freeze({
  uint8: [0, 0xff],
  uint16: [0, 0xffff],
  int16: [-0x8000, 0x7fff],
  int32: [-0x8000_0000, 0x7fff_ffff],
});

interface PlacedField extends NetFieldSpec {
  readonly offset: number;
}

/**
 * The layout with its offsets resolved once, at module load. `NET_SNAPSHOT_OFFSETS` is
 * built from `NET_SNAPSHOT_LAYOUT` in the same file, so every name resolves; the fallback
 * exists to satisfy `noUncheckedIndexedAccess`, not because it is reachable.
 */
const PLACED_FIELDS: readonly PlacedField[] = Object.freeze(
  NET_SNAPSHOT_LAYOUT.map((field) => ({ ...field, offset: NET_SNAPSHOT_OFFSETS[field.name] ?? 0 })),
);

/**
 * What an undecodable `state` byte reads as. Reserved bits set or the movement code 3 can
 * only come from a corrupt or hostile frame, and a sober walker on the ground is the
 * harmless reading: the avatar animates on foot instead of the decode failing.
 */
const HARMLESS_STATE: PlayerStateFields = Object.freeze({
  state: 'walking',
  drunk: false,
  airborne: false,
});

function writeField(view: DataView, offset: number, type: NetWireType, value: number): void {
  const [min, max] = WIRE_RANGES[type];
  const quantised = Math.min(max, Math.max(min, Math.round(value)));
  switch (type) {
    case 'uint8':
      view.setUint8(offset, quantised);
      return;
    case 'uint16':
      view.setUint16(offset, quantised, true);
      return;
    case 'int16':
      view.setInt16(offset, quantised, true);
      return;
    case 'int32':
      view.setInt32(offset, quantised, true);
      return;
  }
}

function readField(view: DataView, offset: number, type: NetWireType): number {
  switch (type) {
    case 'uint8':
      return view.getUint8(offset);
    case 'uint16':
      return view.getUint16(offset, true);
    case 'int16':
      return view.getInt16(offset, true);
    case 'int32':
      return view.getInt32(offset, true);
  }
}

/** The unscaled value each layout field carries, keyed by the layout's own field names. */
function fieldValue(name: string, snapshot: PlayerTransformSnapshot): number {
  switch (name) {
    case 'playerId':
      return snapshot.playerId;
    case 'positionX':
      return snapshot.position.x;
    case 'positionY':
      return snapshot.position.y;
    case 'positionZ':
      return snapshot.position.z;
    case 'rotationX':
      return snapshot.rotation.x;
    case 'rotationY':
      return snapshot.rotation.y;
    case 'rotationZ':
      return snapshot.rotation.z;
    case 'rotationW':
      return snapshot.rotation.w;
    case 'velocityX':
      return snapshot.velocity.x;
    case 'velocityY':
      return snapshot.velocity.y;
    case 'velocityZ':
      return snapshot.velocity.z;
    case 'state':
      // The whole bitfield — movement in bits 0–1, drunk bit 2, airborne bit 3.
      return encodePlayerStateByte(snapshot);
    case 'vehicleId':
      return snapshot.vehicleId ?? NET_NO_VEHICLE;
    default:
      return 0;
  }
}

/** Writes one player at `byteOffset`, occupying `NET_SNAPSHOT_BYTE_LENGTH` bytes. */
export function encodeSnapshot(
  view: DataView,
  byteOffset: number,
  snapshot: PlayerTransformSnapshot,
): void {
  for (const field of PLACED_FIELDS) {
    writeField(
      view,
      byteOffset + field.offset,
      field.type,
      fieldValue(field.name, snapshot) * field.scale,
    );
  }
}

/**
 * Reads one player from `byteOffset`. `serverTimeMs` comes from the frame header — it is
 * identical across a frame, so it is carried once rather than per player.
 */
export function decodeSnapshot(
  view: DataView,
  byteOffset: number,
  serverTimeMs: number,
): PlayerTransformSnapshot {
  const values: Record<string, number> = {};
  for (const field of PLACED_FIELDS) {
    values[field.name] = readField(view, byteOffset + field.offset, field.type) / field.scale;
  }
  const at = (name: string): number => values[name] ?? 0;

  const stateFields = decodePlayerStateByte(at('state')) ?? HARMLESS_STATE;
  const vehicleCode = at('vehicleId');

  return {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId: at('playerId'),
    position: { x: at('positionX'), y: at('positionY'), z: at('positionZ') },
    rotation: {
      x: at('rotationX'),
      y: at('rotationY'),
      z: at('rotationZ'),
      w: at('rotationW'),
    },
    velocity: { x: at('velocityX'), y: at('velocityY'), z: at('velocityZ') },
    state: stateFields.state,
    drunk: stateFields.drunk,
    airborne: stateFields.airborne,
    vehicleId: vehicleCode === NET_NO_VEHICLE ? null : vehicleCode,
    serverTimeMs,
  };
}

/**
 * The whole instance as one buffer: header, then one record per player.
 *
 * An over-full instance is truncated to `NET_INSTANCE_CAP` rather than encoded, because a
 * count the decoder rejects would drop the frame for every client instead of one player.
 */
export function encodeInstanceFrame(snapshot: InstanceSnapshot): ArrayBuffer {
  const players = snapshot.players.slice(0, NET_INSTANCE_CAP);
  const buffer = new ArrayBuffer(
    NET_FRAME_HEADER_BYTES + players.length * NET_SNAPSHOT_BYTE_LENGTH,
  );
  const view = new DataView(buffer);

  view.setFloat64(SERVER_TIME_OFFSET, snapshot.serverTimeMs, true);
  view.setUint8(INSTANCE_ID_OFFSET, snapshot.instanceId);
  view.setUint8(PLAYER_COUNT_OFFSET, players.length);

  players.forEach((player, index) => {
    encodeSnapshot(view, NET_FRAME_HEADER_BYTES + index * NET_SNAPSHOT_BYTE_LENGTH, player);
  });
  return buffer;
}

/** Returns `null` for anything that is not exactly one well-formed frame. Never throws. */
export function decodeInstanceFrame(buffer: ArrayBuffer): InstanceSnapshot | null {
  if (buffer.byteLength < NET_FRAME_HEADER_BYTES) return null;
  const view = new DataView(buffer);

  const playerCount = view.getUint8(PLAYER_COUNT_OFFSET);
  if (playerCount > NET_INSTANCE_CAP) return null;
  if (buffer.byteLength !== NET_FRAME_HEADER_BYTES + playerCount * NET_SNAPSHOT_BYTE_LENGTH) {
    return null;
  }

  // Garbage bytes read as NaN or a negative epoch, which `isPlayerTransformSnapshot`
  // rejects anyway — cheaper to drop the frame here than to hand it downstream.
  const serverTimeMs = view.getFloat64(SERVER_TIME_OFFSET, true);
  if (!Number.isInteger(serverTimeMs) || serverTimeMs < 0) return null;

  const players: PlayerTransformSnapshot[] = [];
  for (let index = 0; index < playerCount; index += 1) {
    players.push(
      decodeSnapshot(view, NET_FRAME_HEADER_BYTES + index * NET_SNAPSHOT_BYTE_LENGTH, serverTimeMs),
    );
  }

  return {
    schemaVersion: NET_SCHEMA_VERSION,
    instanceId: view.getUint8(INSTANCE_ID_OFFSET),
    serverTimeMs,
    players,
  };
}

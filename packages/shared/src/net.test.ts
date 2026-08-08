import { describe, expect, it } from 'vitest';
import { IDENTITY_QUATERNION, ZERO_VEC3 } from './coords.js';
import type { PlayerTransformSnapshot } from './net.js';
import {
  NET_INSTANCE_CAP,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_LAYOUT,
  NET_SNAPSHOT_OFFSETS,
  NET_SNAPSHOT_RATE_HZ,
  PLAYER_MOVEMENT_STATE_CODES,
  isPlayerTransformSnapshot,
} from './net.js';
import { NET_SCHEMA_VERSION } from './version.js';

const snapshot: PlayerTransformSnapshot = {
  schemaVersion: NET_SCHEMA_VERSION,
  playerId: 17,
  position: { x: 3012.5, y: 14.2, z: -742.75 },
  rotation: IDENTITY_QUATERNION,
  velocity: { x: 8.1, y: 0, z: -0.4 },
  state: 'driving',
  vehicleId: 3,
  serverTimeMs: 1_786_000_000_000,
};

describe('the wire layout', () => {
  it('derives its byte length from the layout rather than a magic number', () => {
    const expected = { uint8: 1, uint16: 2, int16: 2, int32: 4 };
    const sum = NET_SNAPSHOT_LAYOUT.reduce((total, field) => total + expected[field.type], 0);
    expect(NET_SNAPSHOT_BYTE_LENGTH).toBe(sum);
    expect(NET_SNAPSHOT_BYTE_LENGTH).toBe(30);
  });

  it('lays fields out contiguously with no padding', () => {
    expect(NET_SNAPSHOT_OFFSETS['playerId']).toBe(0);
    expect(NET_SNAPSHOT_OFFSETS['positionX']).toBe(2);
    expect(NET_SNAPSHOT_OFFSETS['rotationX']).toBe(14);
    expect(NET_SNAPSHOT_OFFSETS['velocityX']).toBe(22);
    expect(NET_SNAPSHOT_OFFSETS['state']).toBe(28);
    expect(NET_SNAPSHOT_OFFSETS['vehicleId']).toBe(29);
    expect(Object.keys(NET_SNAPSHOT_OFFSETS)).toHaveLength(NET_SNAPSHOT_LAYOUT.length);
  });

  it('holds a full instance inside the stated bandwidth budget', () => {
    const bytesPerSecond = NET_INSTANCE_CAP * NET_SNAPSHOT_RATE_HZ * NET_SNAPSHOT_BYTE_LENGTH;
    expect(bytesPerSecond).toBeLessThan(20_000);
  });

  it('pins state codes to explicit values so reordering cannot change the wire', () => {
    expect(PLAYER_MOVEMENT_STATE_CODES).toEqual({ walking: 0, driving: 1, passenger: 2 });
  });
});

describe('player transform snapshots', () => {
  it('accepts a well-formed snapshot', () => {
    expect(isPlayerTransformSnapshot(snapshot)).toBe(true);
  });

  it('accepts a player on foot', () => {
    expect(
      isPlayerTransformSnapshot({
        ...snapshot,
        state: 'walking',
        vehicleId: null,
        velocity: ZERO_VEC3,
      }),
    ).toBe(true);
  });

  it('rejects values that cannot be encoded', () => {
    expect(isPlayerTransformSnapshot({ ...snapshot, playerId: 70_000 })).toBe(false);
    expect(isPlayerTransformSnapshot({ ...snapshot, playerId: -1 })).toBe(false);
    // 255 is the no-vehicle sentinel and is not a valid vehicle id.
    expect(isPlayerTransformSnapshot({ ...snapshot, vehicleId: 255 })).toBe(false);
    expect(isPlayerTransformSnapshot({ ...snapshot, state: 'flying' })).toBe(false);
    expect(isPlayerTransformSnapshot({ ...snapshot, rotation: { x: 1, y: 1, z: 1, w: 1 } })).toBe(
      false,
    );
    expect(isPlayerTransformSnapshot({ ...snapshot, schemaVersion: 2 })).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import type {
  InstanceSnapshot,
  PlayerMovementState,
  PlayerTransformSnapshot,
} from '@grandfun/shared';
import {
  DEFAULT_INSTANCE_ID,
  NET_INSTANCE_CAP,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_OFFSETS,
  NET_SNAPSHOT_RATE_HZ,
  PLAYER_MOVEMENT_STATES,
  decodePlayerStateByte,
  isPlayerTransformSnapshot,
} from '@grandfun/shared';
import {
  NET_FRAME_HEADER_BYTES,
  decodeInstanceFrame,
  decodeSnapshot,
  encodeInstanceFrame,
  encodeSnapshot,
} from './codec.js';

/**
 * mulberry32. A seeded PRNG so a failure is reproducible — `Math.random` would make this
 * suite flap on one snapshot in a thousand and never on the same one twice.
 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTripOne(snapshot: PlayerTransformSnapshot): PlayerTransformSnapshot {
  const view = new DataView(new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH));
  encodeSnapshot(view, 0, snapshot);
  return decodeSnapshot(view, 0, snapshot.serverTimeMs);
}

const SERVER_TIME_MS = 1_786_000_000_000;

function makeSnapshot(overrides: Partial<PlayerTransformSnapshot> = {}): PlayerTransformSnapshot {
  return {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId: 7,
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
    serverTimeMs: SERVER_TIME_MS,
    ...overrides,
  };
}

describe('the per-player codec', () => {
  it('round-trips a thousand seeded snapshots inside the quantisation tolerances', () => {
    const random = mulberry32(0x5f3759df);
    let worstPosition = 0;
    let worstRotation = 0;
    let worstVelocity = 0;

    for (let i = 0; i < 1000; i += 1) {
      // A random unit quaternion, and speeds inside the ±32.767 m/s the wire can hold —
      // clamping is tested separately, and a clamped value has no round-trip tolerance.
      const raw = {
        x: random() * 2 - 1,
        y: random() * 2 - 1,
        z: random() * 2 - 1,
        w: random() * 2 - 1,
      };
      const length = Math.hypot(raw.x, raw.y, raw.z, raw.w) || 1;
      const state = PLAYER_MOVEMENT_STATES[Math.floor(random() * PLAYER_MOVEMENT_STATES.length)];
      const vehicleRoll = Math.floor(random() * 255);

      const input = makeSnapshot({
        playerId: Math.floor(random() * 0x10000),
        position: {
          x: (random() * 2 - 1) * 12_000,
          y: (random() * 2 - 1) * 400,
          z: (random() * 2 - 1) * 12_000,
        },
        rotation: { x: raw.x / length, y: raw.y / length, z: raw.z / length, w: raw.w / length },
        velocity: {
          x: (random() * 2 - 1) * 32,
          y: (random() * 2 - 1) * 32,
          z: (random() * 2 - 1) * 32,
        },
        state: state ?? 'walking',
        vehicleId: vehicleRoll === 0 ? null : vehicleRoll - 1,
      });
      const output = roundTripOne(input);

      expect(isPlayerTransformSnapshot(output)).toBe(true);
      expect(output.playerId).toBe(input.playerId);
      expect(output.state).toBe(input.state);
      expect(output.vehicleId).toBe(input.vehicleId);

      for (const axis of ['x', 'y', 'z'] as const) {
        worstPosition = Math.max(
          worstPosition,
          Math.abs(output.position[axis] - input.position[axis]),
        );
        worstVelocity = Math.max(
          worstVelocity,
          Math.abs(output.velocity[axis] - input.velocity[axis]),
        );
      }
      for (const axis of ['x', 'y', 'z', 'w'] as const) {
        worstRotation = Math.max(
          worstRotation,
          Math.abs(output.rotation[axis] - input.rotation[axis]),
        );
      }
    }

    expect(worstPosition).toBeLessThanOrEqual(0.0005);
    expect(worstRotation).toBeLessThanOrEqual(3.1e-5);
    expect(worstVelocity).toBeLessThanOrEqual(0.0005);
  });

  it('clamps a velocity past the int16 ceiling instead of wrapping its sign', () => {
    const fast = roundTripOne(makeSnapshot({ velocity: { x: 100, y: -100, z: 0 } }));
    expect(fast.velocity.x).toBeCloseTo(32.767, 6);
    expect(fast.velocity.y).toBeCloseTo(-32.768, 6);
    expect(fast.velocity.x).toBeGreaterThan(0);
    expect(fast.velocity.y).toBeLessThan(0);
  });

  it('clamps a position past the int32 ceiling instead of wrapping its sign', () => {
    const far = roundTripOne(makeSnapshot({ position: { x: 9_000_000, y: -9_000_000, z: 0 } }));
    expect(far.position.x).toBeGreaterThan(0);
    expect(far.position.y).toBeLessThan(0);
  });

  it('survives a rotation at exactly ±1', () => {
    const positive = roundTripOne(makeSnapshot({ rotation: { x: 1, y: 0, z: 0, w: 0 } }));
    expect(positive.rotation.x).toBeCloseTo(1, 6);
    const negative = roundTripOne(makeSnapshot({ rotation: { x: -1, y: 0, z: 0, w: 0 } }));
    expect(negative.rotation.x).toBeCloseTo(-1, 6);
  });

  it('carries every movement state across the wire', () => {
    for (const state of PLAYER_MOVEMENT_STATES) {
      expect(roundTripOne(makeSnapshot({ state })).state).toBe(state);
    }
  });

  it('round-trips every movement × drunk × airborne combination in the one state byte', () => {
    // The +0 B/s claim in the wire ledger: the flags fit the byte that already exists.
    expect(NET_SNAPSHOT_BYTE_LENGTH).toBe(30);
    for (const state of PLAYER_MOVEMENT_STATES) {
      for (const drunk of [false, true]) {
        for (const airborne of [false, true]) {
          const output = roundTripOne(makeSnapshot({ state, drunk, airborne }));
          expect(output.state).toBe(state);
          expect(output.drunk).toBe(drunk);
          expect(output.airborne).toBe(airborne);
        }
      }
    }
  });

  it('reads a reserved-bits-set state byte as the harmless sober walker, per the null decode', () => {
    // The helper is the strict half: any reserved bit decodes to null.
    expect(decodePlayerStateByte(0b0001_0110)).toBeNull();

    // The frame decoder degrades rather than fails: a hostile byte costs the flags, never
    // the player's position.
    const view = new DataView(new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH));
    encodeSnapshot(view, 0, makeSnapshot({ state: 'driving', drunk: true, airborne: true }));
    view.setUint8(NET_SNAPSHOT_OFFSETS['state'] ?? 28, 0b1111_1111);
    const decoded = decodeSnapshot(view, 0, SERVER_TIME_MS);
    expect(decoded.state).toBe('walking');
    expect(decoded.drunk).toBe(false);
    expect(decoded.airborne).toBe(false);
  });

  it('distinguishes no vehicle from the highest real vehicle id', () => {
    expect(roundTripOne(makeSnapshot({ vehicleId: null })).vehicleId).toBeNull();
    expect(roundTripOne(makeSnapshot({ vehicleId: 254 })).vehicleId).toBe(254);
    expect(roundTripOne(makeSnapshot({ vehicleId: 0 })).vehicleId).toBe(0);
  });

  it('writes exactly one record and nothing beyond it', () => {
    const view = new DataView(new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH * 2));
    encodeSnapshot(view, NET_SNAPSHOT_BYTE_LENGTH, makeSnapshot({ playerId: 0xbeef }));
    for (let i = 0; i < NET_SNAPSHOT_BYTE_LENGTH; i += 1) {
      expect(view.getUint8(i)).toBe(0);
    }
    expect(decodeSnapshot(view, NET_SNAPSHOT_BYTE_LENGTH, SERVER_TIME_MS).playerId).toBe(0xbeef);
  });
});

function fullInstance(count: number): InstanceSnapshot {
  const random = mulberry32(0xc0ffee);
  const players: PlayerTransformSnapshot[] = [];
  for (let i = 0; i < count; i += 1) {
    const state: PlayerMovementState =
      PLAYER_MOVEMENT_STATES[i % PLAYER_MOVEMENT_STATES.length] ?? 'walking';
    players.push(
      makeSnapshot({
        playerId: i,
        position: { x: random() * 1000, y: random() * 50, z: random() * -1000 },
        velocity: { x: random() * 10, y: 0, z: random() * -10 },
        state,
        vehicleId: state === 'walking' ? null : i,
      }),
    );
  }
  return {
    schemaVersion: NET_SCHEMA_VERSION,
    instanceId: DEFAULT_INSTANCE_ID,
    serverTimeMs: SERVER_TIME_MS,
    players,
  };
}

describe('the instance frame', () => {
  it('fits a full instance in the budgeted frame size', () => {
    const buffer = encodeInstanceFrame(fullInstance(NET_INSTANCE_CAP));
    expect(buffer.byteLength).toBe(910);
    // The figure the plan and this codec are both costed against. If either the header or
    // the per-player stride moves, downstream bandwidth moves with it and this fails.
    expect(910 * NET_SNAPSHOT_RATE_HZ).toBe(13_650);
    expect(NET_FRAME_HEADER_BYTES + NET_INSTANCE_CAP * NET_SNAPSHOT_BYTE_LENGTH).toBe(910);
  });

  it('round-trips a full instance', () => {
    const input = fullInstance(NET_INSTANCE_CAP);
    const output = decodeInstanceFrame(encodeInstanceFrame(input));
    expect(output).not.toBeNull();
    if (output === null) return;

    expect(output.instanceId).toBe(DEFAULT_INSTANCE_ID);
    expect(output.serverTimeMs).toBe(SERVER_TIME_MS);
    expect(output.players).toHaveLength(NET_INSTANCE_CAP);
    output.players.forEach((player, index) => {
      const expected = input.players[index];
      expect(expected).toBeDefined();
      if (expected === undefined) return;
      expect(isPlayerTransformSnapshot(player)).toBe(true);
      expect(player.playerId).toBe(expected.playerId);
      expect(player.state).toBe(expected.state);
      expect(player.vehicleId).toBe(expected.vehicleId);
      expect(player.position.x).toBeCloseTo(expected.position.x, 3);
      expect(player.serverTimeMs).toBe(SERVER_TIME_MS);
    });
  });

  it('round-trips an empty instance', () => {
    const output = decodeInstanceFrame(encodeInstanceFrame(fullInstance(0)));
    expect(output?.players).toHaveLength(0);
  });

  it('truncates an over-full instance rather than emitting an undecodable frame', () => {
    const buffer = encodeInstanceFrame(fullInstance(NET_INSTANCE_CAP + 5));
    expect(buffer.byteLength).toBe(910);
    expect(decodeInstanceFrame(buffer)?.players).toHaveLength(NET_INSTANCE_CAP);
  });

  it('rejects malformed buffers without throwing', () => {
    const good = encodeInstanceFrame(fullInstance(4));

    const truncated = good.slice(0, good.byteLength - 1);
    expect(decodeInstanceFrame(truncated)).toBeNull();

    const oversized = new ArrayBuffer(good.byteLength + 1);
    new Uint8Array(oversized).set(new Uint8Array(good));
    expect(decodeInstanceFrame(oversized)).toBeNull();

    expect(decodeInstanceFrame(new ArrayBuffer(0))).toBeNull();
    expect(decodeInstanceFrame(new ArrayBuffer(NET_FRAME_HEADER_BYTES - 1))).toBeNull();

    // A header claiming 31 players, with the bytes to back it up.
    const overCap = new ArrayBuffer(NET_FRAME_HEADER_BYTES + 31 * NET_SNAPSHOT_BYTE_LENGTH);
    const overCapView = new DataView(overCap);
    overCapView.setFloat64(0, SERVER_TIME_MS, true);
    overCapView.setUint8(9, 31);
    expect(decodeInstanceFrame(overCap)).toBeNull();

    const random = mulberry32(0xdecafbad);
    for (let i = 0; i < 200; i += 1) {
      const garbage = new Uint8Array(Math.floor(random() * 2000));
      for (let byte = 0; byte < garbage.length; byte += 1) {
        garbage[byte] = Math.floor(random() * 256);
      }
      expect(() => decodeInstanceFrame(garbage.buffer)).not.toThrow();
    }
  });

  it('rejects a frame whose clock is not a usable epoch', () => {
    const buffer = encodeInstanceFrame(fullInstance(2));
    const view = new DataView(buffer);
    view.setFloat64(0, Number.NaN, true);
    expect(decodeInstanceFrame(buffer)).toBeNull();
    view.setFloat64(0, -1, true);
    expect(decodeInstanceFrame(buffer)).toBeNull();
  });
});

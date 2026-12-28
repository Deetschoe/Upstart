import { describe, expect, it } from 'vitest';
import {
  IDENTITY_QUATERNION,
  NET_INTERPOLATION_DELAY_MS,
  NET_MAX_EXTRAPOLATION_MS,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_RATE_HZ,
  ZERO_VEC3,
} from '@upstart/shared';
import type {
  LocalPosition,
  LocalVelocity,
  PlayerId,
  PlayerTransformSnapshot,
  Quaternion,
} from '@upstart/shared';
import {
  NET_SAMPLE_RETENTION_MS,
  createInterpolationBuffer,
  slerpQuaternion,
} from './interpolation.js';

const PLAYER: PlayerId = 7;

function snapshot(
  serverTimeMs: number,
  position: LocalPosition,
  velocity: LocalVelocity = ZERO_VEC3,
  rotation: Quaternion = IDENTITY_QUATERNION,
  playerId: PlayerId = PLAYER,
): PlayerTransformSnapshot {
  return {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId,
    position,
    rotation,
    velocity,
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
    serverTimeMs,
  };
}

/**
 * mulberry32. Twelve lines of arithmetic instead of `Math.random`, so a failure here is
 * reproducible from the seed rather than showing up once a week in CI.
 */
function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The walker. 2 m/s due East, three seconds of it, sent at the contract's 15 Hz.
const WALK_SPEED_MPS = 2;
const WALK_DURATION_MS = 3000;
const INPUT_INTERVAL_MS = 1000 / NET_SNAPSHOT_RATE_HZ;
const FRAME_MS = 1000 / 60;

function walkerSnapshots(): readonly PlayerTransformSnapshot[] {
  const snapshots: PlayerTransformSnapshot[] = [];
  for (let index = 0; index * INPUT_INTERVAL_MS <= WALK_DURATION_MS; index += 1) {
    // Integer milliseconds, because that is what the relay clock puts on the wire.
    const serverTimeMs = Math.round(index * INPUT_INTERVAL_MS);
    snapshots.push(
      snapshot(
        serverTimeMs,
        { x: (WALK_SPEED_MPS * serverTimeMs) / 1000, y: 0, z: 0 },
        { x: WALK_SPEED_MPS, y: 0, z: 0 },
      ),
    );
  }
  return snapshots;
}

function expectedWalkerX(nowMs: number): number {
  return (WALK_SPEED_MPS * (nowMs - NET_INTERPOLATION_DELAY_MS)) / 1000;
}

describe('the interpolation buffer', () => {
  it('returns null for a player it has never heard of', () => {
    const buffer = createInterpolationBuffer();
    expect(buffer.sample(PLAYER, 1000)).toBeNull();
  });

  it('reproduces a straight-line walker within 2 cm at 60 Hz against 15 Hz input', () => {
    const buffer = createInterpolationBuffer();
    const snapshots = walkerSnapshots();
    let nextToDeliver = 0;
    let worstErrorM = 0;
    let samplesChecked = 0;

    for (let frame = 0; frame * FRAME_MS <= WALK_DURATION_MS; frame += 1) {
      const nowMs = frame * FRAME_MS;
      while (nextToDeliver < snapshots.length) {
        const pending = snapshots[nextToDeliver];
        if (pending === undefined || pending.serverTimeMs > nowMs) break;
        buffer.push(pending);
        nextToDeliver += 1;
      }
      // Before the delay has elapsed there is nothing in the past to render.
      if (nowMs < NET_INTERPOLATION_DELAY_MS) continue;

      const transform = buffer.sample(PLAYER, nowMs);
      expect(transform).not.toBeNull();
      if (transform === null) return;
      expect(transform.fade).toBe(1);
      worstErrorM = Math.max(worstErrorM, Math.abs(transform.position.x - expectedWalkerX(nowMs)));
      samplesChecked += 1;
    }

    expect(samplesChecked).toBeGreaterThan(150);
    expect(worstErrorM).toBeLessThan(0.02);
  });

  it('holds that 2 cm through jitter, reordering and packet loss', () => {
    const buffer = createInterpolationBuffer();
    const random = createPrng(0x5f3759df);
    const snapshots = walkerSnapshots();

    // Each snapshot gets an independent arrival time, so a later one routinely lands
    // first — the out-of-order case the insert has to survive in production.
    const arrivals = snapshots
      .map((item, index) => ({
        item,
        // Up to 30 ms of jitter keeps arrival inside the 100 ms render delay, which is
        // the whole reason the delay is 100 ms.
        arrivalMs: item.serverTimeMs + random() * 30,
        // 4% loss, but never the first sample: with nothing delivered there is nothing
        // to be accurate about.
        dropped: index > 0 && random() < 0.04,
      }))
      .filter((arrival) => !arrival.dropped)
      .sort((a, b) => a.arrivalMs - b.arrivalMs);

    let nextToDeliver = 0;
    let worstErrorM = 0;

    for (let frame = 0; frame * FRAME_MS <= WALK_DURATION_MS; frame += 1) {
      const nowMs = frame * FRAME_MS;
      while (nextToDeliver < arrivals.length) {
        const pending = arrivals[nextToDeliver];
        if (pending === undefined || pending.arrivalMs > nowMs) break;
        buffer.push(pending.item);
        nextToDeliver += 1;
      }
      if (nowMs < NET_INTERPOLATION_DELAY_MS) continue;

      const transform = buffer.sample(PLAYER, nowMs);
      expect(transform).not.toBeNull();
      if (transform === null) return;
      // Constant velocity means dead reckoning across a gap is as accurate as a lerp,
      // but the avatar must never be reported as fully dissolved on a live feed.
      expect(transform.fade).toBeGreaterThan(0);
      worstErrorM = Math.max(worstErrorM, Math.abs(transform.position.x - expectedWalkerX(nowMs)));
    }

    expect(worstErrorM).toBeLessThan(0.02);
  });

  it('extrapolates a starved player for 250 ms and fades it out at 251', () => {
    const buffer = createInterpolationBuffer();
    const velocity = { x: WALK_SPEED_MPS, y: 0, z: 0 };
    for (const serverTimeMs of [0, 67, 133, 200]) {
      buffer.push(
        snapshot(serverTimeMs, { x: (WALK_SPEED_MPS * serverTimeMs) / 1000, y: 0, z: 0 }, velocity),
      );
    }
    const lastKnownX = (WALK_SPEED_MPS * 200) / 1000;

    // `nowMs` for a render time `aheadMs` past the newest sample.
    const at = (aheadMs: number): number => 200 + aheadMs + NET_INTERPOLATION_DELAY_MS;

    const halfway = buffer.sample(PLAYER, at(NET_MAX_EXTRAPOLATION_MS / 2));
    expect(halfway).not.toBeNull();
    expect(halfway?.fade).toBeCloseTo(0.5, 12);
    expect(halfway?.position.x).toBeCloseTo(lastKnownX + WALK_SPEED_MPS * 0.125, 12);

    const edge = buffer.sample(PLAYER, at(NET_MAX_EXTRAPOLATION_MS - 1));
    expect(edge?.fade).toBeGreaterThan(0);
    // The full 250 ms of dead reckoning happened, even though it ends invisible.
    expect(edge?.position.x).toBeCloseTo(lastKnownX + WALK_SPEED_MPS * 0.249, 12);

    expect(buffer.sample(PLAYER, at(NET_MAX_EXTRAPOLATION_MS))?.fade).toBe(0);
    expect(buffer.sample(PLAYER, at(NET_MAX_EXTRAPOLATION_MS + 1))?.fade).toBe(0);

    // Past the window the position stops moving instead of walking into the Pacific.
    const stopped = buffer.sample(PLAYER, at(NET_MAX_EXTRAPOLATION_MS + 5000));
    expect(stopped?.position.x).toBeCloseTo(lastKnownX + WALK_SPEED_MPS * 0.25, 12);
  });

  it('gives the same answer whether t=100 arrives before or after t=200', () => {
    const positions: readonly [number, LocalPosition][] = [
      [0, { x: 0, y: 0, z: 0 }],
      [100, { x: 0.2, y: 1, z: -3 }],
      [200, { x: 0.4, y: 2, z: -7 }],
    ];
    const rotations: readonly Quaternion[] = [
      IDENTITY_QUATERNION,
      { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 },
      { x: 0, y: 1, z: 0, w: 0 },
    ];
    const build = (index: number): PlayerTransformSnapshot => {
      const entry = positions[index];
      const rotation = rotations[index];
      if (entry === undefined || rotation === undefined) throw new Error('bad fixture index');
      return snapshot(entry[0], entry[1], { x: 2, y: 0, z: 0 }, rotation);
    };

    const inOrder = createInterpolationBuffer();
    inOrder.push(build(0));
    inOrder.push(build(1));
    inOrder.push(build(2));

    const outOfOrder = createInterpolationBuffer();
    outOfOrder.push(build(0));
    outOfOrder.push(build(2));
    outOfOrder.push(build(1));

    for (let nowMs = 50; nowMs <= 400; nowMs += 10) {
      expect(outOfOrder.sample(PLAYER, nowMs)).toEqual(inOrder.sample(PLAYER, nowMs));
    }
  });

  it('drops samples older than one second', () => {
    const buffer = createInterpolationBuffer();
    buffer.push(snapshot(0, { x: 0, y: 0, z: 0 }));
    buffer.push(snapshot(NET_SAMPLE_RETENTION_MS + 500, { x: 100, y: 0, z: 0 }));

    // Render time 800 ms. Had t=0 survived, this would interpolate to roughly x=53.
    const transform = buffer.sample(PLAYER, 800 + NET_INTERPOLATION_DELAY_MS);
    expect(transform?.position.x).toBe(100);
    expect(transform?.fade).toBe(1);
  });

  it('forgets a player, because relay ids are reused', () => {
    const buffer = createInterpolationBuffer();
    buffer.push(snapshot(0, { x: 5, y: 0, z: 0 }));
    expect(buffer.sample(PLAYER, 0)).not.toBeNull();
    buffer.forget(PLAYER);
    expect(buffer.sample(PLAYER, 0)).toBeNull();
  });

  it('keeps players independent', () => {
    const buffer = createInterpolationBuffer();
    buffer.push(snapshot(0, { x: 1, y: 0, z: 0 }, ZERO_VEC3, IDENTITY_QUATERNION, 1));
    buffer.push(snapshot(0, { x: 2, y: 0, z: 0 }, ZERO_VEC3, IDENTITY_QUATERNION, 2));
    expect(buffer.sample(1, 0)?.position.x).toBe(1);
    expect(buffer.sample(2, 0)?.position.x).toBe(2);
  });
});

/** Angle in radians between two unit quaternions, sign-insensitive. */
function angleBetween(a: Quaternion, b: Quaternion): number {
  const dot = Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w);
  return 2 * Math.acos(Math.min(dot, 1));
}

function lengthOf(q: Quaternion): number {
  return Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
}

describe('slerpQuaternion', () => {
  // 180 degrees about +Y. The hardest case: dot is exactly 0, so neither the
  // linear shortcut nor the sign flip applies and the real arc has to be right.
  const HALF_TURN_Y: Quaternion = { x: 0, y: 1, z: 0, w: 0 };
  const QUARTER_TURN_Y: Quaternion = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };

  it('returns the endpoints', () => {
    expect(slerpQuaternion(IDENTITY_QUATERNION, HALF_TURN_Y, 0)).toEqual(IDENTITY_QUATERNION);
    const end = slerpQuaternion(IDENTITY_QUATERNION, HALF_TURN_Y, 1);
    expect(angleBetween(end, HALF_TURN_Y)).toBeCloseTo(0, 12);
  });

  it('splits a 180 degree rotation into two equal 90 degree arcs', () => {
    const middle = slerpQuaternion(IDENTITY_QUATERNION, HALF_TURN_Y, 0.5);
    expect(lengthOf(middle)).toBeCloseTo(1, 12);
    expect(angleBetween(middle, IDENTITY_QUATERNION)).toBeCloseTo(Math.PI / 2, 12);
    expect(angleBetween(middle, HALF_TURN_Y)).toBeCloseTo(Math.PI / 2, 12);
    // Explicitly the 90-degree turn about +Y, not about some other axis of the same angle.
    expect(angleBetween(middle, QUARTER_TURN_Y)).toBeCloseTo(0, 12);
  });

  it('takes the short way round when one end arrives negated', () => {
    const negated: Quaternion = {
      x: -QUARTER_TURN_Y.x,
      y: -QUARTER_TURN_Y.y,
      z: -QUARTER_TURN_Y.z,
      w: -QUARTER_TURN_Y.w,
    };
    const middle = slerpQuaternion(IDENTITY_QUATERNION, negated, 0.5);
    expect(lengthOf(middle)).toBeCloseTo(1, 12);
    // 45 degrees along the short arc, not 157.5 degrees the other way.
    expect(angleBetween(middle, IDENTITY_QUATERNION)).toBeCloseTo(Math.PI / 4, 12);
    // Identical to slerping the un-negated pair, since they are the same rotation.
    const direct = slerpQuaternion(IDENTITY_QUATERNION, QUARTER_TURN_Y, 0.5);
    expect(angleBetween(middle, direct)).toBeCloseTo(0, 12);
  });

  it('stays unit length for nearly parallel rotations', () => {
    // 1e-9 apart: sin(theta) here is ~1e-9 and dividing by it is how a naive slerp
    // produces NaN. The linear branch exists for exactly this input.
    const nudged = slerpQuaternion(IDENTITY_QUATERNION, { x: 1e-9, y: 0, z: 0, w: 1 }, 0.5);
    expect(Number.isNaN(nudged.x)).toBe(false);
    expect(lengthOf(nudged)).toBeCloseTo(1, 12);

    // And for two literally identical rotations.
    const same = slerpQuaternion(QUARTER_TURN_Y, QUARTER_TURN_Y, 0.37);
    expect(lengthOf(same)).toBeCloseTo(1, 12);
    expect(angleBetween(same, QUARTER_TURN_Y)).toBeCloseTo(0, 12);
  });
});

describe('a stream that goes quiet on purpose', () => {
  const walk: LocalVelocity = { x: 1.5, y: 0, z: 0 };

  it('leaves somebody standing where they said they stand, for as long as it takes', () => {
    const buffer = createInterpolationBuffer({ restful: true });
    buffer.push(snapshot(0, { x: 0, y: 0, z: 0 }, walk));
    buffer.push(snapshot(66, { x: 0.1, y: 0, z: 0 }));
    expect(buffer.sample(PLAYER, 600_000)).toMatchObject({ position: { x: 0.1 }, fade: 1 });
  });

  it('sets off from there when they do, and does not drift there over the silence', () => {
    const buffer = createInterpolationBuffer({ restful: true });
    buffer.push(snapshot(0, { x: 0, y: 0, z: 0 }));
    buffer.push(snapshot(60_000, { x: 0.1, y: 0, z: 0 }, walk));
    expect(buffer.sample(PLAYER, 59_900 + NET_INTERPOLATION_DELAY_MS)?.position.x).toBeCloseTo(
      0,
      6,
    );
    expect(buffer.sample(PLAYER, 59_967 + NET_INTERPOLATION_DELAY_MS)?.position.x).toBeCloseTo(
      0.05,
      2,
    );
  });

  it('puts somebody who teleports there at once, without the way between', () => {
    const buffer = createInterpolationBuffer({ restful: true });
    for (let i = 0; i < 5; i += 1) buffer.push(snapshot(i * 66, { x: i / 10, y: 0, z: 0 }, walk));
    buffer.push(snapshot(330, { x: 1500, y: 0, z: 0 }, walk));
    for (let t = 200; t < 400; t += 10)
      expect(buffer.sample(PLAYER, t)?.position.x).toBeGreaterThan(1490);
  });

  it('keeps a flight at full speed in one piece', () => {
    const buffer = createInterpolationBuffer({ restful: true });
    buffer.push(snapshot(0, { x: 0, y: 0, z: 0 }, { x: 32, y: 0, z: 0 }));
    buffer.push(snapshot(66, { x: 2.7, y: 0, z: 0 }, { x: 32, y: 0, z: 0 }));
    expect(buffer.sample(PLAYER, 33 + NET_INTERPOLATION_DELAY_MS)?.position.x).toBeCloseTo(1.35, 1);
  });

  it('lets somebody go who breaks off in the middle of a step', () => {
    const buffer = createInterpolationBuffer({ restful: true });
    buffer.push(snapshot(0, { x: 0, y: 0, z: 0 }, walk));
    expect(buffer.sample(PLAYER, 400)?.fade).toBe(1);
    expect(buffer.sample(PLAYER, 2000)?.fade).toBe(0);
  });
});

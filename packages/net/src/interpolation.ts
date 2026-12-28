/**
 * The remote-player interpolation buffer.
 *
 * Snapshots arrive at `NET_SNAPSHOT_RATE_HZ` — 15 Hz, one every ~67 ms — over a
 * jittery, lossy socket, and the renderer wants a position sixty times a second. The
 * fix is the standard one: hold every remote player {@link NET_INTERPOLATION_DELAY_MS}
 * in the past, so there are almost always two real samples bracketing the moment being
 * drawn, and interpolate between them.
 *
 * Three properties matter and are all tested:
 *
 * - **Time is a parameter.** Nothing here calls `Date.now()` or `performance.now()` and
 *   nothing here sets a timer. The caller passes `nowMs` on the relay's clock, which is
 *   what makes the whole file testable from a hand-built sample sequence.
 * - **Arrival order is not timestamp order.** A snapshot for t=100 can land after the
 *   one for t=200. Samples are therefore inserted by `serverTimeMs`, never appended.
 * - **Running out of data is visible, not silent.** Past the newest sample the position
 *   is extrapolated along `velocity` for at most {@link NET_MAX_EXTRAPOLATION_MS} while
 *   `fade` ramps to 0, so the caller dissolves the avatar instead of watching dead
 *   reckoning walk it through the Mission at 2 m/s forever.
 */

import { NET_INTERPOLATION_DELAY_MS, NET_MAX_EXTRAPOLATION_MS } from '@upstart/shared';
import type { LocalPosition, PlayerId, PlayerTransformSnapshot, Quaternion } from '@upstart/shared';

// ---------------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------------

/**
 * Samples older than this are dropped on the next push.
 *
 * One second is four times the extrapolation window, so a player who has been silent
 * long enough for the buffer to start forgetting is a player who already faded out.
 */
export const NET_SAMPLE_RETENTION_MS = 1000;

/**
 * Hard ceiling on samples held per player.
 *
 * Retention alone bounds a well-behaved sender to ~15 entries. This buffer is fed from
 * a socket, though, and the relay's inbound limit is 60 messages/second — so 60 is the
 * most an abusive peer can land inside the one-second window. The spare slots absorb
 * the boundary case.
 */
const MAX_SAMPLES_PER_PLAYER = 64;

/**
 * Above this dot product the two rotations are within ~1.8 degrees of each other,
 * `sin(theta)` is too close to zero to divide by, and a normalised lerp is
 * indistinguishable from the true arc. Below it, do the real thing.
 */
const SLERP_LINEAR_DOT = 0.9995;

// ---------------------------------------------------------------------------
// Quaternion maths — hand-written, because `three` is banned in this package
// ---------------------------------------------------------------------------

function normaliseQuaternion(x: number, y: number, z: number, w: number): Quaternion {
  const length = Math.sqrt(x * x + y * y + z * z + w * w);
  // A zero-length quaternion is not a rotation. It cannot come off the wire (the codec
  // decodes unit components) but the function must still be total.
  if (length === 0) return { x: 0, y: 0, z: 0, w: 1 };
  return { x: x / length, y: y / length, z: z / length, w: w / length };
}

/**
 * Spherical linear interpolation along the shortest arc.
 *
 * `q` and `-q` name the same rotation, so a negative dot product means the raw pair
 * would sweep the long way round — up to 360 degrees of spin for a rotation the player
 * would describe as small. Negating one end fixes it.
 */
export function slerpQuaternion(a: Quaternion, b: Quaternion, t: number): Quaternion {
  const rawDot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  const sign = rawDot < 0 ? -1 : 1;
  const dot = rawDot * sign;
  const bx = b.x * sign;
  const by = b.y * sign;
  const bz = b.z * sign;
  const bw = b.w * sign;

  if (dot > SLERP_LINEAR_DOT) {
    return normaliseQuaternion(
      a.x + (bx - a.x) * t,
      a.y + (by - a.y) * t,
      a.z + (bz - a.z) * t,
      a.w + (bw - a.w) * t,
    );
  }

  // `dot` can exceed 1 by a float rounding error, and `Math.acos(1 + 1e-16)` is NaN.
  const theta = Math.acos(Math.min(dot, 1));
  const sinTheta = Math.sin(theta);
  const weightA = Math.sin((1 - t) * theta) / sinTheta;
  const weightB = Math.sin(t * theta) / sinTheta;
  return {
    x: a.x * weightA + bx * weightB,
    y: a.y * weightA + by * weightB,
    z: a.z * weightA + bz * weightB,
    w: a.w * weightA + bw * weightB,
  };
}

function lerpPosition(a: LocalPosition, b: LocalPosition, t: number): LocalPosition {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

// ---------------------------------------------------------------------------
// The buffer
// ---------------------------------------------------------------------------

/** What the renderer needs for one remote avatar this frame. */
export interface InterpolatedTransform {
  readonly position: LocalPosition;
  readonly rotation: Quaternion;
  /**
   * 1 while the buffer has data, ramping to 0 across
   * {@link NET_MAX_EXTRAPOLATION_MS} once it has run out. Multiply it into the avatar's
   * opacity; at 0 the avatar should not be drawn at all.
   */
  readonly fade: number;
}

export interface InterpolationBuffer {
  /** Feed a decoded snapshot in. Safe to call out of timestamp order. */
  push(snapshot: PlayerTransformSnapshot): void;
  /**
   * The transform to draw for `playerId` at `nowMs`, which is
   * {@link NET_INTERPOLATION_DELAY_MS} behind that clock. `null` when nothing has ever
   * been received for that player.
   */
  sample(playerId: PlayerId, nowMs: number): InterpolatedTransform | null;
  /**
   * Discard a player entirely. Call this on `leave`: relay ids are reused, and a new
   * occupant of an old id would otherwise be slerped in from the previous player's last
   * known pose.
   */
  forget(playerId: PlayerId): void;
}

export interface InterpolationOptions {
  /**
   * For a stream that goes quiet on purpose, as a room of friends does: see `quiet.ts`.
   *
   * Somebody whose last word was that they stand still is standing there until they say
   * otherwise. They set off from where they stood just before the next message and do not
   * drift there over the whole silence. And somebody who is suddenly somewhere else has
   * teleported: they are there, without the slide.
   */
  readonly restful?: boolean;
}

/** Longer without a word than any hiccup of a steady stream. */
const REST_GAP_MS = 160;
const SET_OFF_MS = 1000 / 15;
/** The fastest anybody goes, with room to spare, and what a late message adds to that. */
const JUMP_MPS = 70;
const JUMP_M = 8;
/** A quiet stream that breaks off in the middle of a step. Long enough to be a slow network. */
const LOST_AFTER_MS = 600;
const LOST_FADE_MS = 900;

function isResting({ velocity }: PlayerTransformSnapshot): boolean {
  return velocity.x === 0 && velocity.y === 0 && velocity.z === 0;
}

export function createInterpolationBuffer(options: InterpolationOptions = {}): InterpolationBuffer {
  const isRestful = options.restful === true;
  // Per player, ordered by `serverTimeMs` ascending. An array rather than a fixed ring:
  // at fifteen-ish entries, `splice` costs less than the modular index arithmetic a
  // real ring would need to keep sorted under out-of-order arrival.
  const samplesByPlayer = new Map<PlayerId, PlayerTransformSnapshot[]>();

  /** Makes what is already there fit to be followed by `next`. */
  function settle(samples: PlayerTransformSnapshot[], next: PlayerTransformSnapshot): void {
    const newest = samples[samples.length - 1];
    if (newest === undefined || next.serverTimeMs <= newest.serverTimeMs) return;
    let gapMs = next.serverTimeMs - newest.serverTimeMs;
    if (gapMs > REST_GAP_MS && isResting(newest)) {
      gapMs = SET_OFF_MS;
      samples.push({ ...newest, serverTimeMs: next.serverTimeMs - SET_OFF_MS });
    }
    const [from, to] = [newest.position, next.position];
    const movedM = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (movedM > JUMP_M + (JUMP_MPS * Math.min(gapMs, 1000)) / 1000) samples.length = 0;
  }

  function push(snapshot: PlayerTransformSnapshot): void {
    let samples = samplesByPlayer.get(snapshot.playerId);
    if (samples === undefined) {
      samples = [];
      samplesByPlayer.set(snapshot.playerId, samples);
    }
    if (isRestful) settle(samples, snapshot);

    // Scan from the back: in the common case the new sample is the newest and this
    // exits on the first comparison.
    let index = samples.length;
    while (index > 0) {
      const previous = samples[index - 1];
      if (previous === undefined || previous.serverTimeMs < snapshot.serverTimeMs) break;
      if (previous.serverTimeMs === snapshot.serverTimeMs) {
        // A duplicate or a resend. The later arrival wins; keeping both would make the
        // bracket span zero milliseconds.
        samples[index - 1] = snapshot;
        return;
      }
      index -= 1;
    }
    samples.splice(index, 0, snapshot);

    const newest = samples[samples.length - 1];
    if (newest !== undefined) {
      const cutoff = newest.serverTimeMs - NET_SAMPLE_RETENTION_MS;
      let stale = 0;
      while (stale < samples.length) {
        const candidate = samples[stale];
        if (candidate === undefined || candidate.serverTimeMs >= cutoff) break;
        stale += 1;
      }
      if (stale > 0) samples.splice(0, stale);
    }
    if (samples.length > MAX_SAMPLES_PER_PLAYER) {
      samples.splice(0, samples.length - MAX_SAMPLES_PER_PLAYER);
    }
  }

  function sample(playerId: PlayerId, nowMs: number): InterpolatedTransform | null {
    const samples = samplesByPlayer.get(playerId);
    if (samples === undefined) return null;
    const oldest = samples[0];
    const newest = samples[samples.length - 1];
    if (oldest === undefined || newest === undefined) return null;

    const renderTimeMs = nowMs - NET_INTERPOLATION_DELAY_MS;

    // Before anything was recorded — the player joined moments ago. Hold their first
    // known pose rather than inventing one behind it.
    if (renderTimeMs <= oldest.serverTimeMs) {
      return { position: oldest.position, rotation: oldest.rotation, fade: 1 };
    }

    if (renderTimeMs >= newest.serverTimeMs) {
      const aheadMs = renderTimeMs - newest.serverTimeMs;
      if (isRestful && isResting(newest)) {
        return { position: newest.position, rotation: newest.rotation, fade: 1 };
      }
      // Dead reckoning stops at the extrapolation window even though `fade` has already
      // reached 0 there, so a caller that ignores `fade` still gets a bounded position
      // instead of an avatar in the Pacific.
      const seconds = Math.min(aheadMs, NET_MAX_EXTRAPOLATION_MS) / 1000;
      return {
        position: {
          x: newest.position.x + newest.velocity.x * seconds,
          y: newest.position.y + newest.velocity.y * seconds,
          z: newest.position.z + newest.velocity.z * seconds,
        },
        // The wire carries no angular velocity, so there is nothing honest to
        // extrapolate a rotation from. Hold the last one.
        rotation: newest.rotation,
        fade: isRestful
          ? Math.min(1, Math.max(0, 1 - (aheadMs - LOST_AFTER_MS) / LOST_FADE_MS))
          : Math.max(0, 1 - aheadMs / NET_MAX_EXTRAPOLATION_MS),
      };
    }

    // Strictly between the ends of a sorted array, so a bracketing pair exists.
    for (let index = samples.length - 1; index > 0; index -= 1) {
      const after = samples[index];
      const before = samples[index - 1];
      if (after === undefined || before === undefined) continue;
      if (before.serverTimeMs > renderTimeMs) continue;
      const spanMs = after.serverTimeMs - before.serverTimeMs;
      const t = spanMs > 0 ? (renderTimeMs - before.serverTimeMs) / spanMs : 0;
      return {
        position: lerpPosition(before.position, after.position, t),
        rotation: slerpQuaternion(before.rotation, after.rotation, t),
        fade: 1,
      };
    }

    // Unreachable given the two guards above; returning the newest pose is the
    // harmless answer if the invariant is ever broken.
    return { position: newest.position, rotation: newest.rotation, fade: 1 };
  }

  function forget(playerId: PlayerId): void {
    samplesByPlayer.delete(playerId);
  }

  return { push, sample, forget };
}

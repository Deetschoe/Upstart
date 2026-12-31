/**
 * When a friend's position is worth a message.
 *
 * In the Mission everybody is sent fifteen times a second, whatever they do. A room of friends
 * runs on somebody's free allowance, where every message that arrives is counted, and most of
 * an evening together is spent standing about. So: nobody there, nothing sent; standing still,
 * one last message that says so and then silence; far from everybody, a third as often; in
 * somebody else's car, once a second.
 *
 * The other half is `restful` in `interpolation.ts`, which knows that silence after "I am
 * standing" is somebody standing and not somebody lost.
 */

import { NET_SNAPSHOT_RATE_HZ } from '@upstart/shared';

import type { LocalPlayerSnapshot } from './client.js';

const EVERY_MS = 1000 / NET_SNAPSHOT_RATE_HZ;
/** Nobody can tell from here. The map still has to move. */
const FAR_M = 220;
const EVERY_FAR_MS = EVERY_MS * 3;
/** Whoever is along for the ride is drawn in the car, wherever its driver says it is. */
const EVERY_ALONG_MS = 1000;
/** Less than this is breathing, or the last of a spring. */
const STILL_M = 0.012;
const STILL_MPS = 0.05;
/** The cosine of half of about a degree and a half. */
const STILL_TURN = 0.99992;

export interface QuietSender {
  /** Whether to send it, and what: `null` for silence. */
  next(snapshot: LocalPlayerSnapshot, nowMs: number): LocalPlayerSnapshot | null;
  /** Somebody has come who knows nothing yet. */
  greet(): void;
}

export interface QuietSenderOptions {
  /** How many others there are. */
  readonly company: () => number;
  /** How far the nearest of them is, `null` when nobody knows. */
  readonly nearestM: () => number | null;
}

export function createQuietSender({ company, nearestM }: QuietSenderOptions): QuietSender {
  let last: LocalPlayerSnapshot | null = null;
  let isResting = false;
  let dueAtMs = -Infinity;

  return {
    greet(): void {
      last = null;
      dueAtMs = -Infinity;
    },

    next(snapshot, nowMs): LocalPlayerSnapshot | null {
      if (company() === 0) {
        last = null;
        return null;
      }
      // The step out of a car, or to its wheel, does not wait for a passenger's turn to speak.
      if (nowMs < dueAtMs && snapshot.state === last?.state) return null;
      const { position: at, velocity } = snapshot;
      const isStill =
        last !== null &&
        Math.hypot(at.x - last.position.x, at.y - last.position.y, at.z - last.position.z) <
          STILL_M &&
        Math.hypot(velocity.x, velocity.y, velocity.z) < STILL_MPS &&
        turnBetween(snapshot, last) > STILL_TURN &&
        snapshot.state === last.state &&
        (snapshot.airborne ?? false) === (last.airborne ?? false) &&
        (snapshot.drunk ?? false) === (last.drunk ?? false);
      if (isStill && isResting) return null;

      const isAlong = snapshot.state === 'passenger';
      const everyMs = isAlong
        ? EVERY_ALONG_MS
        : (nearestM() ?? 0) > FAR_M
          ? EVERY_FAR_MS
          : EVERY_MS;
      // From when it was due and not from now, or a caller at 60 Hz would drift down to 12.
      const wasDueMs = Math.min(dueAtMs, nowMs);
      dueAtMs = wasDueMs + everyMs > nowMs ? wasDueMs + everyMs : nowMs + everyMs;
      isResting = isStill;
      // Exactly nothing, because that is what the other side takes for standing.
      const sent = copy(snapshot, isStill);
      last = sent;
      return sent;
    },
  };
}

function turnBetween(a: LocalPlayerSnapshot, b: LocalPlayerSnapshot): number {
  const [p, q] = [a.rotation, b.rotation];
  return Math.abs(p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w);
}

/** The caller writes over its snapshot every frame, so what is kept has to be ours. */
function copy(snapshot: LocalPlayerSnapshot, isStill: boolean): LocalPlayerSnapshot {
  return {
    ...snapshot,
    position: { ...snapshot.position },
    rotation: { ...snapshot.rotation },
    velocity: isStill ? { x: 0, y: 0, z: 0 } : { ...snapshot.velocity },
  };
}

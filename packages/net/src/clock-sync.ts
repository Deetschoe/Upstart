/**
 * The relay-clock offset, measured from round trips instead of assumed from one ack.
 *
 * The join's `ack` gives one biased sample: the relay stamped its clock before the ack
 * travelled, so the seeded offset is short by the one-way latency, and it never corrects
 * drift over a long session. This estimator refines it from `ping`/`pong` round trips:
 *
 * - **The minimum-RTT sample wins.** Offset error from a round trip is bounded by the
 *   trip's asymmetry, and the least-delayed trip is the least asymmetric one available.
 *   A sliding window of {@link CLOCK_SYNC_WINDOW} keeps the choice fresh across route
 *   changes without letting one lucky ancient sample pin the estimate forever.
 * - **The applied offset slews, never steps.** A step moves every remote avatar in the
 *   same frame; ≤ {@link CLOCK_SYNC_SLEW_MS_PER_S} ms of correction per second is
 *   invisible inside an interpolation window that is already 100 ms wide.
 *
 * Time is a parameter throughout — nothing here reads a clock — which is what makes the
 * whole file testable from a hand-built pong sequence.
 */

/** How often the client sends a clock `ping`. ~20 B/s per client; the part's ledger entry. */
export const CLOCK_SYNC_PING_INTERVAL_MS = 5000;

/** Round-trip samples kept; the estimate is the minimum-RTT sample among them. */
export const CLOCK_SYNC_WINDOW = 12;

/** Fastest the applied offset may move toward the estimate, in milliseconds per second. */
export const CLOCK_SYNC_SLEW_MS_PER_S = 2;

/** One completed `ping`/`pong` round trip, all times in milliseconds. */
export interface ClockSyncSample {
  /** Local clock when the ping left. */
  readonly sentAtMs: number;
  /** Relay clock stamped into the pong. */
  readonly serverTimeMs: number;
  /** Local clock when the pong arrived. Must be ≥ `sentAtMs`. */
  readonly receivedAtMs: number;
}

export interface ClockSync {
  /** Set the applied offset outright — for the ack, before any avatar exists to move. */
  seed(offsetMs: number): void;
  /** Feed one completed round trip in. */
  addSample(sample: ClockSyncSample): void;
  /**
   * The offset to add to the local clock to get the relay's, slewed toward the current
   * estimate at ≤ {@link CLOCK_SYNC_SLEW_MS_PER_S}. `nowMs` must be the same monotonic
   * clock the samples were stamped with, and must not run backwards.
   */
  offsetMsAt(nowMs: number): number;
  /** Round-trip time of the newest sample, or `null` before the first pong. */
  readonly rttMs: number | null;
}

interface WindowEntry {
  readonly rttMs: number;
  readonly offsetMs: number;
}

export function createClockSync(): ClockSync {
  const window: WindowEntry[] = [];
  let appliedMs: number | null = null;
  let lastNowMs: number | null = null;
  let latestRttMs: number | null = null;

  function targetMs(): number | null {
    let best: WindowEntry | null = null;
    for (const entry of window) {
      if (best === null || entry.rttMs < best.rttMs) best = entry;
    }
    return best === null ? null : best.offsetMs;
  }

  return {
    seed(offsetMs: number): void {
      appliedMs = offsetMs;
    },

    addSample(sample: ClockSyncSample): void {
      const rttMs = sample.receivedAtMs - sample.sentAtMs;
      // A negative RTT is a clock that ran backwards mid-flight; nothing honest can be
      // computed from it, and one dropped sample costs a 5-second wait for the next.
      if (rttMs < 0) return;
      // Offset such that `local + offset = relay`, assuming the trip was symmetric. The
      // error is bounded by the asymmetry, which is why the minimum-RTT sample wins.
      const offsetMs = sample.serverTimeMs + rttMs / 2 - sample.receivedAtMs;
      window.push({ rttMs, offsetMs });
      if (window.length > CLOCK_SYNC_WINDOW) window.shift();
      latestRttMs = rttMs;
    },

    offsetMsAt(nowMs: number): number {
      const target = targetMs();
      if (appliedMs === null) {
        // Nothing applied yet: before the first pong the seed is the only estimate, and
        // before the seed the first sample may step freely — no avatar has been drawn
        // against any other answer.
        appliedMs = target ?? 0;
        lastNowMs = nowMs;
        return appliedMs;
      }
      if (target !== null && lastNowMs !== null) {
        const budgetMs = (Math.max(0, nowMs - lastNowMs) / 1000) * CLOCK_SYNC_SLEW_MS_PER_S;
        const errorMs = target - appliedMs;
        appliedMs += Math.abs(errorMs) <= budgetMs ? errorMs : Math.sign(errorMs) * budgetMs;
      }
      lastNowMs = nowMs;
      return appliedMs;
    },

    get rttMs(): number | null {
      return latestRttMs;
    },
  };
}

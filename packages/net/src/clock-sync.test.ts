/**
 * The estimator against hand-built pong sequences with asymmetric fake latencies.
 *
 * The scheme: the relay's clock reads `local + TRUE_OFFSET_MS`. A round trip with
 * outbound latency `a` and return latency `b` produces
 * `serverTimeMs = sentAtMs + a + TRUE_OFFSET_MS` and `receivedAtMs = sentAtMs + a + b`,
 * so the symmetric-trip estimate is off by `(a − b) / 2` — which is exactly why the
 * minimum-RTT sample has to win.
 */

import { describe, expect, it } from 'vitest';

import { CLOCK_SYNC_SLEW_MS_PER_S, CLOCK_SYNC_WINDOW, createClockSync } from './clock-sync.js';
import type { ClockSync, ClockSyncSample } from './clock-sync.js';

const TRUE_OFFSET_MS = 1_000_000;

function roundTrip(sentAtMs: number, outMs: number, backMs: number): ClockSyncSample {
  return {
    sentAtMs,
    serverTimeMs: sentAtMs + outMs + TRUE_OFFSET_MS,
    receivedAtMs: sentAtMs + outMs + backMs,
  };
}

/** Advance the applied offset one second at a time, returning every intermediate value. */
function slewOver(sync: ClockSync, fromMs: number, seconds: number): number[] {
  const values: number[] = [];
  for (let step = 1; step <= seconds; step += 1) {
    values.push(sync.offsetMsAt(fromMs + step * 1000));
  }
  return values;
}

it('lets the minimum-RTT sample win over fatter asymmetric ones', () => {
  const sync = createClockSync();
  sync.seed(TRUE_OFFSET_MS);
  sync.offsetMsAt(0);

  // Badly asymmetric trips first — each would estimate TRUE_OFFSET_MS + 45 on its own.
  sync.addSample(roundTrip(1000, 100, 10));
  sync.addSample(roundTrip(2000, 95, 15));
  // One clean symmetric trip with the smallest RTT. Its estimate is exact.
  sync.addSample(roundTrip(3000, 5, 5));
  sync.addSample(roundTrip(4000, 90, 20));

  // Plenty of slew budget; the point under test is *which* sample the target comes from.
  const settled = slewOver(sync, 4000, 60).at(-1) ?? Number.NaN;
  expect(Math.abs(settled - TRUE_OFFSET_MS)).toBeLessThanOrEqual(1);
});

it('converges within 1 ms of the true offset from a seed biased by one-way latency', () => {
  const sync = createClockSync();
  // The ack's seed is short by the one-way latency — 40 ms here.
  sync.seed(TRUE_OFFSET_MS - 40);
  sync.offsetMsAt(0);

  for (let index = 0; index < CLOCK_SYNC_WINDOW; index += 1) {
    const jitterMs = (index * 7) % 20;
    sync.addSample(roundTrip(index * 5000, 5 + jitterMs, 5 + jitterMs));
  }
  expect(sync.rttMs).not.toBeNull();

  // 40 ms of error at 2 ms/s needs 20 s; give it 30 and require sub-millisecond truth.
  const settled = slewOver(sync, CLOCK_SYNC_WINDOW * 5000, 30).at(-1) ?? Number.NaN;
  expect(Math.abs(settled - TRUE_OFFSET_MS)).toBeLessThanOrEqual(1);
});

it('applies a 30 ms server-time step by slewing over at least 15 s, never in one jump', () => {
  const sync = createClockSync();
  sync.seed(TRUE_OFFSET_MS);
  sync.offsetMsAt(0);
  sync.addSample(roundTrip(1000, 5, 5));
  expect(sync.offsetMsAt(2000)).toBeCloseTo(TRUE_OFFSET_MS, 5);
  // Sync the slew clock to the moment of the step, so every tick below is exactly 1 s of
  // budget — a stale `lastNowMs` would hand the first tick several seconds of correction.
  expect(sync.offsetMsAt(10_000)).toBeCloseTo(TRUE_OFFSET_MS, 5);

  // The server clock steps 30 ms: every subsequent trip carries the new offset.
  const stepped = {
    sentAtMs: 10_000,
    serverTimeMs: 10_000 + 5 + TRUE_OFFSET_MS + 30,
    receivedAtMs: 10_000 + 10,
  };
  // Smaller RTT than the pre-step sample, so the new offset is the target immediately.
  sync.addSample({ ...stepped, receivedAtMs: 10_000 + 8, serverTimeMs: stepped.serverTimeMs - 1 });
  sync.addSample(stepped);

  const trail = slewOver(sync, 10_000, 20);
  // Never a step: each one-second tick moves the applied offset by at most the slew rate.
  let previous = TRUE_OFFSET_MS;
  for (const value of trail) {
    expect(Math.abs(value - previous)).toBeLessThanOrEqual(CLOCK_SYNC_SLEW_MS_PER_S + 1e-9);
    previous = value;
  }
  // 30 ms at 2 ms/s: not fully applied before 15 s...
  const at14s = trail[13] ?? Number.NaN;
  expect(Math.abs(at14s - TRUE_OFFSET_MS)).toBeLessThan(30);
  // ...and fully applied by 20 s.
  const at20s = trail[19] ?? Number.NaN;
  expect(at20s).toBeGreaterThanOrEqual(TRUE_OFFSET_MS + 29);
});

describe('window bounds', () => {
  it('keeps at most the window of samples and reports the newest RTT', () => {
    const sync = createClockSync();
    for (let index = 0; index < CLOCK_SYNC_WINDOW + 5; index += 1) {
      sync.addSample(roundTrip(index * 1000, 10, 10 + index));
    }
    expect(sync.rttMs).toBe(20 + CLOCK_SYNC_WINDOW + 4);
  });

  it('drops a sample whose clock ran backwards', () => {
    const sync = createClockSync();
    sync.addSample({ sentAtMs: 1000, serverTimeMs: 5, receivedAtMs: 900 });
    expect(sync.rttMs).toBeNull();
  });
});

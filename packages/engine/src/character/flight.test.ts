import { describe, expect, it } from 'vitest';

import { DOUBLE_TAP_S, createFlight, type Flight, type FlightStep } from './flight.js';

const STEP_S = 1 / 60;

interface Trace {
  readonly entered: number[];
  readonly exited: number[];
  flying: boolean;
}

/**
 * Drives the machine at 60 Hz, deriving the press edge exactly as the keyboard does.
 *
 * `down` is a predicate over time rather than a list of edges on purpose: a tap has a
 * duration, and the bugs worth catching here are the ones where a tap's *length* changes
 * the outcome.
 */
function run(
  flight: Flight,
  seconds: number,
  down: (elapsedS: number) => boolean,
  mayFly = true,
): Trace {
  const trace: Trace = { entered: [], exited: [], flying: false };
  let wasDown = false;
  for (let elapsedS = 0; elapsedS < seconds; elapsedS += STEP_S) {
    const held = down(elapsedS);
    const step: FlightStep = flight.step(elapsedS, held && !wasDown, mayFly);
    wasDown = held;
    if (step.entered) trace.entered.push(Number(elapsedS.toFixed(3)));
    if (step.exited) trace.exited.push(Number(elapsedS.toFixed(3)));
    trace.flying = step.flying;
  }
  return trace;
}

/** A key down for 60 ms at each of the given times. */
function taps(...atS: number[]): (elapsedS: number) => boolean {
  return (elapsedS) => atS.some((t) => elapsedS >= t && elapsedS < t + 0.06);
}

describe('flight', () => {
  it('ignores a single tap', () => {
    // The ordinary jump. If this ever takes off, every hop in creative becomes a flight.
    const trace = run(createFlight(), 1, taps(0.1));

    expect(trace.entered).toEqual([]);
    expect(trace.flying).toBe(false);
  });

  it('takes off on a second tap inside the window', () => {
    const trace = run(createFlight(), 1, taps(0.1, 0.25));

    expect(trace.entered).toHaveLength(1);
    expect(trace.flying).toBe(true);
  });

  it('refuses a second tap that arrives too late', () => {
    // Comfortably outside 300 ms. Two deliberate jumps are two jumps.
    const trace = run(createFlight(), 2, taps(0.1, 0.6));

    expect(trace.entered).toEqual([]);
    expect(trace.flying).toBe(false);
  });

  it('lands on a second double-tap', () => {
    const trace = run(createFlight(), 2, taps(0.1, 0.25, 1.0, 1.15));

    expect(trace.entered).toHaveLength(1);
    expect(trace.exited).toHaveLength(1);
    expect(trace.flying).toBe(false);
  });

  it('does not toggle twice on three taps in one window', () => {
    // The gesture is spent when it completes. Overlapping pairs would read tap 2+3 as a
    // second gesture and land the player on the same mash that launched them.
    const trace = run(createFlight(), 1, taps(0.1, 0.2, 0.3));

    expect(trace.entered).toHaveLength(1);
    expect(trace.exited).toEqual([]);
    expect(trace.flying).toBe(true);
  });

  it('stays up while the key is merely held', () => {
    // Holding Space is ascent, which the controller reads from `jumpHeld`. Only edges
    // reach this machine, so a long hold must not register as a stream of taps.
    const flight = createFlight();
    run(flight, 0.5, taps(0.1, 0.25));
    const trace = run(flight, 2, (elapsedS) => elapsedS > 0.1);

    expect(trace.exited).toEqual([]);
    expect(trace.flying).toBe(true);
  });

  it('will not take off without permission', () => {
    const trace = run(createFlight(), 1, taps(0.1, 0.25), false);

    expect(trace.entered).toEqual([]);
    expect(trace.flying).toBe(false);
  });

  it('lands the moment permission is withdrawn', () => {
    // `/gamemode survival` mid-flight. Reported as an exit so the caller releases the clip.
    const flight = createFlight();
    run(flight, 0.5, taps(0.1, 0.25));
    expect(flight.flying).toBe(true);

    const step = flight.step(1, false, false);

    expect(step).toEqual({ flying: false, entered: false, exited: true });
    expect(flight.flying).toBe(false);
  });

  it('reports the landing only once', () => {
    const flight = createFlight();
    run(flight, 0.5, taps(0.1, 0.25));
    flight.step(1, false, false);

    expect(flight.step(1.1, false, false)).toEqual({
      flying: false,
      entered: false,
      exited: false,
    });
  });

  it('drops the half-finished gesture when permission returns', () => {
    // One tap, then survival, then creative again. The stale tap must not pair with the
    // next one and launch a player who only pressed jump once.
    const flight = createFlight();
    flight.step(0, true, true);
    flight.step(0.05, false, false);
    const step = flight.step(0.1, true, true);

    expect(step.entered).toBe(false);
    expect(flight.flying).toBe(false);
  });

  it('forgets everything on cancel', () => {
    // Boarding a car is the caller. A character seated in flight would keep the pose.
    const flight = createFlight();
    run(flight, 0.5, taps(0.1, 0.25));
    flight.cancel();

    expect(flight.flying).toBe(false);
    expect(flight.step(1, true, true).entered).toBe(false);
  });

  it('cannot pair a first-frame tap with the initial timestamp', () => {
    const flight = createFlight();

    expect(flight.step(0, true, true).entered).toBe(false);
  });

  // `/sf` puts the character 250 m over a city with nothing under them to jump off, so
  // flight has to be grantable without a gesture. These are the ways that can go wrong.
  describe('start', () => {
    it('is airborne immediately, and announces it on the next step', () => {
      const flight = createFlight();
      flight.start();

      expect(flight.flying).toBe(true);
      const step = flight.step(1, false, true);
      expect(step.flying).toBe(true);
      expect(step.entered).toBe(true);
    });

    it('announces once, not on every frame it is left in the air', () => {
      const flight = createFlight();
      flight.start();
      flight.step(1, false, true);

      expect(flight.step(1.02, false, true).entered).toBe(false);
    });

    it('does not re-announce a flight it is already in', () => {
      // Two `/sf` in a row, or a mode change that re-grants: the clip is already playing and
      // restarting it from frame zero is a visible hitch for no reason.
      const flight = createFlight();
      flight.start();
      flight.step(1, false, true);
      flight.start();

      expect(flight.step(1.02, false, true).entered).toBe(false);
    });

    it('lands on a double-tap like any other flight', () => {
      const flight = createFlight();
      flight.start();
      flight.step(1, false, true);
      flight.step(1.02, true, true);

      expect(flight.step(1.04, true, true).exited).toBe(true);
      expect(flight.flying).toBe(false);
    });

    it('is revoked the moment the mode stops permitting it', () => {
      // Leaving `/sf` in survival. The character must come down rather than hover over the
      // Mission, and it must report the exit so the clip is released.
      const flight = createFlight();
      flight.start();

      const step = flight.step(1, false, false);
      expect(step.flying).toBe(false);
      expect(step.exited).toBe(true);
    });

    it('drops a pending announcement when cancelled before it is read', () => {
      // Boarding a car on the frame flight was granted. Without this the seated character
      // would be told it had just taken off.
      const flight = createFlight();
      flight.start();
      flight.cancel();

      expect(flight.step(1, false, true).entered).toBe(false);
      expect(flight.flying).toBe(false);
    });
  });

  it('pairs either side of the threshold, not exactly on it', () => {
    // The exact boundary is deliberately not asserted. `1 + 0.3 - 1` is 0.30000000000000004
    // in binary floating point, so "exactly 300 ms" is not a state this machine can be put
    // into, and a test pinning it would be testing IEEE 754 rather than the gesture. What
    // matters is that a frame either side falls the right way — and one frame is 16.7 ms,
    // which is four orders of magnitude above the error.
    const inside = createFlight();
    inside.step(1, true, true);
    expect(inside.step(1 + DOUBLE_TAP_S - STEP_S, true, true).entered).toBe(true);

    const outside = createFlight();
    outside.step(1, true, true);
    expect(outside.step(1 + DOUBLE_TAP_S + STEP_S, true, true).entered).toBe(false);
  });
});

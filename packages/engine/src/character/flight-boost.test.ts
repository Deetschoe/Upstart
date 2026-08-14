import { describe, expect, it } from 'vitest';

import { createFlightBoost } from './flight-boost.js';
import { DOUBLE_TAP_S } from './flight.js';

/** A tap: the press edge and the hold arrive on the same frame. */
function tap(boost: ReturnType<typeof createFlightBoost>, atS: number, flying = true): boolean {
  return boost.step(atS, true, true, flying);
}

describe('createFlightBoost', () => {
  it('starts disengaged', () => {
    expect(createFlightBoost().engaged).toBe(false);
  });

  it('engages on two taps inside the window', () => {
    const boost = createFlightBoost();

    expect(tap(boost, 0)).toBe(false);
    expect(tap(boost, DOUBLE_TAP_S)).toBe(true);
    expect(boost.engaged).toBe(true);
  });

  it('ignores two taps too far apart', () => {
    const boost = createFlightBoost();

    tap(boost, 0);

    expect(tap(boost, DOUBLE_TAP_S + 0.01)).toBe(false);
  });

  it('holds while W is held and drops the moment it is released', () => {
    const boost = createFlightBoost();
    tap(boost, 0);
    tap(boost, 0.1);

    expect(boost.step(0.5, false, true, true)).toBe(true);
    expect(boost.step(0.6, false, false, true)).toBe(false);
    expect(boost.engaged).toBe(false);
  });

  it('needs a fresh pair after a release', () => {
    // The pairing must not survive the journey it was engaged for. Without spending the tap,
    // one press after a stop would re-engage from a tap made minutes ago.
    const boost = createFlightBoost();
    tap(boost, 0);
    tap(boost, 0.1);
    boost.step(0.2, false, false, true);

    expect(tap(boost, 0.25)).toBe(false);
    expect(tap(boost, 0.3)).toBe(true);
  });

  it('does not read three taps as two overlapping pairs', () => {
    const boost = createFlightBoost();

    tap(boost, 0);
    expect(tap(boost, 0.1)).toBe(true);
    // Still engaged, and the third tap is not the start of anything: a mash must not toggle.
    expect(tap(boost, 0.2)).toBe(true);
  });

  it('drops on landing, so a takeoff never begins boosted', () => {
    const boost = createFlightBoost();
    tap(boost, 0);
    tap(boost, 0.1);

    expect(boost.step(0.2, false, true, false)).toBe(false);
    // And the taps that engaged it are forgotten with it.
    expect(tap(boost, 0.25)).toBe(false);
  });

  it('cannot be engaged on the ground', () => {
    const boost = createFlightBoost();

    expect(tap(boost, 0, false)).toBe(false);
    expect(tap(boost, 0.1, false)).toBe(false);
  });

  it('forgets a half-finished gesture when cancelled', () => {
    const boost = createFlightBoost();
    tap(boost, 0);
    boost.cancel();

    expect(tap(boost, 0.1)).toBe(false);
  });
});

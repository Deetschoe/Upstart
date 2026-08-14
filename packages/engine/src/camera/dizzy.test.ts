import { describe, expect, it } from 'vitest';

import {
  DIZZY_MAX_FOV_DEG,
  DIZZY_MAX_PITCH_RAD,
  DIZZY_MAX_ROLL_RAD,
  DIZZY_MAX_YAW_RAD,
  NO_SWAY,
  dizzySway,
} from './dizzy.js';

/** Samples ten minutes of sway, which is longer than the decay rate allows anyone to stay drunk. */
function sweep(
  drunkenness: number,
  seconds = 600,
  stepS = 1 / 30,
): readonly ReturnType<typeof dizzySway>[] {
  const out = [];
  for (let t = 0; t < seconds; t += stepS) {
    out.push(dizzySway(t, drunkenness));
  }
  return out;
}

describe('dizzySway', () => {
  it('is exactly nothing when sober', () => {
    expect(dizzySway(12.3, 0)).toEqual(NO_SWAY);
  });

  it('never exceeds its own stated peaks, over any length of bender', () => {
    for (const sway of sweep(1)) {
      expect(Math.abs(sway.rollRad)).toBeLessThanOrEqual(DIZZY_MAX_ROLL_RAD + 1e-9);
      expect(Math.abs(sway.yawRad)).toBeLessThanOrEqual(DIZZY_MAX_YAW_RAD + 1e-9);
      expect(Math.abs(sway.pitchRad)).toBeLessThanOrEqual(DIZZY_MAX_PITCH_RAD + 1e-9);
      expect(Math.abs(sway.fovDeg)).toBeLessThanOrEqual(DIZZY_MAX_FOV_DEG + 1e-9);
    }
  });

  it('actually reaches most of its range rather than sitting near zero', () => {
    // A sum of sines with badly chosen phases can spend its life cancelling itself out. Half
    // the stated peak is the floor for "the number in the constant means something".
    const peak = sweep(1).reduce((most, sway) => Math.max(most, Math.abs(sway.rollRad)), 0);
    expect(peak).toBeGreaterThan(DIZZY_MAX_ROLL_RAD * 0.5);
  });

  it('grows with drunkenness, and slower than linearly at the bottom', () => {
    // One drink is 0.34. The first one is a hint, not a handicap — a tenth of full, not a third.
    const oneDrink = Math.abs(dizzySway(4, 0.34).rollRad);
    const full = Math.abs(dizzySway(4, 1).rollRad);
    expect(oneDrink).toBeGreaterThan(0);
    expect(oneDrink).toBeLessThan(full * 0.2);
    expect(Math.abs(dizzySway(4, 0.7).rollRad)).toBeGreaterThan(oneDrink);
  });

  it('clamps rather than trusting a caller who over-drinks', () => {
    expect(dizzySway(4, 3)).toEqual(dizzySway(4, 1));
    expect(dizzySway(4, -1)).toEqual(NO_SWAY);
  });

  it('leans hardest on roll, which is the cue that reads as drunk', () => {
    const peaks = sweep(1, 60).reduce(
      (most, sway) => ({
        roll: Math.max(most.roll, Math.abs(sway.rollRad)),
        yaw: Math.max(most.yaw, Math.abs(sway.yawRad)),
        pitch: Math.max(most.pitch, Math.abs(sway.pitchRad)),
      }),
      { roll: 0, yaw: 0, pitch: 0 },
    );
    expect(peaks.roll).toBeGreaterThan(peaks.yaw);
    expect(peaks.yaw).toBeGreaterThan(peaks.pitch);
  });

  it('moves smoothly enough that no single frame is a jerk', () => {
    // The whole reason it is sines rather than noise: at 30 fps the largest step in roll has
    // to stay well under a degree, or the camera reads as broken instead of as unsteady.
    let biggest = 0;
    let previous = dizzySway(0, 1).rollRad;
    for (let t = 1 / 30; t < 120; t += 1 / 30) {
      const now = dizzySway(t, 1).rollRad;
      biggest = Math.max(biggest, Math.abs(now - previous));
      previous = now;
    }
    expect(biggest).toBeLessThan(0.01);
  });

  it('does not repeat inside a minute, so the wobble never reads as a loop', () => {
    // Two samples a full period of the slowest term apart must not agree, or the terms share
    // a factor and the whole thing is one sine with extra steps.
    expect(dizzySway(10, 1).rollRad).not.toBeCloseTo(dizzySway(10 + 60, 1).rollRad, 3);
  });

  it('is a pure function of the clock, so two callers on one frame agree', () => {
    expect(dizzySway(7.25, 0.8)).toEqual(dizzySway(7.25, 0.8));
  });
});

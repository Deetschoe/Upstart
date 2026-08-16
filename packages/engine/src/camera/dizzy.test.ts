import { describe, expect, it } from 'vitest';

import {
  DIZZY_MAX_FOV_DEG,
  DIZZY_MAX_ROLL_RAD,
  DIZZY_SPRINT_FOV_GAIN,
  DIZZY_SPRINT_ROLL_GAIN,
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
      expect(Math.abs(sway.fovDeg)).toBeLessThanOrEqual(DIZZY_MAX_FOV_DEG + 1e-9);
    }
  });

  it('leaves a sober sprint perfectly level', () => {
    // Exertion amplifies drunkenness; it does not cause it. A player who has never had a drink
    // must be able to run across the whole city without the horizon moving once.
    expect(dizzySway(12.3, 0, 1)).toEqual(NO_SWAY);
  });

  it('makes running while drunk exactly as much worse as it says it does', () => {
    const walking = dizzySway(7.5, 1, 0);
    const running = dizzySway(7.5, 1, 1);

    expect(running.rollRad).toBeCloseTo(walking.rollRad * DIZZY_SPRINT_ROLL_GAIN, 9);
    expect(running.fovDeg).toBeCloseTo(walking.fovDeg * DIZZY_SPRINT_FOV_GAIN, 9);
  });

  it('scales smoothly between the two, so easing into a run eases into the sway', () => {
    // The runtime passes a damped value rather than a boolean precisely so this ramp is used.
    // If it were a step at any point inside the range, the horizon would snap mid-ease.
    // Magnitude, not the signed value: the sway is mid-swing at this instant and the sign it
    // happens to carry says nothing about how big it is.
    const at = (effort: number): number => Math.abs(dizzySway(7.5, 1, effort).rollRad);
    const half = at(0.5);

    expect(half).toBeGreaterThan(at(0));
    expect(half).toBeLessThan(at(1));
    expect(half).toBeCloseTo((at(0) + at(1)) / 2, 9);
  });

  it('clamps an exertion outside the range rather than trusting it', () => {
    expect(dizzySway(7.5, 1, 4).rollRad).toBeCloseTo(dizzySway(7.5, 1, 1).rollRad, 9);
    expect(dizzySway(7.5, 1, -2).rollRad).toBeCloseTo(dizzySway(7.5, 1, 0).rollRad, 9);
  });

  it('never moves where the camera is aiming', () => {
    // The bug this replaces: drifting the arm's yaw and pitch fought the mouse for the shot,
    // and read as a broken camera rather than as a drunk one. Roll and FOV are the whole API,
    // and this test is here so a future hand does not helpfully add the drift back.
    expect(Object.keys(dizzySway(4, 1)).sort()).toEqual(['fovDeg', 'rollRad']);
  });

  it('actually reaches most of its range rather than sitting near zero', () => {
    // A sum of sines with badly chosen phases can spend its life cancelling itself out. Half
    // the stated peak is the floor for "the number in the constant means something".
    const peak = sweep(1).reduce((most, sway) => Math.max(most, Math.abs(sway.rollRad)), 0);
    expect(peak).toBeGreaterThan(DIZZY_MAX_ROLL_RAD * 0.5);
  });

  it('gives a single drink most of the effect, and still grows past it', () => {
    // The drunk state does not exist below 0.30, so a linear ramp would hand its commonest
    // value — one drink, 0.34 — a third of the sway and spend the rest of the scale on levels
    // that never happen. Half is the floor for "you can see it from the first sip".
    const oneDrink = Math.abs(dizzySway(4, 0.34).rollRad);
    const full = Math.abs(dizzySway(4, 1).rollRad);
    expect(oneDrink).toBeGreaterThan(full * 0.5);
    expect(oneDrink).toBeLessThan(full);
    expect(Math.abs(dizzySway(4, 0.7).rollRad)).toBeGreaterThan(oneDrink);
  });

  it('is large enough at one drink to be visible on screen', () => {
    // The regression this exists for: the roll was cut to 4° at full while the ramp was still
    // linear, which put one drink at 1.4° — an effect the player has to be told is running.
    const peak = sweep(0.34, 60).reduce((most, sway) => Math.max(most, Math.abs(sway.rollRad)), 0);
    expect(peak).toBeGreaterThan(0.06); // ~3.4°
  });

  it('clamps rather than trusting a caller who over-drinks', () => {
    expect(dizzySway(4, 3)).toEqual(dizzySway(4, 1));
    expect(dizzySway(4, -1)).toEqual(NO_SWAY);
  });

  it('leans harder on roll than on the lens, which is the cue that reads as drunk', () => {
    const peaks = sweep(1, 60).reduce(
      (most, sway) => ({
        // Compared as fractions of their own peaks: radians and degrees are not one scale.
        roll: Math.max(most.roll, Math.abs(sway.rollRad) / DIZZY_MAX_ROLL_RAD),
        fov: Math.max(most.fov, Math.abs(sway.fovDeg) / DIZZY_MAX_FOV_DEG),
      }),
      { roll: 0, fov: 0 },
    );
    expect(peaks.roll).toBeGreaterThan(0.9);
    expect(peaks.fov).toBeGreaterThan(0.9);
    // Large enough to read, short of the ~9° where the horizon starts leaving the screen
    // edges often enough to be unpleasant across a three-minute bender.
    expect(DIZZY_MAX_ROLL_RAD).toBeGreaterThan(0.1);
    expect(DIZZY_MAX_ROLL_RAD).toBeLessThan(0.16);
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

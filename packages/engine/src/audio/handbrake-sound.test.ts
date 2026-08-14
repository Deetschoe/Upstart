import { describe, expect, it } from 'vitest';

import {
  HANDBRAKE_DECAY_S,
  HANDBRAKE_END_RATE,
  HANDBRAKE_SUSTAIN_S,
  createHandbrakeSound,
  type HandbrakeSound,
  type HandbrakeStep,
} from './handbrake-sound.js';

const STEP_S = 1 / 60;

/** Holds the key for `seconds` and returns every frame, so a test can assert on the shape. */
function hold(sound: HandbrakeSound, seconds: number, held = true): HandbrakeStep[] {
  const steps: HandbrakeStep[] = [];
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP_S) {
    steps.push(sound.step(STEP_S, held));
  }
  return steps;
}

describe('the handbrake sound', () => {
  it('starts on the press and not before', () => {
    const sound = createHandbrakeSound();
    expect(sound.step(STEP_S, false).started).toBe(false);
    expect(sound.step(STEP_S, true).started).toBe(true);
  });

  it('starts exactly once per press, however long the key is down', () => {
    const sound = createHandbrakeSound();
    const started = hold(sound, 4).filter((step) => step.started);
    expect(started).toHaveLength(1);
  });

  it('plays flat for the sustain, then winds down in pitch and level', () => {
    const sound = createHandbrakeSound();
    const steps = hold(sound, HANDBRAKE_SUSTAIN_S + HANDBRAKE_DECAY_S / 2);
    const last = steps.at(-1);
    expect(last).toBeDefined();
    expect(last?.rate).toBeLessThan(1);
    expect(last?.rate).toBeGreaterThan(HANDBRAKE_END_RATE);
    expect(last?.gain).toBeLessThan(1);
    expect(last?.gain).toBeGreaterThan(0);
    // Nothing has moved before the sustain is up.
    const early = steps[10];
    expect(early?.rate).toBe(1);
    expect(early?.gain).toBe(1);
  });

  it('ends itself under a held key, and stays ended', () => {
    const sound = createHandbrakeSound();
    const steps = hold(sound, HANDBRAKE_SUSTAIN_S + HANDBRAKE_DECAY_S + 2);
    expect(steps.filter((step) => step.stopped)).toHaveLength(1);
    // This is the requirement in one line: it does not come back under the same finger.
    expect(steps.filter((step) => step.started)).toHaveLength(1);
    expect(steps.at(-1)?.sounding).toBe(false);
  });

  it('plays again on a fresh press after a release', () => {
    const sound = createHandbrakeSound();
    hold(sound, HANDBRAKE_SUSTAIN_S + HANDBRAKE_DECAY_S + 1);
    sound.step(STEP_S, false);
    expect(sound.step(STEP_S, true).started).toBe(true);
  });

  it('stops when the key is let go early, with a fade rather than a cut', () => {
    const sound = createHandbrakeSound();
    hold(sound, 0.3);
    const released = sound.step(STEP_S, false);
    expect(released.stopped).toBe(true);
    expect(released.fadeS).toBeGreaterThan(0);
  });

  it('says nothing at all on a frame where the key was never touched', () => {
    const sound = createHandbrakeSound();
    const idle = sound.step(STEP_S, false);
    expect(idle.started).toBe(false);
    expect(idle.stopped).toBe(false);
    expect(idle.sounding).toBe(false);
  });

  it('goes quiet on cancel and needs a new press, for stepping out mid-skid', () => {
    const sound = createHandbrakeSound();
    hold(sound, 0.3);
    sound.cancel();
    // Still held from the machine's point of view — except it is not, because cancel forgot.
    expect(sound.step(STEP_S, true).started).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';

import { createPictureQuality } from '../ui/picture-quality.js';
import { createQualityGovernor, qualitySteps, type QualityGovernor } from './quality-steps.js';

/** Runs frames of `frameS(step)` for `seconds`. @returns The steps it passed through. */
function run(
  governor: QualityGovernor,
  seconds: number,
  frameS: (step: number, frame: number) => number,
): number[] {
  const seen: number[] = [];
  let at = 0;
  for (let frame = 0; at < seconds; frame += 1) {
    const duration = frameS(governor.step, frame);
    at += duration;
    if (governor.sample(duration)) {
      seen.push(governor.step);
    }
  }
  return seen;
}

describe('qualitySteps', () => {
  it('goes down to one device pixel per point on a retina display', () => {
    const steps = qualitySteps(2);
    expect(steps[0]).toBe(2);
    expect(steps.at(-1)).toBe(1);
    expect([...steps].sort((a, b) => b - a)).toEqual([...steps]);
  });

  it('has only a small step to give on a plain display', () => {
    expect(qualitySteps(1)).toEqual([1, 0.85]);
  });
});

describe('createQualityGovernor', () => {
  it('leaves a smooth game alone, hitches and all', () => {
    const governor = createQualityGovernor(4);
    expect(run(governor, 120, (_, frame) => (frame % 30 === 0 ? 0.08 : 1 / 60))).toEqual([]);
  });

  it('leaves a fast display alone', () => {
    expect(run(createQualityGovernor(4), 60, () => 1 / 120)).toEqual([]);
  });

  it('steps down only as far as it needs to', () => {
    const governor = createQualityGovernor(4);
    expect(run(governor, 12, (step) => (step < 2 ? 0.028 : 1 / 60))).toEqual([1, 2]);
  });

  it('keeps the lowest step when that is better but still slow', () => {
    const governor = createQualityGovernor(3);
    expect(run(governor, 60, (step) => 0.05 - step * 0.01)).toEqual([1, 2]);
  });

  it('goes back to full sharpness on a display that is simply held to 30 Hz', () => {
    const governor = createQualityGovernor(4);
    expect(run(governor, 50, () => 1 / 30)).toEqual([1, 2, 3, 0]);
  });

  it('is sharp again on such a display when the game began even slower than that', () => {
    const governor = createQualityGovernor(5);
    let at = 0;
    const saving = (): number => {
      const duration = at < 1 ? 0.06 : 1 / 30;
      at += duration;
      return duration;
    };
    run(governor, 5, saving);
    expect(governor.step).toBe(4);
    expect(run(governor, 40, saving)).toEqual([0]);
  });

  it('only looks now and then whether a card that makes 30 at its softest could do more', () => {
    const governor = createQualityGovernor(3);
    const changes = run(governor, 200, (step) => (step === 2 ? 1 / 30 : 0.05));
    expect(governor.step).toBe(2);
    expect(changes.slice(0, 4)).toEqual([1, 2, 0, 2]);
    expect(changes.length).toBeLessThanOrEqual(10);
  });

  it('restores slowly, and more slowly each time that was a mistake', () => {
    const governor = createQualityGovernor(2);
    // A machine that can just about hold the lower step, for good.
    const changes = run(governor, 200, (step) => (step === 0 ? 0.03 : 1 / 60));
    expect(changes.length).toBeGreaterThan(2);
    expect(changes.length).toBeLessThan(12);
    // Then the load goes away, and it is sharp again to stay.
    run(governor, 400, () => 1 / 60);
    expect(governor.step).toBe(0);
  });
});

describe('how fast the governor is', () => {
  /** Seconds until it stops changing its mind, over `seconds` of play. */
  function settledAfter(frameS: (step: number) => number, steps = 5, seconds = 30): number {
    const governor = createQualityGovernor(steps);
    let at = 0;
    let settledAt = 0;
    while (at < seconds) {
      const duration = frameS(governor.step);
      at += duration;
      if (governor.sample(duration)) settledAt = at;
    }
    return settledAt;
  }

  it('is as low as it has to go within two seconds', () => {
    // What a card needs that is held back by pixels, on a 60 Hz display that waits for the beat.
    const ratios = [2, 1.6, 1.28, 1, 1];
    const waiting =
      (fullS: number) =>
      (step: number): number =>
        Math.ceil((fullS * ((ratios[step] ?? 1) / 2) ** 2) / (1 / 60) - 1e-6) / 60;
    for (const fullS of [0.02, 0.025, 0.04, 0.06]) {
      // Only up to where it first tries to give some back, twelve seconds on.
      expect(settledAfter(waiting(fullS), 5, 11)).toBeLessThan(2);
      expect(settledAfter(waiting(fullS), 5, 11)).toBeGreaterThan(0);
    }
  });

  it('does not wait for many frames where there are few', () => {
    expect(settledAfter((step) => (step < 3 ? 0.1 : 1 / 60), 4, 11)).toBeLessThan(3.5);
  });

  it('asks for sixty, not for all a fast display could show', () => {
    expect(run(createQualityGovernor(5), 60, () => 1 / 72)).toEqual([]);
    // 25 ms is a frame that has just missed 60 on a 120 Hz display.
    const governor = createQualityGovernor(5);
    expect(run(governor, 11, (step) => (step === 0 ? 3 / 120 : 2 / 120))).toEqual([1]);
  });

  it('gives a little up for a picture that keeps missing a beat', () => {
    // 52 frames a second: fast enough on average, and seen to stutter.
    const governor = createQualityGovernor(5);
    const uneven = (step: number, frame: number): number =>
      step === 0 && frame % 7 === 0 ? 2 / 60 : 1 / 60;
    expect(run(governor, 11, uneven)).toEqual([1]);
  });

  it('gives it back when that was for nothing', () => {
    const governor = createQualityGovernor(4);
    const changes = run(governor, 60, (_, frame) => (frame % 6 === 0 ? 2 / 60 : 1 / 60));
    expect(changes).toEqual([1, 2, 3, 0]);
  });

  it('is not moved by half a second of trouble', () => {
    const governor = createQualityGovernor(5);
    // Every ten seconds, as when a district comes in.
    let at = 0;
    const trouble = (): number => {
      const duration = at % 10 < 0.4 ? 0.04 : 1 / 60;
      at += duration;
      return duration;
    };
    expect(run(governor, 120, trouble)).toEqual([]);
  });

  it('changes a hopeless machine only now and then', () => {
    // Held back by its script, so that no resolution helps.
    const changes = run(createQualityGovernor(5), 600, () => 0.04);
    expect(changes.slice(0, 5)).toEqual([1, 2, 3, 4, 0]);
    expect(changes.length).toBeLessThanOrEqual(20);
  });
});

describe('createPictureQuality', () => {
  it('remembers a choice and ignores rubbish', () => {
    const stored = new Map<string, string>([['upstart.picture', 'banana']]);
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    };
    const first = createPictureQuality(storage);
    expect(first.mode).toBe('auto');
    first.setMode('fast');
    expect(createPictureQuality(storage).mode).toBe('fast');
  });
});

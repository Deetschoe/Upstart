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

describe('createPictureQuality', () => {
  it('remembers a choice and ignores rubbish', () => {
    const stored = new Map<string, string>([['grandfun.picture', 'banana']]);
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

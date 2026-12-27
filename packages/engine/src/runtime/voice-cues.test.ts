import { describe, expect, it, vi } from 'vitest';

import { besideYaw, wordsFor } from './focus-control.js';
import { isHardLanding, isNearMiss, isRealCrash, watchIncome } from './voice-cues.js';

describe('voice cues', () => {
  it('a near miss is close and fast', () => {
    const car = { x: 1.5, z: 0, speedMps: 9 };
    expect(isNearMiss([car], 0, 0)).toBe(true);
    expect(
      isNearMiss(
        [
          { ...car, speedMps: 1 },
          { ...car, x: 4 },
        ],
        0,
        0,
      ),
    ).toBe(false);
  });

  it('neither a hop off a kerb nor a scrape is worth a remark', () => {
    expect([isHardLanding(5), isHardLanding(12)]).toEqual([false, true]);
    expect([isRealCrash(3.5), isRealCrash(12)]).toEqual([false, true]);
  });

  it('notices money coming in, not small change and not money going out', () => {
    const onIncome = vi.fn();
    const watch = watchIncome(100, onIncome);
    watch(94);
    watch(100);
    expect(onIncome).not.toHaveBeenCalled();
    watch(150);
    expect(onIncome).toHaveBeenCalledTimes(1);
  });
});

describe('wordsFor', () => {
  it('says hello once and something else after that', () => {
    expect(wordsFor('friendly', { greeted: false }, 0, 0)).toBe('hello');
    expect(wordsFor('friendly', { greeted: true }, 0, 0.1)).toBe('compliment');
    expect(wordsFor('friendly', { greeted: true }, 0, 0.9)).toBe('reply');
    expect(wordsFor('cheeky', { greeted: true }, 0, 0)).toBe('cheeky');
    expect(wordsFor('friendly', { greeted: false }, 6, 0)).toBe('passing');
    expect(wordsFor('cheeky', null, 0, 0)).toBe('passing');
  });
});

describe('besideYaw', () => {
  it('stays on the side the camera is on, and settles there', () => {
    expect(besideYaw(0.1, 0, 3)).toBeGreaterThan(0.3);
    expect(besideYaw(-0.1, 0, 3)).toBeLessThan(-0.3);
    const settled = besideYaw(0.1, 0, 3);
    expect(besideYaw(settled, 0, 3)).toBe(settled);
    // Across the seam, and nearly straight on from further away.
    expect(besideYaw(-3.1, 3.1, 9)).toBeCloseTo(3.1 + Math.asin(1 / 9));
  });
});

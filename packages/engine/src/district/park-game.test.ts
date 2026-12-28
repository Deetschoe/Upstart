import { describe, expect, it } from 'vitest';

import { gameAt, ROUND_S, type GameState } from './park-game.js';

const blank = (): GameState => ({ disc: 0, lift: 0, aside: 0, dog: 0, pace: 0 });

describe('the frisbee in the park', () => {
  it('goes there and back without a jump, and the dog after it', () => {
    let before = gameAt(0, blank());
    let [most, least] = [0, 1];
    for (let t = 0; t <= ROUND_S * 2; t += 1 / 60) {
      const now = gameAt(t, blank());
      // The disc is the fast one: 27 m of slope in less than two seconds.
      expect(Math.abs(now.disc - before.disc)).toBeLessThan(0.035);
      expect(Math.abs(now.dog - before.dog)).toBeLessThan(0.02);
      expect(Math.abs(now.pace - before.pace)).toBeLessThan(0.05);
      expect(now.lift).toBeGreaterThanOrEqual(0);
      most = Math.max(most, now.dog);
      least = Math.min(least, now.dog);
      before = now;
    }
    expect(most).toBeGreaterThan(0.98);
    expect(least).toBeLessThan(0.02);
  });

  it('is the same again after one round', () => {
    for (const t of [0.3, 2.1, 4.4, 6.9]) {
      const [a, b] = [gameAt(t, blank()), gameAt(t + ROUND_S, blank())];
      expect(a.disc).toBeCloseTo(b.disc, 6);
      expect(a.dog).toBeCloseTo(b.dog, 6);
    }
  });
});

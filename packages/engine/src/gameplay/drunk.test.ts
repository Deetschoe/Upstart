import { describe, expect, it } from 'vitest';

import { createDrunkenness, type Drunkenness } from './drunk.js';

const FRAME_S = 1 / 60;

function untilSober(drunk: Drunkenness): { seconds: number; cost: number } {
  let frames = 0;
  let cost = 0;
  while (drunk.level > 0 && frames < 60 * 600) {
    cost += drunk.update(FRAME_S);
    frames += 1;
  }
  return { seconds: frames * FRAME_S, cost };
}

describe('being drunk', () => {
  it.each([1, 2, 3, 6])('is over 20 to 30 seconds after the last of %i drinks', (drinks) => {
    for (const [roll, seconds] of [
      [0, 20],
      [0.5, 25],
      [1, 30],
    ] as const) {
      const drunk = createDrunkenness(() => roll);
      for (let index = 0; index < drinks; index += 1) drunk.drink();
      expect(untilSober(drunk).seconds).toBeCloseTo(seconds, 0);
    }
  });

  it('starts the clock again with another drink', () => {
    const drunk = createDrunkenness(() => 0.5);
    drunk.drink();
    drunk.update(20);
    drunk.drink();
    expect(untilSober(drunk).seconds).toBeCloseTo(25, 0);
  });

  it('is stronger with every drink, up to full', () => {
    const drunk = createDrunkenness(() => 0.5);
    drunk.drink();
    expect(drunk.level).toBeCloseTo(0.34);
    drunk.drink();
    drunk.drink();
    drunk.drink();
    expect(drunk.level).toBe(1);
  });

  it('is over in half the time after a coffee', () => {
    const drunk = createDrunkenness(() => 0.5);
    drunk.drink();
    drunk.coffee();
    expect(untilSober(drunk).seconds).toBeCloseTo(12.5, 0);
  });

  it('costs less than the drink healed, and never a whole life', () => {
    const one = createDrunkenness(() => 1);
    one.drink();
    expect(untilSober(one).cost).toBeLessThan(10);
    const full = createDrunkenness(() => 1);
    for (let index = 0; index < 3; index += 1) full.drink();
    expect(untilSober(full).cost).toBeLessThan(25);
  });

  it('is gone at once in a new life', () => {
    const drunk = createDrunkenness(() => 1);
    drunk.drink();
    drunk.sober();
    expect(drunk.level).toBe(0);
    expect(drunk.update(1)).toBe(0);
  });
});

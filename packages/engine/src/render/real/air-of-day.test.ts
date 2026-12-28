import { describe, expect, it } from 'vitest';

import { createAirOfDay, mistOf, setAirOfDay } from './air-of-day.js';

const RAD = Math.PI / 180;

describe('setAirOfDay', () => {
  it('goes from a strong sun to none, with no step on the way', () => {
    const air = createAirOfDay();
    let before = Infinity;
    for (let degrees = 60; degrees >= -30; degrees -= 0.25) {
      setAirOfDay(air, degrees * RAD, 4);
      const sum = air.sun.r + air.sun.g + air.sun.b;
      expect(sum).toBeLessThanOrEqual(before + 1e-6);
      if (before !== Infinity) expect(before - sum).toBeLessThan(0.7);
      before = sum;
    }
    expect(before).toBe(0);
    expect(air.night).toBe(1);
  });

  it('has the fog lie thicker in the morning than in the evening, and burn off by noon', () => {
    expect(mistOf(3, true)).toBeGreaterThan(2 * mistOf(3, false));
    expect(mistOf(50, true)).toBeLessThan(0.0005);
  });
});

import { describe, expect, it } from 'vitest';

import { DRY_S, jetHeightM, jetPressure, JET_S, puddleM, wetness } from './hydrant.js';

describe('a broken hydrant', () => {
  it('stands taller than a house door at once and for most of its time', () => {
    for (const ageS of [0.3, 3, 10, 18]) {
      expect(jetHeightM(jetPressure(ageS))).toBeGreaterThan(7);
      expect(jetHeightM(jetPressure(ageS))).toBeLessThan(13);
    }
  });

  it('sinks and is over after twenty to thirty seconds', () => {
    expect(JET_S).toBeGreaterThan(20);
    expect(JET_S).toBeLessThan(30);
    expect(jetHeightM(jetPressure(JET_S - 1))).toBeLessThan(3);
    expect(jetPressure(JET_S)).toBe(0);
    expect(jetPressure(-1)).toBe(0);
  });

  it('wets the street wider and wider, which dries only after it has stopped', () => {
    expect(puddleM(10)).toBeGreaterThan(puddleM(2));
    expect(puddleM(100)).toBeLessThan(5);
    expect(wetness(0)).toBe(0);
    expect(wetness(JET_S)).toBe(1);
    expect(wetness(JET_S + 10)).toBeGreaterThan(0);
    expect(wetness(DRY_S)).toBe(0);
  });
});

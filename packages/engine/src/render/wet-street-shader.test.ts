import { describe, expect, it } from 'vitest';

import { streetWetness, wetStreetGlsl } from './wet-street-shader.js';

const HOUR_MS = 3_600_000;
/** Nine in the evening in San Francisco. */
const EVENING = Date.UTC(2026, 2, 11, 4);

describe('wet streets', () => {
  it('are dry by day and at least damp by night', () => {
    expect(streetWetness(EVENING, 1)).toBe(0);
    for (let night = 0; night < 60; night += 1) {
      const wet = streetWetness(EVENING + night * 24 * HOUR_MS, 0);
      expect(wet).toBeGreaterThanOrEqual(0.55);
      expect(wet).toBeLessThanOrEqual(1);
    }
  });

  it('stay as they are until morning', () => {
    for (let hour = 1; hour < 9; hour += 1) {
      expect(streetWetness(EVENING + hour * HOUR_MS, 0)).toBe(streetWetness(EVENING, 0));
    }
  });

  it('have no loop in free roam, whose pixels are the most', () => {
    expect(wetStreetGlsl('spaced')).not.toMatch(/\b(?:for|while)\s*\(/);
    expect(wetStreetGlsl('standing')).toContain('cityLamps[i]');
  });
});

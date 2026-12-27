import { describe, expect, it } from 'vitest';

import { skylineLight } from './menu-backdrop.js';

describe('skylineLight', () => {
  // San Francisco is UTC-8 in December: sunrise about 07:20, sunset about 16:55.
  it.each([
    ['2026-12-24T09:00:00Z', 'night'],
    ['2026-12-24T15:25:00Z', 'dawn'],
    ['2026-12-24T20:30:00Z', 'day'],
    ['2026-12-25T00:50:00Z', 'dusk'],
    ['2026-12-25T04:00:00Z', 'night'],
  ])('%s is %s', (at, light) => {
    expect(skylineLight(Date.parse(at))).toBe(light);
  });
});

import { describe, expect, it } from 'vitest';

import { PLATFORMS } from './bay-plan.js';
import { NORTHBOUND, SOUTHBOUND } from './rails.js';
import { isOnTramway } from './tramway.js';

describe('the strip of street that belongs to the T', () => {
  it('has the tracks and the platforms in it', () => {
    for (const [x, z] of [...SOUTHBOUND, ...NORTHBOUND]) expect(isOnTramway(x, z)).toBe(true);
    for (const { from, to } of PLATFORMS)
      expect(isOnTramway((from[0] + to[0]) / 2, (from[1] + to[1]) / 2)).toBe(true);
  });

  it('leaves the pavements on either side alone', () => {
    const [x, z] = SOUTHBOUND[Math.floor(SOUTHBOUND.length / 2)]!;
    expect(isOnTramway(x - 12, z)).toBe(false);
    expect(isOnTramway(x + 22, z)).toBe(false);
    expect(isOnTramway(0, 0)).toBe(false);
  });
});

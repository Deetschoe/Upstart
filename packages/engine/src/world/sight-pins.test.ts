import { describe, expect, it } from 'vitest';

import { clearance, parkSolids } from '../district/park-plan.js';
import { inPark, toPlan } from '../district/plan.js';
import { SIGHT_PINS } from './sight-pins.js';

describe('Dolores Park on the map', () => {
  const pin = SIGHT_PINS.find(({ name }) => name === 'Dolores Park');

  it('is one of the parks, and is there once', () => {
    expect(pin?.kind).toBe('park');
    expect(SIGHT_PINS.filter(({ name }) => name === 'Dolores Park')).toHaveLength(1);
  });

  it('puts a visitor on a path of the park, clear of everything that stands in it', () => {
    const at = pin?.stand;
    if (at === undefined) throw new Error('nowhere to stand');
    const [u, v] = toPlan(at.x, at.z);
    expect(inPark(u, v)).toBe(true);
    expect(clearance(u, v)).toBeLessThan(0);
    for (const { minX, maxX, minZ, maxZ } of parkSolids(() => 0)) {
      const away = Math.hypot(
        Math.max(minX - at.x, 0, at.x - maxX),
        Math.max(minZ - at.z, 0, at.z - maxZ),
      );
      expect(away).toBeGreaterThan(1);
    }
  });
});

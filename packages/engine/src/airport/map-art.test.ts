import { describe, expect, it } from 'vitest';

import { FOOT_Z } from '../outer/ground.js';
import { isSouth, mapArt } from './map-art.js';

describe('what the map draws of the peninsula', () => {
  it('is worked out once', () => {
    expect(mapArt()).toBe(mapArt());
  });

  it('names every place at some zoom, the airport among them', () => {
    const { names, airport } = mapArt();
    for (const { fromM, toM } of names) expect(fromM).toBeLessThan(toM);
    expect(isSouth(airport.z)).toBe(true);
    expect(isSouth(FOOT_Z - 1)).toBe(false);
  });
});

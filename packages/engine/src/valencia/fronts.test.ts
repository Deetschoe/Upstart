import { describe, expect, it } from 'vitest';

import { createPlace } from '../district/place.js';

import { frontagesOf } from './frontage.js';
import { SHOPS } from './shops.js';

describe('the real shops of Valencia Street', () => {
  const [city, mission] = [createPlace(false), createPlace(true)].map((place) =>
    frontagesOf(place).map(({ shop }) => shop.name),
  );

  it('each stand in a house that is built', () => {
    const missing = SHOPS.map(({ name }) => name).filter((name) => city?.includes(name) !== true);
    expect(missing).toEqual([]);
  });

  it('are there once, in either world', () => {
    for (const names of [city, mission]) expect(new Set(names).size).toBe(names?.length);
  });

  it('are the same beside the Mission, as far as its own ground goes', () => {
    expect(mission).toContain('Valencia Farmers Market');
    expect(mission).toContain('Arizmendi Bakery');
  });
});

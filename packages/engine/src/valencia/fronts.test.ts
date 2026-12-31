import { describe, expect, it } from 'vitest';

import { createPlace } from '../district/place.js';

import { frontagesOf } from './frontage.js';
import { isBeforeDoor, shopLots } from './fronts.js';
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

  it('that can be walked into have the kerb before their doors to themselves', () => {
    const rooms = [...shopLots()].filter(([, { room }]) => room !== undefined);
    expect(rooms.map(([, { room }]) => room).sort()).toEqual([
      'aditi',
      'arizmendi',
      'cafe-ethiopia',
      'dumpling-story',
      'ntr-biryani',
      'udupi-palace',
    ]);
    for (const [{ corners }] of rooms) {
      const [a, b] = [corners[0] ?? [0, 0], corners[1] ?? [0, 0]];
      const side = a[0] > 0 ? 1 : -1;
      const door = (a[1] + b[1]) / 2;
      expect(isBeforeDoor(side, door)).toBe(true);
      expect(isBeforeDoor(-side, door)).toBe(false);
      expect(isBeforeDoor(side, door + 12)).toBe(false);
    }
  });
});

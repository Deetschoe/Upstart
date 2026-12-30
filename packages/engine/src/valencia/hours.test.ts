import { describe, expect, it } from 'vitest';

import { sharedPlace } from '../district/place.js';

import { frontagesOf } from './frontage.js';
import { isOpen, SHOPS, type Shop } from './shops.js';

const named = (name: string): Shop => {
  const shop = SHOPS.find((one) => one.name === name);
  if (shop === undefined) throw new Error(`There is no ${name}.`);
  return shop;
};
const openAt = (name: string, hours: number): boolean => isOpen(named(name), hours * 60);

describe('the Indian kitchens of Valencia Street', () => {
  const kitchens = ['Udupi Palace', 'Aditi Indian Cuisine', 'NTR Biryani'].map(named);

  it('are three, and each has goods, colours and a hand of its own', () => {
    const looks = kitchens.map(({ goods, body, sign }) => [goods, body, sign.ground, sign.hand]);
    for (const nth of [0, 1, 2, 3]) expect(new Set(looks.map((look) => look[nth])).size).toBe(3);
  });

  it('stand in the order of their numbers, down the street', () => {
    const found = frontagesOf(sharedPlace(false));
    const at = kitchens.map((shop) => found.find((one) => one.shop === shop)?.v ?? NaN);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('cook lunch and then dinner', () => {
    for (const name of ['Aditi Indian Cuisine', 'NTR Biryani']) {
      expect([11, 12, 14.4, 15, 16.9, 17, 21.9, 22, 2].map((h) => openAt(name, h))).toEqual([
        false, true, true, false, false, true, true, false, false,
      ]); // prettier-ignore
    }
    expect([8.9, 9, 15, 20.9, 21].map((h) => openAt('Udupi Palace', h))).toEqual([
      false, true, true, true, false,
    ]); // prettier-ignore
  });
});

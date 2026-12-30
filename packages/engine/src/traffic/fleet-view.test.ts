import { Color, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';

import { coatOf, paintOf, tintOf } from './fleet-view.js';
import { farCar } from './highway-view.js';
import { VEHICLE_KINDS } from './vehicles.js';

describe('the paint of a car', () => {
  it('has the colour that is drawn from afar, whatever its age', () => {
    for (const kind of VEHICLE_KINDS) {
      for (let look = 0; look < 40; look += 1) {
        const { x, y, z, w } = coatOf(kind, look, 'paint', new Vector4());
        const { r, g, b } = tintOf(kind, look, new Color());
        expect([x, y, z]).toEqual([r, g, b]);
        expect(coatOf(kind, look, 'trim', new Vector4()).w).toBe(w);
      }
    }
  });

  it('is exactly the one from the tin on those that get washed', () => {
    for (const kind of ['waymore', 'police', 'bus', 'tourbus', 'cyclist'] as const) {
      expect(tintOf(kind, 5, new Color())).toEqual(paintOf(kind, 5));
    }
  });

  it('is on the farthest of them too, and glass is glass there', () => {
    const { array } = farCar().build(true).getAttribute('finish');
    expect(new Set(array)).toEqual(new Set([1, 9]));
  });
});

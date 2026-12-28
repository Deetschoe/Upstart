import { describe, expect, it } from 'vitest';

import { seaSlabs } from './peninsula.js';

const slabs = seaSlabs();
const over = (x: number, z: number): number =>
  slabs.filter(([minX, maxX, minZ, maxZ]) => x > minX && x < maxX && z > minZ && z < maxZ).length;

describe('the sea', () => {
  it('lies once, and only once, north and east of the city as far as the haze reaches', () => {
    for (let x = -3690; x < 7200; x += 397) {
      expect(over(x, -2970)).toBe(1);
      expect(over(x, -6450)).toBe(1);
    }
    for (let z = -6450; z < 1870; z += 397) {
      expect(over(3745, z)).toBe(1);
      expect(over(7225, z)).toBe(1);
    }
    expect(over(10, 1900)).toBe(1);
  });

  it('is not laid over the land that goes on in the west: bay/far-land.ts has the ocean there', () => {
    for (let z = -2900; z < 1870; z += 397) {
      expect(over(-3045, z)).toBe(0);
      expect(over(-6525, z)).toBe(0);
    }
  });

  it('leaves the low streets of the city dry', () => {
    for (let x = -3000; x < 3700; x += 311) {
      for (let z = -2900; z < 1870; z += 311) expect(over(x, z)).toBe(0);
    }
  });
});

import { describe, expect, it } from 'vitest';

import { BAY_BOX, FOOT_Z, isInCity, OUTER_BOX } from '../outer/ground.js';
import { seaSlabs } from './peninsula.js';

const slabs = seaSlabs();
const over = (x: number, z: number): number =>
  slabs.filter(([minX, maxX, minZ, maxZ]) => x > minX && x < maxX && z > minZ && z < maxZ).length;

describe('the sea', () => {
  it('lies once, and only once, north and east of the city as far as the haze reaches', () => {
    for (let x = -3690; x < 7200; x += 397) {
      expect(over(x, OUTER_BOX.minZ - 10)).toBe(1);
      expect(over(x, OUTER_BOX.minZ - 3450)).toBe(1);
    }
    for (let z = OUTER_BOX.minZ - 3450; z < FOOT_Z; z += 397) {
      expect(over(OUTER_BOX.maxX + 10, z)).toBe(1);
      expect(over(7225, z)).toBe(1);
    }
    expect(over(10, FOOT_Z + 10)).toBe(1);
  });

  it('is not laid over the land that goes on in the west: bay/far-land.ts has the ocean there', () => {
    for (let z = -2900; z < 1870; z += 397) {
      expect(over(-3045, z)).toBe(0);
      expect(over(-6525, z)).toBe(0);
    }
  });

  it('leaves the low streets of the city dry', () => {
    for (let x = OUTER_BOX.minX + 10; x < OUTER_BOX.maxX; x += 311) {
      for (let z = OUTER_BOX.minZ + 10; z < FOOT_Z; z += 311) {
        if (isInCity(x, z)) expect(over(x, z), `${String(x)} ${String(z)}`).toBe(0);
      }
    }
  });

  it('fills the corner of the bay that the shipyard sticks out behind', () => {
    for (let x = BAY_BOX.minX + 10; x < BAY_BOX.maxX; x += 97) {
      for (let z = BAY_BOX.minZ + 10; z < BAY_BOX.maxZ; z += 397) {
        expect(over(x, z), `${String(x)} ${String(z)}`).toBe(1);
      }
    }
  });
});

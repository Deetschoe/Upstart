import { describe, expect, it } from 'vitest';

import { straightRoads } from './map-streets.js';

const grid = { minX: 0, minZ: 0, cellM: 2 };

describe('streets on the map', () => {
  it('agree with the ground in the middle of every square', () => {
    const isRoad = (x: number, z: number): boolean => Math.floor(x / 2) > Math.floor(z / 2);
    const drawn = straightRoads(grid, isRoad);
    for (let x = 11; x < 40; x += 2) {
      for (let z = 11; z < 40; z += 2) expect(drawn(x, z)).toBe(isRoad(x, z));
    }
  });

  it('run straight at an angle to the squares', () => {
    const drawn = straightRoads(grid, (x, z) => Math.floor(x / 2) > Math.floor(z / 2));
    // Along a line beside the edge, the squares would answer now this and now that.
    for (let at = 10; at < 40; at += 0.3) {
      expect(drawn(at + 1.4, at)).toBe(true);
      expect(drawn(at + 0.4, at)).toBe(false);
    }
  });
});

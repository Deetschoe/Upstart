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

  it('are the same from memory, and ask for each square once', () => {
    let asked = 0;
    const isRoad = (x: number, z: number): boolean => Math.floor(x / 2) > Math.floor(z / 2);
    const counted = (x: number, z: number): boolean => {
      asked += 1;
      return isRoad(x, z);
    };
    const kept = { minX: 10, maxX: 30, minZ: 10, maxZ: 30 };
    const [plain, quick] = [straightRoads(grid, isRoad), straightRoads(grid, counted, kept)];
    for (let x = 5; x < 35; x += 0.7) {
      for (let z = 5; z < 35; z += 0.7) expect(quick(x, z)).toBe(plain(x, z));
    }
    asked = 0;
    for (let x = 12; x < 28; x += 0.7) {
      for (let z = 12; z < 28; z += 0.7) quick(x, z);
    }
    expect(asked).toBe(0);
  });
});

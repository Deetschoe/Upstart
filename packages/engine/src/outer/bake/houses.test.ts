import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DISTRICT_BOX, isInBox, isOuter, MODEL_BOX } from '../ground.js';
import { readHouses } from './houses.js';

const OSM = new URL('../../../../../content/osm/', import.meta.url);
const housesOf = (name: string) => readHouses(readFileSync(new URL(name, OSM), 'utf8'));

describe('the surveyed houses', () => {
  it('stand on ground that is not the model or the hand-made district', () => {
    const houses = housesOf('outer-houses.txt');
    expect(houses.length).toBeGreaterThan(40_000);
    // The middle of the corners is up to a few metres from the middle of the house.
    for (const { centre } of houses) {
      const isNear = [-12, 0, 12].some((dx) =>
        [-12, 0, 12].some((dz) => isOuter(centre.x + dx, centre.z + dz)),
      );
      expect(isNear, `${centre.x}, ${centre.z}`).toBe(true);
    }
  });

  it('fill the rim of the model, and only the rim', () => {
    const rim = housesOf('rim-houses.txt');
    expect(rim.length).toBeGreaterThan(1_500);
    const { minX, maxX, minZ, maxZ } = MODEL_BOX;
    for (const { centre, heightM } of rim) {
      const { x, z } = centre;
      expect(Math.min(x - minX, maxX - x, z - minZ, maxZ - z)).toBeLessThan(110);
      expect(heightM).toBeGreaterThan(2);
      expect(isInBox(DISTRICT_BOX, x, z)).toBe(false);
    }
  });
});

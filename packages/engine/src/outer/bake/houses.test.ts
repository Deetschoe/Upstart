import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { SfPlacement } from '../../world/sf-source.js';
import { DISTRICT_BOX, isInBox, isOuter, MODEL_BOX } from '../ground.js';
import { buildHouses, readHouses, type Footprint } from './houses.js';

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

  it('fill the lots the model left bare, and none of the hand-made district', () => {
    const yard = housesOf('yard-houses.txt');
    expect(yard.length).toBeGreaterThan(700);
    for (const { centre, heightM } of yard) {
      expect(isInBox(MODEL_BOX, centre.x, centre.z)).toBe(true);
      expect(isInBox(DISTRICT_BOX, centre.x, centre.z)).toBe(false);
      expect(heightM).toBeGreaterThan(2);
    }
    // The school at Church Street and Chula Lane, which is one of those with a yard in it.
    const school = yard.find(({ centre }) => Math.hypot(centre.x + 863, centre.z - 1703) < 25);
    expect(school?.rings.length).toBeGreaterThan(1);
  });

  it('has what was built after the survey, and none of it twice', () => {
    const fresh = housesOf('new-houses.txt');
    expect(fresh.length).toBeGreaterThan(250);
    const old = new Set(
      housesOf('outer-houses.txt').map(
        ({ centre }) => `${Math.round(centre.x / 3)},${Math.round(centre.z / 3)}`,
      ),
    );
    for (const { centre, heightM } of fresh) {
      expect(isInBox(MODEL_BOX, centre.x, centre.z)).toBe(false);
      expect(isInBox(DISTRICT_BOX, centre.x, centre.z)).toBe(false);
      expect(heightM).toBeGreaterThan(2);
      expect(old.has(`${Math.round(centre.x / 3)},${Math.round(centre.z / 3)}`)).toBe(false);
    }
    // The laboratories on what was the car park of the General Hospital.
    const lab = fresh.find(({ centre }) => Math.hypot(centre.x - 1307, centre.z - 2681) < 25);
    expect(lab?.heightM).toBeGreaterThan(15);
  });
});

describe('a house on a hill', () => {
  // A ridge 5 m high runs under the middle of a house whose corners are all in the hollows.
  const survey = {
    ...{ cols: 21, rows: 2, minX: -20, minY: -20, stepX: 2, stepY: 40 },
    heights: Float64Array.from({ length: 42 }, (_, at) =>
      Math.max(0, 5 - Math.abs((at % 21) - 10)),
    ),
  };
  const corner = (x: number, z: number) => ({ x, z });
  const house = {
    use: 'home' as const,
    heightM: 3,
    rings: [[corner(-12, -5), corner(12, -5), corner(12, 5), corner(-12, 5)]],
    centre: { x: 0, z: 0 },
    square: '0_0',
  };

  it('has its roof over the ground all along its walls, and its feet in it', () => {
    const placement = { horizontalScale: 1, offsetX: 0, offsetZ: 0 } as SfPlacement;
    const built = buildHouses([house], survey, placement).getAttribute('position');
    const heights = Array.from({ length: built.count }, (_, at) => built.getZ(at));
    expect(Math.max(...heights)).toBeGreaterThan(5 + 2);
    expect(Math.min(...heights)).toBeLessThan(0);
  });

  it('opens no door on the roof of the house that leans on it', () => {
    const placement = { horizontalScale: 1, offsetX: 0, offsetZ: 0 } as SfPlacement;
    const rings = [[corner(-12, 5.5), corner(12, 5.5), corner(12, 15), corner(-12, 15)]];
    const next = { ...house, rings, centre: { x: 0, z: 10 } };
    const footAt = (houses: readonly Footprint[], x: number, z: number): number => {
      const built = buildHouses(houses, survey, placement).getAttribute('position');
      const feet = Array.from({ length: built.count }, (_, at) => at)
        .filter((at) => built.getX(at) === x && built.getY(at) === -z)
        .map((at) => built.getZ(at));
      return Math.min(...feet);
    };
    const [alone, beside] = [footAt([house], 12, 5), footAt([house, next], 12, 5)];
    expect(alone - beside).toBeGreaterThan(3);
    expect(footAt([house, next], 12, -5)).toBe(footAt([house], 12, -5));
  });
});

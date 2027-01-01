import { describe, expect, it } from 'vitest';
import {
  findSfArrival,
  findSfKerbPark,
  findSfKerbside,
  keepSfSpot,
  resolveSfDrive,
  sfSurfaceAt,
} from './sf-arrival.js';
import type { SfHeightfield } from './sf-heightfield.js';

function field(heightAt: (x: number, z: number) => number): SfHeightfield {
  return { cellM: 2, minX: -1000, minZ: -1000, cols: 1000, rows: 1000, bytes: 0, heightAt };
}

/** Blocks 60 m square and 10 m high with streets 16 m wide between them. */
const blocks = field((x, z) => {
  const along = (value: number): number => ((value % 76) + 76) % 76;
  return along(x) < 60 && along(z) < 60 ? 10 : 0;
});

describe('findSfArrival', () => {
  it('leaves the roof it was asked for and stands in the street', () => {
    const spot = findSfArrival(blocks, 30, 30);
    expect(spot).not.toBeNull();
    expect(blocks.heightAt(spot?.x ?? 30, spot?.z ?? 30)).toBe(0);
  });

  it('faces down the street, not at a wall', () => {
    const spot = findSfArrival(blocks, 30, 30);
    if (spot === null) {
      throw new Error('no spot');
    }
    for (let away = 0; away <= 60; away += 2) {
      const x = spot.x + Math.sin(spot.headingRad) * away;
      const z = spot.z + Math.cos(spot.headingRad) * away;
      expect(blocks.heightAt(x, z)).toBe(0);
    }
  });

  it('stands on the road, looking along it, when the roads are known', () => {
    // One road, off to the side of the nearest open ground.
    const isRoad = (x: number): boolean => Math.abs(x - 66) < 1.5;
    const spot = findSfArrival(blocks, 30, 30, isRoad);
    expect(isRoad(spot?.x ?? 0)).toBe(true);
    expect(Math.abs(Math.sin(spot?.headingRad ?? 1))).toBeLessThan(0.01);
  });

  it('leaves the follow camera somewhere to hang', () => {
    // A lane forty-odd metres long with a wall across one end. Looking away from that wall is the
    // longest view there is from beside it, and would put the camera inside it.
    // The roofs around it are too uneven to stand on.
    const lane = field((x, z) =>
      Math.abs(x) < 8 && z > 0 && z < 60
        ? 0
        : 10 + ((Math.floor(x / 2) + Math.floor(z / 2)) & 1) * 4,
    );
    const spot = findSfArrival(lane, 0, 2);
    if (spot === null) {
      throw new Error('no spot');
    }
    for (let back = 0; back <= 6; back += 1) {
      const x = spot.x - Math.sin(spot.headingRad) * back;
      const z = spot.z - Math.cos(spot.headingRad) * back;
      expect(lane.heightAt(x, z)).toBe(0);
    }
  });

  it('says so when there is nowhere', () => {
    expect(
      findSfArrival(
        field((x) => Math.floor(x / 2) * 5),
        0,
        0,
      ),
    ).toBeNull();
  });
});

describe('resolveSfDrive', () => {
  const wall = field((_x, z) => (z > 10 ? 8 : 0));

  it('stops a car driven square into a building', () => {
    const pose = resolveSfDrive(
      wall,
      { x: 0, z: 7.5 },
      { x: 0, z: 8.2, headingRad: 0, speedMps: 20 },
      2.2,
    );
    expect(pose.z).toBe(7.5);
    expect(pose.speedMps).toBe(0);
  });

  it('slides along one touched at an angle and keeps the speed along it', () => {
    const pose = resolveSfDrive(
      wall,
      { x: 0, z: 8 },
      { x: 0.5, z: 8.5, headingRad: Math.PI / 4, speedMps: 20 },
      2.2,
    );
    expect(pose.x).toBe(0.5);
    expect(pose.z).toBe(8);
    expect(pose.speedMps).toBeCloseTo(20 / Math.SQRT2, 5);
  });

  it('climbs a steep street', () => {
    const hill = field((_x, z) => z * 0.3);
    const pose = { x: 0, z: 1, headingRad: 0, speedMps: 20 };
    expect(resolveSfDrive(hill, { x: 0, z: 0 }, pose, 2.2)).toBe(pose);
  });

  it('lets a car that is already inside something out', () => {
    const pose = { x: 0, z: 8.4, headingRad: 0, speedMps: -3 };
    expect(resolveSfDrive(wall, { x: 0, z: 8.6 }, pose, 2.2)).toBe(pose);
  });
});

/** A road 10 m wide along z, pavements 4 m wide beside it, then houses. */
const road = (x: number): boolean => Math.abs(x) < 5;
const street = field((x) => (Math.abs(x) < 9 ? 0 : 10));

describe('findSfKerbside', () => {
  it('stands on the pavement with the car at the kerb, facing with the traffic', () => {
    for (const headingRad of [0, Math.PI]) {
      const spot = findSfKerbside(street, { x: 1, z: 0, headingRad }, road);
      if (spot === null) {
        throw new Error('no spot');
      }
      expect(road(spot.player.x)).toBe(false);
      expect(street.heightAt(spot.player.x, spot.player.z)).toBe(0);
      expect(road(spot.car.x)).toBe(true);
      // On the right of whoever drives off in it.
      expect(Math.sign(spot.car.x)).toBe(-Math.sign(Math.cos(spot.car.headingRad)));
      expect(Math.abs(spot.player.x - spot.car.x)).toBeLessThan(3.5);
      expect(spot.player.headingRad).toBe(headingRad);
    }
  });

  it('turns the car round when only the left has a pavement', () => {
    // Heading along +z, the right-hand side is -x.
    const leftOnly = field((x) => (x > -5 && x < 9 ? 0 : 10));
    const spot = findSfKerbside(leftOnly, { x: 0, z: 0, headingRad: 0 }, road);
    expect(spot?.player.x).toBeGreaterThan(5);
    expect(spot?.car.headingRad).toBeCloseTo(Math.PI, 6);
  });

  it('has nothing to offer between two walls', () => {
    const alley = field((x) => (Math.abs(x) < 5 ? 0 : 10));
    expect(findSfKerbside(alley, { x: 0, z: 0, headingRad: 0 }, road)).toBeNull();
  });
});

describe('sfSurfaceAt', () => {
  it('knows a road, its pavement, a roof beside it and a garden', () => {
    expect(sfSurfaceAt(street, road, 0, 0)).toBe('road');
    expect(sfSurfaceAt(street, road, 7, 0)).toBe('pavement');
    expect(
      sfSurfaceAt(
        field((x) => (x > 5 ? 10 : 0)),
        road,
        7,
        0,
      ),
    ).toBe('yard');
    expect(
      sfSurfaceAt(
        field(() => 0),
        road,
        20,
        0,
      ),
    ).toBe('yard');
  });
});

describe('findSfKerbPark', () => {
  const flat: SfHeightfield = {
    cellM: 2,
    minX: -100,
    minZ: -100,
    cols: 100,
    rows: 100,
    bytes: 0,
    heightAt: () => 5,
  };
  /** A street 12 m wide, running north and south. */
  const isRoad = (x: number): boolean => Math.abs(x) < 6;

  it('puts the car in the road at the kerb, along it, the way the player looks', () => {
    for (const x of [8, 4]) {
      const car = findSfKerbPark(flat, { x, z: 0, headingRad: 0.4 }, isRoad);
      expect(car?.x).toBeGreaterThan(3);
      expect(car?.x).toBeLessThan(5.5);
      expect(Math.cos(car?.headingRad ?? Math.PI)).toBeCloseTo(1);
    }
  });

  it('has no answer far from a road, or with a wall in between', () => {
    expect(findSfKerbPark(flat, { x: 40, z: 0, headingRad: 0 }, isRoad)).toBeNull();
    const walled = { ...flat, heightAt: (x: number) => (x > 7 && x < 8 ? 12 : 5) };
    expect(findSfKerbPark(walled, { x: 10, z: 0, headingRad: 0 }, isRoad)).toBeNull();
  });
});

describe('keepSfSpot', () => {
  const isRoad = (x: number): boolean => Math.abs(x) < 6;
  const flat = field(() => 5);

  it('leaves somebody on a pavement where they were, looking where they looked', () => {
    const at = { x: 12, z: 3, headingRad: 2.1 };
    const kept = keepSfSpot(flat, at, isRoad);
    expect(kept?.player).toEqual(at);
    expect(isRoad(kept?.car.x ?? 99)).toBe(true);
  });

  it('has them look for a street from the road, a roof, a wall and a field', () => {
    const at = { x: 9, z: 0, headingRad: 0 };
    expect(keepSfSpot(flat, { ...at, x: 2 }, isRoad)).toBeNull();
    expect(keepSfSpot(flat, { ...at, x: 60 }, isRoad)).toBeNull();
    const housed = field((x) => (x > 7.5 ? 15 : 5));
    expect(keepSfSpot(housed, at, isRoad)).toBeNull();
    const walled = field((x) => (x > 9.5 ? 15 : 5));
    expect(keepSfSpot(walled, at, isRoad)).toBeNull();
  });
});

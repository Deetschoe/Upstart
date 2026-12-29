import { describe, expect, it } from 'vitest';

import { FOOT_Z } from '../outer/ground.js';
import { CAFE_SLOTS } from '../places/cafe-registry.js';
import {
  AMBIENT_LOOPS,
  mixAmbience,
  shoreM,
  whatPasses,
  type AmbientMix,
  type Place,
} from './surroundings.js';
import {
  roadAround,
  roofM,
  roadDistanceM,
  stepStrength,
  strideM,
  surfaceUnder,
  type Underfoot,
} from './surfaces.js';

const street: Underfoot = {
  world: 'mission',
  x: 0,
  y: 20,
  z: 0,
  room: null,
  streetY: 20,
  isRoad: false,
  roadM: 2,
};
const corner: Place = {
  world: 'mission',
  x: 0,
  z: 0,
  upM: 0,
  room: null,
  isNight: false,
  roadM: 1,
};
function mixAt(place: Partial<Place>): AmbientMix {
  const out = Object.fromEntries(AMBIENT_LOOPS.map((name) => [name, 9])) as AmbientMix;
  mixAmbience({ ...corner, ...place }, out);
  return out;
}

describe('surfaceUnder', () => {
  it('knows road from pavement from park', () => {
    expect(surfaceUnder(street)).toBe('stepPavement');
    expect(surfaceUnder({ ...street, isRoad: true })).toBe('stepTar');
    expect(surfaceUnder({ ...street, isRoad: null, roadM: -1 })).toBe('stepTar');
    expect(surfaceUnder({ ...street, x: -650, z: 2200, roadM: 40 })).toBe('stepGrass');
    expect(surfaceUnder({ ...street, world: 'city', x: -540, z: -577, roadM: 90 })).toBe(
      'stepGrass',
    );
  });

  it('goes by the room indoors and the height on a roof', () => {
    expect(surfaceUnder({ ...street, room: 'cafe' })).toBe('stepWood');
    expect(surfaceUnder({ ...street, room: 'corner-store' })).toBe('stepTile');
    expect(surfaceUnder({ ...street, y: 26 })).toBe('stepGravel');
    expect(surfaceUnder({ ...street, y: 60 })).toBe('stepMetal');
  });

  it('is wet at the bottom of the south shore', () => {
    const shore = { ...street, world: 'city', z: FOOT_Z + 4000, y: -0.4, streetY: -0.4 } as const;
    expect(surfaceUnder({ ...shore, roadM: 500 })).toBe('wade');
  });
});

describe('roadDistanceM', () => {
  it('is measured from the edge, and is negative on the road', () => {
    const road = {
      points: [
        { x: 0, z: 0 },
        { x: 100, z: 0 },
      ],
      lanesEachWay: 2,
      laneWidthM: 3,
    } as unknown as Parameters<typeof roadDistanceM>[0][number];
    expect(roadDistanceM([road], 50, 10)).toBeCloseTo(4);
    expect(roadDistanceM([road], 50, 1)).toBeCloseTo(-5);
    expect(roadDistanceM([], 0, 0)).toBe(Infinity);
  });
});

describe('roadAround', () => {
  it('finds a road on either side, and knows when there is none', () => {
    const street = (x: number): boolean => x > 14 && x < 24;
    expect(roadAround(street, 20, 0)?.awayM).toBe(0);
    expect(roadAround(street, 0, 0)).toMatchObject({ x: 16, awayM: 16 });
    expect(roadAround(() => null, 0, 0)).toBeNull();
  });

  it('tells a roof from a steep street', () => {
    expect(roofM(12, 0, 9)).toBe(12);
    expect(roofM(14, 0, 45)).toBe(0);
    expect(roofM(0.2, 0, 4)).toBe(0);
  });
});

describe('footfalls', () => {
  it('come two a second walking and faster running, and land harder', () => {
    expect(1.5 / strideM(1.5)).toBeCloseTo(1.94, 1);
    expect(6.4 / strideM(6.4)).toBeGreaterThan(3);
    expect(stepStrength(6.4)).toBeGreaterThan(stepStrength(1.5));
  });
});

describe('mixAmbience', () => {
  it('is traffic by day and crickets by night', () => {
    expect(mixAt({}).ambTraffic).toBe(1);
    expect(mixAt({}).ambCrickets).toBe(0);
    expect(mixAt({ isNight: true }).ambBirds).toBe(0);
    expect(mixAt({ isNight: true }).ambCrickets).toBeGreaterThan(0);
  });

  it('is only the room, in a room', () => {
    const mix = mixAt({ room: 'cafe' });
    expect(AMBIENT_LOOPS.filter((name) => mix[name] > 0)).toEqual(['ambCafe']);
  });

  it('knows a café from a shop and the airport', () => {
    for (const { id } of CAFE_SLOTS) expect(mixAt({ room: id }).ambCafe, id).toBe(1);
    expect(mixAt({ room: 'corner-store' }).ambShop).toBe(1);
    expect(mixAt({ room: 'airport' }).ambTerminal).toBe(1);
  });

  it('leaves the street behind on the way up', () => {
    expect(mixAt({ upM: 120 }).ambTraffic).toBe(0);
    expect(mixAt({ upM: 120 }).ambWind).toBe(1);
  });

  it('has water at the piers and none in the Mission', () => {
    expect(mixAt({ world: 'city', x: 2276, z: -1788 }).ambWater).toBe(1);
    expect(mixAt({ x: 2276, z: -1788 }).ambWater).toBe(0);
    expect(shoreM('mission', 0, 0)).toBe(Infinity);
  });

  it('stays between nothing and everything', () => {
    for (const upM of [0, 5, 50, 400]) {
      for (const isNight of [true, false]) {
        const mix = mixAt({ world: 'city', x: 860, z: -3260, upM, isNight, roadM: 100 });
        for (const name of AMBIENT_LOOPS) {
          expect(mix[name], name).toBeGreaterThanOrEqual(0);
          expect(mix[name], name).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe('whatPasses', () => {
  const everything = (place: Partial<Place>): Set<string> =>
    new Set(
      Array.from(
        { length: 60 },
        (_, i) => whatPasses({ ...corner, ...place }, () => i / 60)?.name,
      ).filter((name) => name !== undefined),
    );

  it('fits the place and the hour', () => {
    expect(everything({ room: 'cafe' })).toEqual(new Set(['crockery']));
    expect(everything({ room: 'fog-lamp' })).toEqual(new Set(['crockery']));
    expect(everything({ room: 'airport' })).toEqual(new Set(['announce', 'suitcase']));
    expect(everything({ room: 'clothes-shop' })).toEqual(new Set());
    expect(everything({ isNight: true })).not.toContain('birdCall');
    expect(everything({})).toContain('worksite');
    expect(everything({ upM: 200 })).toEqual(new Set());
  });
});

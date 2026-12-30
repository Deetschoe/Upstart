import { describe, expect, it } from 'vitest';

import { createGround } from './ground.js';
import {
  BALBOA, DIAMONDS, GREENS, isBareAt, LOOP, MCLAREN, parklandAt, parkSolids, POOL, TRAILS, WATER_TOWER,
} from './parkland.js'; // prettier-ignore
import { STREET_DX, STREET_DZ, STREET_X0, STREET_Z0, streetX, streetZ } from './town.js';

const ground = createGround();
const blocksOf = ({ box }: typeof MCLAREN): readonly (readonly [number, number])[] => {
  const list: [number, number][] = [];
  for (let i = Math.floor((box.minX - STREET_X0) / STREET_DX); streetX(i) < box.maxX; i += 1) {
    for (let k = Math.floor((box.minZ - STREET_Z0) / STREET_DZ); streetZ(k) < box.maxZ; k += 1) {
      list.push([i, k]);
    }
  }
  return list;
};

describe('the big parks south of the open data', () => {
  it('have no house in them, and houses round them', () => {
    for (const park of [MCLAREN, BALBOA]) {
      const lots = blocksOf(park).flatMap(([i, k]) => ground.town.lots(i, k));
      const within = lots.filter(({ box: { minX, maxX, minZ, maxZ } }) => {
        return parklandAt((minX + maxX) / 2, (minZ + maxZ) / 2) !== null;
      });
      expect(within.length, park.name).toBe(0);
      expect(lots.length, park.name).toBeGreaterThan(20);
    }
  });

  it('have everything they are known for inside them, on dry ground and off the streets', () => {
    const inMcLaren = [[WATER_TOWER.x, WATER_TOWER.z], ...GREENS] as const;
    for (const [x, z] of inMcLaren) expect(parklandAt(x, z)?.name).toBe(MCLAREN.name);
    expect(parklandAt(POOL.x, POOL.z)?.name).toBe(BALBOA.name);
    for (const { x, z, turn, longM } of DIAMONDS) {
      for (const ahead of [0, longM * 0.5, longM * 0.9]) {
        const at = [x + Math.sin(turn) * ahead, z + Math.cos(turn) * ahead] as const;
        expect(parklandAt(...at), `${at}`).not.toBeNull();
        expect(ground.town.streetAt(...at), `${at}`).toBe(false);
      }
    }
  });

  it('have ways that nothing stands on, not too steep to walk', () => {
    const solids = parkSolids(ground.land.groundAt);
    for (const line of [LOOP, ...TRAILS]) {
      for (let n = 1; n < line.length; n += 1) {
        const [ax, az] = line[n - 1]!;
        const [bx, bz] = line[n]!;
        const long = Math.hypot(bx - ax, bz - az);
        for (let along = 0; along < long; along += 4) {
          const x = ax + ((bx - ax) * along) / long;
          const z = az + ((bz - az) * along) / long;
          expect(isBareAt(x, z)).toBe(true);
          expect(ground.town.streetAt(x, z), `street ${x} ${z}`).toBe(false);
          expect(ground.town.slopeAt(x, z), `slope ${x} ${z}`).toBeLessThan(0.55);
          const isIn = solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
          expect(isIn, `solid ${x} ${z}`).toBe(false);
        }
      }
    }
  });

  it('are a small part of the map, each inside its own outline', () => {
    expect(parklandAt(-1500, 6000)).toBeNull();
    expect(parklandAt(1500, 6500)).toBeNull();
    expect(MCLAREN.wooded).toBeGreaterThan(BALBOA.wooded);
  });
});

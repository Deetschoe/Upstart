import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { wholeGround } from '../outer/whole-ground.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { HOLE_M, planOf, shaftX, shaftZ } from './plan.js';
import { atStreet, frameOf, STATIONS, worldX, worldZ } from './stations.js';
import { houseAt, streetWalls } from './street-plan.js';

const CITY = new URL('../../../../content/sf/', import.meta.url);

/** The ground as it was baked, and the road to its kerbs. */
async function baked(): ReturnType<typeof wholeGround> {
  const read = (file: string): ArrayBuffer =>
    new Uint8Array(readFileSync(new URL(file, CITY))).buffer;
  const model = await decodeSfGround(read('ground.bin'));
  return wholeGround(model, (name) => read(`outer/${name}`));
}

describe('what stands in the street', () => {
  it('leaves the way to the top step and to the door open', () => {
    for (const station of STATIONS) {
      const f = frameOf(station);
      const { x, z } = atStreet(station);
      for (const { ax, az, bx, bz, half } of streetWalls(planOf(station))) {
        const [x0, z0] = [worldX(f, ax, az), worldZ(f, ax, az)];
        const [dx, dz] = [worldX(f, bx, bz) - x0, worldZ(f, bx, bz) - z0];
        const t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
        const off = Math.hypot(x0 + t * dx - x, z0 + t * dz - z) - half;
        expect(off, station.name).toBeGreaterThan(0.36);
      }
    }
  });
  it('stands on the pavement, and not where the cars drive', async () => {
    const { isRoad } = await baked();
    const inRoad = new Set<string>();
    for (const station of STATIONS) {
      const f = frameOf(station);
      const plan = planOf(station);
      const look = (what: string, x: number, z: number): void => {
        if (isRoad(worldX(f, x, z), worldZ(f, x, z))) inRoad.add(`${station.name}, ${what}`);
      };
      for (const { ax, az, bx, bz } of streetWalls(plan)) {
        for (let t = 0; t <= 1; t += 0.1) look('a wall', ax + (bx - ax) * t, az + (bz - az) * t);
      }
      for (const shaft of plan.shafts) {
        const what = `the stairs ${shaft.entrance?.id ?? ''}`;
        for (let along = -1.6; along <= HOLE_M; along += 0.8) {
          for (const u of [-3, -1.5, 0, 1.5, 3]) {
            look(what, shaftX(shaft, along, u), shaftZ(shaft, along, u));
          }
        }
      }
    }
    expect([...inRoad]).toEqual([]);
  }, 30_000);
  it('has its house on the ground, with a level way in', async () => {
    const { field, isRoad } = await baked();
    let houses = 0;
    for (const station of STATIONS) {
      const { house, name, style } = station;
      if (house === null || style === 'airport') continue;
      houses += 1;
      const [sin, cos] = [Math.sin(house.headingRad), Math.cos(house.headingRad)];
      // At Balboa Park the door is in the wall of the real one, so what is looked at lies before it.
      for (const out of [1.5, 2.5, 3.5]) {
        const [x, z] = [house.x + sin * out, house.z + cos * out];
        expect(Math.abs(field.heightAt(x, z) - house.y), `${name}, ${String(out)}`).toBeLessThan(
          0.4,
        );
        expect(isRoad(x, z), name).toBe(false);
      }
    }
    expect(houses).toBeGreaterThan(1);
  }, 30_000);
  it('has a house where there are no steps, but not at the airport', () => {
    for (const station of STATIONS) {
      const isHouse = station.style === 'glen' || station.style === 'balboa';
      expect(houseAt(planOf(station)) !== null, station.name).toBe(isHouse);
    }
  });
});

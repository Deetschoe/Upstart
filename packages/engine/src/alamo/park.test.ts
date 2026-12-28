import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { decodeFurniture, SF_FURNITURE, slotOf } from '../world/sf-furniture.js';
import { buildPark } from './park.js';
import {
  COURT,
  DOGS,
  FLIGHTS,
  FLOWER_BEDS,
  GROUPS,
  LAMPS,
  parkBlockers,
  PICNIC,
  type Place,
  PLAYGROUND,
  seatsOf,
  SHOES,
} from './park-plan.js';
import { stepAt, stepsOf } from './park-steps.js';
import { isBeforeGarage } from './plots.js';
import { inPark, PLANTED, trimAt } from './trees.js';

/** A hill as steep as the real one is at its steepest. */
const hill = (x: number, z: number): number => 76 - 0.16 * Math.hypot(x + 1366, z - 281);

const isThrough = (blockers: ReturnType<typeof parkBlockers>, [x, z]: Place): boolean =>
  blockers.every(({ minX, maxX, minZ, maxZ }) => x < minX || x > maxX || z < minZ || z > maxZ);

describe('Alamo Square', () => {
  it('has the seven clipped figs before the painted houses, and none before a garage', async () => {
    const furniture = await decodeFurniture(
      Uint8Array.from(readFileSync('content/sf/furniture.bin')).buffer,
    );
    const { first, x, z, cols, rows } = furniture;
    const end = first[slotOf(furniture, SF_FURNITURE.streetTree, cols - 1, rows - 1) + 1]!;
    const figs = Array.from({ length: end }, (_, i) => i).filter((i) => trimAt(x[i]!, z[i]!) < 1);
    expect(figs).toHaveLength(7);
    for (const i of figs) expect(isBeforeGarage(x[i]!, z[i]!)).toBe(false);
  });

  it('keeps everything inside of the park and out of the trees', () => {
    const things: Place[] = [
      ...LAMPS,
      ...[...PICNIC, ...FLOWER_BEDS, ...DOGS].map(([x, z]): Place => [x, z]),
      ...GROUPS.flatMap(seatsOf),
      [PLAYGROUND.x, PLAYGROUND.z],
      [SHOES.x, SHOES.z],
      ...COURT,
    ];
    const trees = PLANTED.filter(({ sort }) => sort !== 'bench' && sort !== 'bin');
    for (const [x, z] of things) {
      expect(inPark(x, z), `${String(x)}, ${String(z)}`).toBe(true);
      for (const tree of trees) {
        expect(
          Math.hypot(tree.x - x, tree.z - z),
          `${String(x)}, ${String(z)} and a ${tree.sort}`,
        ).toBeGreaterThan(1);
      }
    }
  });

  it('is built on the slope, with simpler copies of what has any', () => {
    let triangles = 0;
    for (const { x, z, copies } of buildPark(hill)) {
      const [near, , far] = copies.map((copy) => (copy.getIndex()?.count ?? 0) / 3);
      expect(near).toBeGreaterThan(0);
      expect(far).toBeLessThanOrEqual(near!);
      triangles += near!;
      copies[0]!.computeBoundingBox();
      const { min, max } = copies[0]!.boundingBox!;
      expect(min.x - 30 < x && max.x + 30 > x && min.z - 30 < z && max.z + 30 > z).toBe(true);
      // Nothing floats: the lowest of it is at the ground or in it.
      expect(min.y).toBeLessThan(hill(x, z) + 0.12);
    }
    expect(triangles).toBeLessThan(32_000);
  });

  it('lets one walk up every flight between its two walls', () => {
    const blockers = parkBlockers(hill);
    for (const flight of FLIGHTS) {
      const steps = stepsOf(flight, hill);
      const [low, high] = [flight.from, flight.to];
      let last = hill(...low);
      for (let s = 0.02; s < 1; s += 0.02) {
        const at: Place = [low[0] + (high[0] - low[0]) * s, low[1] + (high[1] - low[1]) * s];
        const level = stepAt(steps, ...at);
        expect(level).not.toBeNull();
        expect(level! - last).toBeLessThan(0.35);
        expect(level!).toBeGreaterThan(hill(...at) - 0.01);
        last = level!;
        // The boxes round slanted walls are wide, so their real lines are not looked at here.
        if (Math.abs(high[0] - low[0]) < 2) expect(isThrough(blockers, at)).toBe(true);
      }
    }
    expect(stepAt(stepsOf(FLIGHTS[0]!, hill), 0, 0)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import { createGround } from '../airport/ground.js';
import { createTown, streetZ } from '../airport/town.js';
import { FOOT_Z } from '../outer/ground.js';

import { isBeside } from './bake-edge.js';
import { createPlace } from './place.js';
import { BAKE_SHIFT } from './plan.js';
import { besidePavements, besideRoads, districtRoads } from './roads.js';

const city = createPlace(false);
const mission = createPlace(true);

describe('the streets of the south Mission', () => {
  it('are lines on their own roads, in either world', () => {
    const inCity = districtRoads();
    const beside = besideRoads();
    expect(inCity.length).toBeGreaterThan(30);
    expect(beside.length).toBeGreaterThan(15);
    for (const [lines, place, dx, dz] of [
      [inCity, city, 0, 0], [beside, mission, BAKE_SHIFT.x, BAKE_SHIFT.z],
    ] as const) {
      for (const { points } of lines) {
        const [a, b] = points;
        if (a === undefined || b === undefined) continue;
        for (const t of [0.3, 0.5, 0.7]) {
          const x = a.x + (b.x - a.x) * t - dx;
          const z = a.z + (b.z - a.z) * t - dz;
          if (!place.isHere(x, z)) continue;
          expect(['road', 'median']).toContain(place.kind(x, z));
        }
      }
    }
  }); // prettier-ignore

  it('start where the city left off', () => {
    const starts = districtRoads().flatMap(({ points }) => points.slice(0, 1));
    for (const [x, z] of [
      [-217, 1867.1],
      [-608.9, 1856.4],
      [-417.6, 1839],
    ] as const) {
      expect(starts.some((at) => Math.hypot(at.x - x, at.z - z) < 1)).toBe(true);
    }
  });

  it('have pavements beside the bake that people can walk, all on our own ground', () => {
    const { points, links } = besidePavements(isBeside);
    expect(links.length / 3).toBeGreaterThan(200);
    for (let n = 0; n < points.length; n += 2) {
      const x = (points[n] ?? 0) - BAKE_SHIFT.x;
      const z = (points[n + 1] ?? 0) - BAKE_SHIFT.z;
      expect(isBeside(x, z)).toBe(true);
    }
    for (let n = 0; n < links.length; n += 3) {
      expect(links[n]).toBeLessThan(points.length / 2);
      expect(links[n + 1]).toBeLessThan(points.length / 2);
    }
  });

  it('have no lattice under them or round them: the real streets go on there', () => {
    const ground = createGround();
    const town = createTown(ground.land, ground.routes);
    for (let i = -20; i <= 20; i += 1) {
      for (let k = 0; streetZ(k + 1) < FOOT_Z; k += 1) {
        expect(town.aliveNS(i, k)).toBe(false);
        expect(town.aliveEW(i, k)).toBe(false);
        expect(town.useOf(i, k)).toBe('none');
      }
    }
  });
});

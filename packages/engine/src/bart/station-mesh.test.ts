import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { planOf } from './plan.js';
import { raiseInside } from './station-mesh.js';
import { STATIONS } from './stations.js';

describe('what is built below', () => {
  it.each(STATIONS.map((station) => [station.name, station] as const))(
    'comes to an end at %s, and is not too much',
    (_, station) => {
      const job = raiseInside(planOf(station));
      let done = job.next();
      let turns = 0;
      while (done.done !== true && turns < 5000) {
        done = job.next();
        turns += 1;
      }
      expect(done.done).toBe(true);
      if (done.done !== true) return;
      const triangles = (g: BufferGeometry | null): number =>
        (g?.index ?? g?.getAttribute('position'))?.count ?? 0;
      const { deep } = done.value;
      const total = (triangles(deep.body) + triangles(deep.art)) / 3;
      expect(total).toBeGreaterThan(1000);
      expect(total).toBeLessThan(60000);
      const spots = deep.body.getAttribute('position').array;
      expect(spots.every((value) => Number.isFinite(value))).toBe(true);
    },
  );
});

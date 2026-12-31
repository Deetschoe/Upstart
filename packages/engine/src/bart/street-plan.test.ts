import { describe, expect, it } from 'vitest';

import { planOf } from './plan.js';
import { atStreet, frameOf, STATIONS, worldX, worldZ } from './stations.js';
import { houseAt, streetWalls } from './street-plan.js';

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
  it('has a house where there are no steps, but not at the airport', () => {
    for (const station of STATIONS) {
      const isHouse = station.style === 'glen' || station.style === 'balboa';
      expect(houseAt(planOf(station)) !== null, station.name).toBe(isHouse);
    }
  });
});

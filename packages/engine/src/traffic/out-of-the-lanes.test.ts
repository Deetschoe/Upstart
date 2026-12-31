import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DRAGON_LAMPS } from '../chinatown/plan.js';
import { CALLE, HAIGHT } from '../south/south-plan.js';
import { SIGHT_PINS } from '../world/sight-pins.js';
import { createLaneGraph } from './lanes.js';
import { decodeStreets } from './streets.js';

const LANES = new URL('../../../../content/sf/outer/lanes.txt', import.meta.url);
const { lanes } = createLaneGraph(decodeStreets(readFileSync(LANES, 'utf8')));

/** From a point to the middle of the nearest lane. */
function toLane(px: number, pz: number): number {
  let nearest = Infinity;
  for (const { xs, zs } of lanes) {
    for (let i = 0; i + 1 < xs.length; i += 1) {
      const [x, z] = [xs[i] ?? 0, zs[i] ?? 0];
      const [dx, dz] = [(xs[i + 1] ?? 0) - x, (zs[i + 1] ?? 0) - z];
      const along = ((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1);
      const t = Math.min(1, Math.max(0, along));
      nearest = Math.min(nearest, Math.hypot(x + dx * t - px, z + dz * t - pz));
    }
  }
  return nearest;
}

/** Half of the widest car that drives about, with its mirrors. */
const HALF_CAR_M = 1.05;

describe('what stands still beside the traffic', () => {
  it('puts nobody down where the cars drive', () => {
    for (const { name, stand } of SIGHT_PINS) {
      if (stand !== undefined) expect(toLane(stand.x, stand.z), name).toBeGreaterThan(2.6);
    }
  }, 20_000);

  it('has the parked show cars beside the lane and not in it', () => {
    const { from, to, car } = CALLE;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const x = from[0] + (dx * car.along - dz * car.south) / long;
    const z = from[1] + (dz * car.along + dx * car.south) / long;
    expect(toLane(x, z), '24th Street').toBeGreaterThan(2 * HALF_CAR_M);
    expect(toLane(HAIGHT.van.at[0], HAIGHT.van.at[1]), 'Haight Street').toBeGreaterThan(
      2 * HALF_CAR_M,
    );
  });

  it('hangs no dragon lamp in the way of a car', () => {
    for (const [x, z] of DRAGON_LAMPS) {
      expect(toLane(x, z), `${String(x)} ${String(z)}`).toBeGreaterThan(HALF_CAR_M + 0.3);
    }
  });
});

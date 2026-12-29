import { describe, expect, it } from 'vitest';

import { HOME_SPAWN } from '../home/site.js';
import { pushOut, type Blocker } from '../world/blockers.js';

import { besideStreet } from './arrival.js';
import { createPlace } from './place.js';
import { toWorld } from './plan.js';
import { districtRoads } from './roads.js';

const place = createPlace(false);
const surfaceAt = (x: number, z: number): 'road' | 'pavement' | 'yard' => {
  const kind = place.kind(x, z);
  return kind === 'road' ? 'road' : kind === 'park' || kind === 'yard' ? 'yard' : 'pavement';
};
const near = (x: number, z: number): readonly Blocker[] => {
  const found: Blocker[] = [];
  place.collect(x, z, 60, found);
  return found;
};

describe('besideStreet', () => {
  it('stands somebody in the open by the nearest street, wherever on Valencia they were', () => {
    let cars = 0;
    let tried = 0;
    for (let v = 60; v < 900; v += 35) {
      // Down the pavement, and in the middle of the houses beside it.
      for (const u of [10, 24, -24]) {
        const [x, z] = toWorld(u, v);
        const blockers = near(x, z);
        const { player, car } = besideStreet({ x, z }, districtRoads(), blockers, surfaceAt);
        expect(Math.hypot(player.x - x, player.z - z)).toBeLessThan(36);
        expect(surfaceAt(player.x, player.z)).toBe('pavement');
        for (const one of blockers) expect(pushOut(player.x, player.z, 0.35, one)).toBeNull();
        tried += 1;
        if (car === null) continue;
        cars += 1;
        expect(surfaceAt(car.x, car.z)).toBe('road');
        expect(Math.hypot(car.x - player.x, car.z - player.z)).toBeLessThan(12);
      }
    }
    expect(cars / tried).toBeGreaterThan(0.8);
  });

  it('leaves whoever is far from any street where they are', () => {
    const [x, z] = toWorld(-500, 260);
    const { player, car } = besideStreet({ x, z }, districtRoads(), near(x, z), surfaceAt);
    expect(player).toMatchObject({ x, z });
    expect(car).toBeNull();
  });

  it('begins a visit exactly where and how the home says, with the car at the kerb', () => {
    const { x, z, headingRad } = HOME_SPAWN;
    const { player, car } = besideStreet(HOME_SPAWN, districtRoads(), near(x, z), surfaceAt);
    expect(player).toEqual({ x, z, headingRad });
    expect(car).not.toBeNull();
  });

  it('does not put anybody into a wall because of the way they would look', () => {
    const [x, z] = toWorld(24, 300);
    const { player } = besideStreet(
      { x, z, headingRad: 0 },
      districtRoads(),
      near(x, z),
      surfaceAt,
    );
    expect(surfaceAt(player.x, player.z)).toBe('pavement');
    for (const one of near(x, z)) expect(pushOut(player.x, player.z, 0.35, one)).toBeNull();
  });
});

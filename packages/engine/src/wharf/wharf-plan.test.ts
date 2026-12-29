import { describe, expect, it } from 'vitest';

import { layOut } from '../sights/shapes.js';
import { pushOut } from '../world/blockers.js';
import { dockAt, GANGWAYS } from './marina.js';
import { pierFloor, STAIRS, UPPER_Y } from './village-plan.js';
import { deckRails, pierSolids } from './village.js';
import { CAROUSEL, DECK, DECK_Y, DOCKS, isWithin, PIER } from './wharf-plan.js';

const pier = layOut({ x: PIER.x, y: DECK_Y, z: PIER.z }, PIER.yawRad);

describe('the planks of Pier 39', () => {
  it('carry a visitor from the street to the end, past the horses', () => {
    for (const z of [2, 60, 120, 180, 220, 260, 300])
      expect(pierFloor(-28, z, 0), String(z)).toBe(0);
    expect(isWithin(DECK, CAROUSEL.x, CAROUSEL.z)).toBe(true);
    expect(pierFloor(60, 250, 0)).toBeNull();
  });

  it('have stairs that lead to the upper walk without a step nobody can take', () => {
    for (const one of STAIRS) {
      let y = 0;
      const steps: number[] = [];
      for (let i = 0; i <= 200; i += 1) {
        const z = one.z0 + ((one.z1 - one.z0) * i) / 200;
        const next = pierFloor((one.x0 + one.x1) / 2, z, y);
        if (next === null) continue;
        steps.push(next - y);
        y = next;
      }
      expect(Math.max(...steps)).toBeLessThan(0.45);
    }
    // On the upper walk one stays up, and under it one stays down.
    expect(pierFloor(-20, 160, UPPER_Y)).toBe(UPPER_Y);
    expect(pierFloor(-20, 160, 0)).toBe(0);
  });

  it('leave a gap in the rails wherever a gangway goes down', () => {
    const rails = deckRails(GANGWAYS.map(([x, z]) => pier.into(x, z)));
    const { always } = pierSolids(pier, rails);
    for (const [x, z] of GANGWAYS)
      for (const wall of always)
        expect(pushOut(x, z, 0.34, wall), `${String(x)} ${String(z)}`).toBeNull();
  });

  it('have docks that float over the water', () => {
    expect(DOCKS.length).toBeGreaterThan(4);
    expect(dockAt(0, 0)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import { DOME } from './hall-doors.js';
import { buildPlaza, plazaSolids } from './plaza.js';
import {
  isPlanned,
  onAxis,
  plantCivicCenter,
  PLAYGROUNDS,
  POLES,
  POLLARDS,
  toAxis,
} from './plaza-plan.js';
import { staffPlaza } from './plaza-people.js';
import { HILLS, hillAt, POLLARD_LEAVES, pollardTree } from './plaza-things.js';

describe('the plan of Civic Center', () => {
  it('is the plan of City Hall, there and back', () => {
    expect(onAxis(0, 0)).toEqual(DOME);
    const { x, z } = onAxis(150, -20);
    expect(toAxis(x, z).along).toBeCloseTo(150);
    expect(toAxis(x, z).across).toBeCloseTo(-20);
    // Along it goes to Market Street, and across it north.
    expect(onAxis(100, 0).x).toBeGreaterThan(90);
    expect(onAxis(0, 100).z).toBeLessThan(-130);
  });

  it('plants what the rest of the city is kept from planting there', () => {
    for (const { x, z } of plantCivicCenter()) expect(isPlanned(x, z)).toBe(true);
    for (const at of POLLARDS.flat()) {
      const { x, z } = onAxis(...at);
      expect(isPlanned(x, z), at.join()).toBe(true);
    }
  });

  it('puts nobody and no bench into a tree or a pole', () => {
    const solids = plazaSolids();
    const isHit = (x: number, z: number, by: number): boolean =>
      solids.some((s) => Math.abs(s.x - x) < s.half + by && Math.abs(s.z - z) < s.half + by);
    for (const { x, z } of plantCivicCenter()) expect(isHit(x, z, 0.2)).toBe(false);
    for (const { at } of staffPlaza().staged) expect(isHit(at.x, at.z, 0)).toBe(false);
  });

  it('leaves the way straight out of the door free', () => {
    for (const { at } of POLES) {
      if (at[0] < 90) expect(Math.abs(at[1]), at.join()).toBeGreaterThan(5);
    }
  });
});

describe('what stands on the plaza', () => {
  it('is whole, on the ground, and cheap', () => {
    const work = buildPlaza(() => 20);
    let step = work.next();
    while (step.done !== true) step = work.next();
    const { things, casting, flags } = step.value;
    flags.wave(3.3);
    for (const geometry of [things, flags.geometry]) {
      for (const name of Object.keys(geometry.attributes)) {
        expect(geometry.getAttribute(name).array.every(Number.isFinite), name).toBe(true);
      }
    }
    const position = things.getAttribute('position');
    expect(position.count / 3).toBeLessThan(25_000);
    expect(casting).toBeGreaterThan(0);
    expect(casting / 3).toBeLessThan(6_500);
    let lowest = Infinity;
    for (let i = 0; i < position.count; i += 1) lowest = Math.min(lowest, position.getY(i));
    expect(lowest).toBeGreaterThan(18.5);
    expect(lowest).toBeLessThanOrEqual(20.01);
  });

  it('has the leaves of a tree first, for the shadow of it', () => {
    const position = pollardTree().getAttribute('position');
    let lowest = Infinity;
    for (let i = 0; i < POLLARD_LEAVES; i += 1) lowest = Math.min(lowest, position.getY(i));
    expect(lowest).toBeGreaterThan(3);
    expect(position.count).toBeGreaterThan(POLLARD_LEAVES);
  });

  it('has hills in the playgrounds that can be walked over', () => {
    for (const { r } of HILLS) {
      expect(hillAt(r, 0)).toBeGreaterThan(0.3);
      expect(hillAt(r, r + 1)).toBeLessThanOrEqual(0);
      for (let away = 0; away < r; away += 0.2) {
        expect(Math.abs(hillAt(r, away) - hillAt(r, away + 0.2))).toBeLessThan(0.9);
      }
    }
    expect(PLAYGROUNDS).toHaveLength(2);
  });
});

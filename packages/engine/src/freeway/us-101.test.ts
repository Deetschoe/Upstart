import { describe, expect, it } from 'vitest';

import { createFlow as createCutting, isNorthbound } from '../crossing/flow.js';
import { STATIONS, placeAt } from '../crossing/plan.js';
import { createFlow, type Viewer } from './flow.js';
import { placeOn, roadOf } from './plan.js';
import { HALF_AT_M, SEAM_S, type Side } from './us-101.js';

function dice(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 1664525 + 1013904223) % 4294967296;
    return at / 4294967296;
  };
}

describe('the seam between the skyway and US-101', () => {
  it('lies where both have their lanes', () => {
    const [north, south] = [roadOf('E80'), roadOf('W80')];
    if (north === null || south === null) throw new Error('no skyway');
    for (const [road, s, side] of [
      [north, 0, 1],
      [south, south.longM, -1],
    ] as const) {
      // prettier-ignore
      const at = placeOn(road, s);
      const [x, z] = placeAt(SEAM_S, side * HALF_AT_M);
      expect(Math.hypot(at.x - x, at.z - z)).toBeLessThan(0.3);
    }
  });

  it('is driven over both ways by everybody, also in front of somebody', () => {
    const at = STATIONS[9] ?? { x: 1244, z: 1640 };
    const sides: { decks: Side | null; cutting: Side | null } = { decks: null, cutting: null };
    const decks = createFlow(() => false, dice(5), () => sides.cutting); // prettier-ignore
    const cutting = createCutting(() => 27, () => sides.decks); // prettier-ignore
    sides.decks = decks.side;
    sides.cutting = cutting.side;
    const viewer: Viewer = { x: at.x, y: 30, z: at.z + 60, forwardX: 0, forwardZ: -1 };
    let [slow, seen] = [0, 0];
    let was = new Map<object, { x: number; z: number }>();
    let [popped, came] = [0, 0];
    for (let i = 0; i < 90 * 30; i += 1) {
      decks.step(1 / 30, viewer, []);
      cutting.step(1 / 30, []);
      const now = new Map<object, { x: number; z: number }>();
      for (const car of [...decks.cars, ...cutting.cars]) {
        if (car.isAway || Math.abs(car.z - at.z) > 60 || Math.abs(car.x - at.x) > 40) continue;
        now.set(car, { x: car.x, z: car.z });
        if (i < 900) continue;
        seen += 1;
        if (car.mps < 9) slow += 1;
        const before = was.get(car);
        if (before !== undefined && Math.hypot(before.x - car.x, before.z - car.z) < 3) continue;
        if (Math.abs(car.z - at.z) > 55) continue;
        // New here: some other one has to have been there a moment ago.
        const isSame = [...was].some(([other, { x, z }]) => !now.has(other) && Math.hypot(x - car.x, z - car.z) < 2.2); // prettier-ignore
        came += 1;
        if (!isSame) popped += 1;
      }
      was = now;
    }
    expect(came).toBeGreaterThan(60);
    expect(popped / came).toBeLessThan(0.05);
    expect(slow / seen).toBeLessThan(0.03);
    const north = cutting.cars.filter(({ lane, isAway }) => isNorthbound(lane) && !isAway);
    const south = cutting.cars.filter(({ lane, isAway }) => !isNorthbound(lane) && !isAway);
    expect(north.length).toBeGreaterThan(35);
    expect(south.length).toBeGreaterThan(30);
  }, 30_000);
});

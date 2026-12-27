import { describe, expect, it, vi } from 'vitest';

import type { Mixer } from '../audio/mixer.js';
import { createDrive } from './driving.js';
import { createKerb, PARKING_KERB_M } from './kerb.js';
import { LANES } from './lanes-mission.js';
import { createLaneGraph, pointAlong } from './lanes.js';
import { decodeStreets } from './streets.js';
import { createTaking } from './taking.js';

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('cars at the kerb', () => {
  const graph = createLaneGraph(decodeStreets(LANES));
  const setUp = (isRoad: boolean, isSeen = false) => {
    const drive = createDrive(graph, dice(4));
    const taking = createTaking({
      mixer: { cue: vi.fn(), cueLoop: vi.fn() } as unknown as Mixer,
      lend: () => false,
      mayLend: () => true,
      tug: vi.fn(),
    });
    const kerb = createKerb(
      taking,
      () => isRoad,
      () => 7,
      dice(9),
    );
    const watcher = { x: 0, z: 0, forwardX: 0, forwardZ: 1, sees: () => isSeen };
    // Two or three streets of the Mission are wide enough for it.
    const wide = graph.lanes.find(
      (one) =>
        one.index === 0 && one.kerbM > PARKING_KERB_M && one.lengthM > 40 && !graph.isDeadEnd(one),
    );
    if (wide === undefined) throw new Error('no street wide enough');
    const at = { x: 0, y: 0, z: 0 };
    pointAlong(wide, 0, at);
    watcher.x = at.x;
    watcher.z = at.z;
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.5) kerb.step(0.5, watcher, graph, drive, []);
    };
    return { taking, drive, watcher, run };
  };

  it('are few, locked, on the road, apart, and not traffic', () => {
    const { taking, drive, run } = setUp(true);
    run(240);
    expect(taking.cars.length).toBeGreaterThan(0);
    expect(taking.cars.length).toBeLessThanOrEqual(3);
    expect(drive.cars).toHaveLength(0);
    for (const car of taking.cars) {
      expect(taking.isLocked(car)).toBe(true);
      expect(car.y).toBe(7);
      for (const other of taking.cars) {
        if (other === car) continue;
        expect(Math.hypot(other.x - car.x, other.z - car.z)).toBeGreaterThan(8);
      }
    }
  });

  it('go when everybody has left, and are never on a pavement', () => {
    const { taking, watcher, run } = setUp(true);
    run(240);
    watcher.x += 5000;
    run(5);
    expect(taking.cars).toHaveLength(0);
    const off = setUp(false);
    off.run(240);
    expect(off.taking.cars).toHaveLength(0);
  });
});

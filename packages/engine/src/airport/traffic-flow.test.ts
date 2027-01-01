import { describe, expect, it } from 'vitest';

import { createDrive } from '../traffic/driving.js';
import { LANES } from '../traffic/lanes-on-disk.js';
import { createLaneGraph } from '../traffic/lanes.js';
import { createSpawner, type Watcher } from '../traffic/spawn.js';
import { decodeStreets, withRoadLines } from '../traffic/streets.js';
import { createGround } from './ground.js';
import { JOINT } from './site.js';

const ground = createGround();
const graph = createLaneGraph(
  withRoadLines(decodeStreets(LANES), ground.routes.lines, (x, z) => ground.heightAt(x, z) ?? 0),
);

/** Half-way between three lanes each way and two. */
const NARROWS = (() => {
  const { points } = ground.routes.freeway;
  const widest = points[Math.floor(points.length / 2)]?.half ?? 0;
  const narrowest = points[points.length - 1]?.half ?? 0;
  const found = [...points].reverse().find(({ half }) => half > (widest + narrowest) / 2);
  if (found === undefined) throw new Error('The freeway never narrows.');
  return found;
})();

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** The longest anybody stands within 40 m of a place, with traffic pouring into it. */
function longestStandS(from: { x: number; z: number }, x: number, z: number): number {
  const away = (point: { x: number; z: number }): number =>
    Math.hypot(point.x - from.x, point.z - from.z);
  const spot = ground.routes.freeway.points.reduce((a, b) => (away(b) < away(a) ? b : a));
  const random = seeded(77);
  const drive = createDrive(graph, random);
  const spawner = createSpawner(graph, drive, random);
  const watcher: Watcher = {
    x: spot.x,
    z: spot.z,
    forwardX: spot.dx,
    forwardZ: spot.dz,
    sees: (atX, _y, atZ) => (atX - spot.x) * spot.dx + (atZ - spot.z) * spot.dz > 0,
  };
  spawner.fill(watcher, 28, []);
  let longest = 0;
  for (let frame = 0; frame < 60 * 150; frame += 1) {
    drive.step(1 / 60, frame / 60, []);
    spawner.step(watcher, 28, [], () => false);
    for (const car of drive.cars) {
      if (Math.hypot(car.x - x, car.z - z) < 40) longest = Math.max(longest, car.stillS);
    }
  }
  return longest;
}

describe('traffic on the way to the airport', () => {
  it('gives each lane of the freeway one lane to go on in where it narrows', () => {
    const at = graph.junctions.findIndex(
      ({ x, z }) => Math.hypot(x - NARROWS.x, z - NARROWS.z) < 30,
    );
    const arriving = graph.junctions[at]?.arriving ?? [];
    expect(arriving.length).toBe(5);
    for (const from of arriving) {
      const turns = graph.turnsFrom(from);
      expect(turns.length).toBeGreaterThan(0);
      // Neighbours keep their order: nobody cuts across the lane beside.
      for (const beside of arriving) {
        if (beside.street !== from.street || beside.index <= from.index) continue;
        for (const turn of turns) {
          for (const other of graph.turnsFrom(beside)) {
            expect(other.to.index).toBeGreaterThanOrEqual(turn.to.index);
          }
        }
      }
    }
    for (const to of graph.junctions[at]?.leaving ?? []) {
      expect(arriving.some((from) => graph.turnsFrom(from).some((turn) => turn.to === to))).toBe(
        true,
      );
    }
  });

  it('never stands for ever where three lanes become two', () => {
    const { points } = ground.routes.freeway;
    const before = points.find(({ s }) => s >= NARROWS.s - 190) ?? NARROWS;
    expect(longestStandS(before, NARROWS.x, NARROWS.z)).toBeLessThan(40);
  }, 30000);

  it('lets the left turn out of the airport loop go in the end', () => {
    expect(longestStandS({ x: 2230, z: 18156 }, JOINT.x, JOINT.z)).toBeLessThan(80);
  }, 30000);
});

import { describe, expect, it } from 'vitest';

import { createDrive } from '../traffic/driving.js';
import { LANES } from '../traffic/lanes-city.js';
import { createLaneGraph } from '../traffic/lanes.js';
import { createSpawner, type Watcher } from '../traffic/spawn.js';
import { decodeStreets, withRoadLines } from '../traffic/streets.js';
import { createGround } from './ground.js';

const ground = createGround();
const graph = createLaneGraph(
  withRoadLines(decodeStreets(LANES), ground.routes.lines, (x, z) => ground.heightAt(x, z) ?? 0),
);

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
    const at = graph.junctions.findIndex(({ x, z }) => Math.hypot(x - 2030, z - 17860) < 30);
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
    expect(longestStandS({ x: 1938, z: 17724 }, 2030, 17860)).toBeLessThan(40);
  }, 30000);

  it('lets the left turn out of the airport loop go in the end', () => {
    expect(longestStandS({ x: 2329, z: 18080 }, 2360, 18080)).toBeLessThan(80);
  }, 30000);
});

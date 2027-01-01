import { describe, expect, it } from 'vitest';

import { createDrive } from './driving.js';
import { LANES as CITY } from './lanes-on-disk.js';
import { createLaneGraph } from './lanes.js';
import { createSpawner, type Watcher } from './spawn.js';
import { decodeStreets } from './streets.js';

describe('where cars turn up', () => {
  const graph = createLaneGraph(decodeStreets(CITY));
  const watcher: Watcher = {
    x: 637,
    z: -2258,
    forwardX: 1,
    forwardZ: 0,
    sees: () => false,
  };

  it('is never where a lane runs through a house or off the road', () => {
    const drive = createDrive(graph);
    const asked: [number, number][] = [];
    const isRoadAt = (x: number, z: number): boolean => {
      asked.push([x, z]);
      return x < 640;
    };
    createSpawner(graph, drive, Math.random, isRoadAt).fill(watcher, 20, []);
    expect(drive.cars.length).toBeGreaterThan(5);
    expect(asked.some(([x]) => x >= 640)).toBe(true);
    // The middle may be a nose length past what was asked about, and no more.
    for (const car of drive.cars) expect(car.x).toBeLessThan(642);
  });

  it('is not in a row of robotaxis', () => {
    const drive = createDrive(graph);
    createSpawner(graph, drive).fill(watcher, 28, []);
    const taxis = drive.cars.filter((car) => car.kind === 'waymore');
    expect(taxis.length).toBeGreaterThan(5);
    for (const one of taxis) {
      for (const other of taxis) {
        if (other === one) continue;
        expect(Math.hypot(other.x - one.x, other.z - one.z)).toBeGreaterThan(10);
      }
    }
  });

  it('is nowhere at all when nothing is road', () => {
    const drive = createDrive(graph);
    createSpawner(graph, drive, Math.random, () => false).fill(watcher, 20, []);
    expect(drive.cars).toHaveLength(0);
  });
});

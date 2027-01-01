import { describe, expect, it } from 'vitest';

import { createDrive, type Car, type Obstacle } from './driving.js';
import { LANES as CITY } from './lanes-on-disk.js';
import { LANES as MISSION } from './lanes-mission.js';
import { createLaneGraph, pointAlong } from './lanes.js';
import { createSpawner, type Watcher } from './spawn.js';
import { decodeStreets } from './streets.js';

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Where Free Roam starts: a narrow two-way street on a hill. */
const X = 637;
const Z = -2258;

/** The player's car left in the one lane, and the player beside it in the other. */
const LEFT_IN_THE_ROAD: readonly Obstacle[] = [
  { x: X, z: Z, radiusM: 0.4, vx: 0, vz: 0, kind: 'player' },
  ...[-1.25, 0, 1.25].map((along): Obstacle => ({
    x: X + 12 + along,
    z: Z - 2,
    radiusM: 0.95,
    vx: 0,
    vz: 0,
    kind: 'parked',
  })),
];

const isTurningRound = ({ path }: Car): boolean => path.kind === 'turn' && path.joinM !== undefined;

describe('a street somebody blocks for minutes', () => {
  const graph = createLaneGraph(decodeStreets(CITY));
  const watcher: Watcher = {
    x: X,
    z: Z,
    forwardX: 1,
    forwardZ: 0,
    sees: (x, _y, z) => x - X > 0.5 * Math.hypot(x - X, z - Z),
  };

  function watch(seed: number): { longestS: number; turned: number; passed: number } {
    const random = seeded(seed * 77);
    const drive = createDrive(graph, random);
    const spawner = createSpawner(graph, drive, random);
    spawner.fill(watcher, 28, LEFT_IN_THE_ROAD);
    const turned = new Set<number>();
    const sides = new Map<number, number>();
    let longestS = 0;
    let passed = 0;
    for (let i = 0; i < 240 * 30; i += 1) {
      drive.step(1 / 30, i / 30, LEFT_IN_THE_ROAD);
      spawner.step(watcher, 28, LEFT_IN_THE_ROAD, () => false);
      for (const car of drive.cars) {
        if (Math.hypot(car.x - X, car.z - Z) > 90) continue;
        longestS = Math.max(longestS, car.stillS);
        if (isTurningRound(car)) turned.add(car.id);
        const side = Math.sign(car.x - X);
        if (sides.has(car.id) && sides.get(car.id) !== side) passed += 1;
        sides.set(car.id, side);
      }
    }
    return { longestS, turned: turned.size, passed };
  }

  it('keeps moving: cars go round, and those that cannot turn back', () => {
    const runs = [1, 2, 3, 4, 5, 6].map(watch);
    for (const { longestS } of runs) expect(longestS).toBeLessThan(90);
    expect(runs.reduce((sum, { turned }) => sum + turned, 0)).toBeGreaterThan(0);
    expect(runs.reduce((sum, { passed }) => sum + passed, 0)).toBeGreaterThan(60);
  }, 60_000);
});

describe('turning round in the street', () => {
  const graph = createLaneGraph(decodeStreets(CITY));

  it('backs away from what is in front, and drives off the other way in one piece', () => {
    const lane = graph.lanes.find(
      (one) =>
        one.index === 0 &&
        one.lengthM > 100 &&
        one.speedMps < 14 &&
        graph.lanes.some((other) => other.street === one.street && other.from === one.to),
    );
    if (lane === undefined) throw new Error('no street with two sides');
    const drive = createDrive(graph, seeded(5));
    const car = drive.add('sedan', lane, 50, 0);
    const before = car.headingRad;
    // Right across the street, so there is no way round.
    const across: Obstacle[] = [];
    for (let side = -9; side <= 9; side += 1) {
      const ahead = 14;
      across.push({
        x: car.x + Math.sin(before) * ahead - Math.cos(before) * side,
        z: car.z + Math.cos(before) * ahead + Math.sin(before) * side,
        radiusM: 0.6,
        vx: 0,
        vz: 0,
        kind: 'parked',
      });
    }
    let isBack = false;
    let stepM = 0;
    let turnRad = 0;
    for (let i = 0; i < 90 * 30 && !isBack; i += 1) {
      const { x, z, headingRad } = car;
      drive.step(1 / 30, i / 30, across);
      stepM = Math.max(stepM, Math.hypot(car.x - x, car.z - z));
      const turned = car.headingRad - headingRad;
      turnRad = Math.max(turnRad, Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))));
      isBack = car.path.kind === 'lane' && car.path.from === lane.to && car.speedMps > 3;
    }
    expect(isBack).toBe(true);
    expect(Math.cos(car.headingRad - before)).toBeLessThan(-0.7);
    // Never a jump, neither onto the turn nor off it.
    expect(stepM).toBeLessThan(0.6);
    expect(turnRad).toBeLessThan(0.12);
  });
});

describe('a truck stopped halfway round a corner', () => {
  const graph = createLaneGraph(decodeStreets(MISSION));

  it('backs out the way it came, a little at a time, and takes another street', () => {
    const lane = graph.lanes.find((one) => {
      const ways = graph.turnsFrom(one).filter(({ to }) => !graph.isDeadEnd(to));
      return one.lengthM > 60 && ways.length > 1 && ways.some(({ bendRad }) => bendRad < 0.2);
    });
    if (lane === undefined) throw new Error('no corner with a choice');
    const drive = createDrive(graph, seeded(3));
    const truck = drive.add('truck', lane, lane.lengthM - 12, 0);
    const wanted = truck.turn;
    if (wanted === null) throw new Error('nowhere to go');
    // A wall across the street it wants, a van's length in. Its tail stands in the junction.
    const at = { x: 0, y: 0, z: 0 };
    const beyond = { x: 0, y: 0, z: 0 };
    pointAlong(wanted.to, 6, at);
    pointAlong(wanted.to, 7, beyond);
    const blocked = [...Array(17).keys()].map((i): Obstacle => ({
      x: at.x + (beyond.z - at.z) * (i - 8),
      z: at.z - (beyond.x - at.x) * (i - 8),
      radiusM: 0.6,
      vx: 0,
      vz: 0,
      kind: 'parked',
    }));
    let stepM = 0;
    let took: unknown = null;
    for (let i = 0; i < 150 * 30 && took === null; i += 1) {
      const { x, z } = truck;
      drive.step(1 / 30, i / 30, blocked);
      stepM = Math.max(stepM, Math.hypot(truck.x - x, truck.z - z));
      const { path } = truck;
      if (path.kind === 'lane' && path !== lane && truck.speedMps > 2) took = path;
    }
    expect(took).not.toBeNull();
    expect(took).not.toBe(wanted.to);
    expect(stepM).toBeLessThan(0.6);
  });
});

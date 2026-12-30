import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { BRIDGE_ROADS, on } from '../bridge/bridge-plan.js';
import { gapBetween, type Touch } from './contact.js';
import { createDrive, type Car, type Obstacle } from './driving.js';
import { createHighwayFlow, flowAt, MOST_REAL, type FlowCar } from './highway.js';
import { STREAMS, withHighway } from './highway-map.js';
import { createLaneGraph, pointAlong } from './lanes.js';
import { decodeStreets, withRoadLines } from './streets.js';

const lanes = new URL('../../../../content/sf/outer/lanes.txt', import.meta.url);
const highway = withHighway(
  withRoadLines(decodeStreets(readFileSync(lanes, 'utf8')), BRIDGE_ROADS, () => 0),
);
const graph = createLaneGraph(highway.map);
const NOON = 12 * 60;
const STEP_S = 1 / 30;

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function setUp(seed = 7) {
  const random = seeded(seed);
  const drive = createDrive(graph, random);
  const flow = createHighwayFlow(graph, highway, drive, random);
  if (flow === null) throw new Error('no highway');
  const watcher = { x: 0, z: 0, forwardX: 0, forwardZ: 1, sees: () => true };
  const goTo = (s: number, off: number): void => {
    [watcher.x, , watcher.z] = on(s, off, 0);
  };
  let elapsedS = 0;
  const run = (
    seconds: number,
    minutes: number,
    each: () => void = () => undefined,
    obstacles: Obstacle[] = [],
  ): void => {
    for (let t = 0; t < seconds; t += STEP_S) {
      elapsedS += STEP_S;
      drive.step(STEP_S, elapsedS, obstacles);
      flow.step(STEP_S, watcher, minutes, obstacles, [], () => false);
      each();
    }
  };
  const all = (): FlowCar[] => {
    const cars: FlowCar[] = [];
    flow.each((car) => cars.push(car));
    return cars;
  };
  return { drive, flow, watcher, goTo, run, all };
}

const boxOf = (car: Car) => ({
  x: car.x,
  z: car.z,
  headingRad: car.headingRad,
  halfWidthM: car.spec.widthM / 2,
  halfLengthM: car.spec.lengthM / 2,
});

const touch: Touch = { gapM: 0, nx: 0, nz: 0 };

function nearestGapM(cars: readonly Car[]): number {
  let least = Infinity;
  cars.forEach((a, i) => {
    for (const b of cars.slice(i + 1)) {
      if (Math.hypot(a.x - b.x, a.z - b.z) > 16) continue;
      gapBetween(boxOf(a), boxOf(b), touch);
      least = Math.min(least, touch.gapM);
    }
  });
  return least;
}

describe('the highway on the map', () => {
  it('is all there, and every lane of it goes on into the next without crossing another', () => {
    const turns = STREAMS.flatMap((course) =>
      course.slice(1).map(([piece, index], i) => {
        const [before, was] = course[i] ?? ['bridgeSouth', 0];
        const from = graph.lanes.find(
          (lane) => lane.street === highway.pieces.get(before) && lane.index === was,
        );
        const turn =
          from === undefined
            ? undefined
            : graph
                .turnsFrom(from)
                .find(({ to }) => to.street === highway.pieces.get(piece) && to.index === index);
        expect(turn, `${before} to ${piece}`).toBeDefined();
        return turn;
      }),
    );
    for (const turn of turns) {
      expect(turn?.from.control).toBe('free');
      expect(turn?.crosses.filter((other) => turns.includes(other))).toEqual([]);
    }
  });

  it('keeps a car and a half of room between lanes, also where it divides', () => {
    const at = { x: 0, y: 0, z: 0 };
    const beside = { x: 0, y: 0, z: 0 };
    const streets = new Set(highway.pieces.values());
    const ours = graph.lanes.filter((lane) => streets.has(lane.street));
    for (const lane of ours) {
      for (const other of ours) {
        if (other.street !== lane.street || other.index !== lane.index + 1) continue;
        for (let s = 0; s < lane.lengthM; s += 4) {
          pointAlong(lane, s, at);
          let least = Infinity;
          for (let t = 0; t < other.lengthM; t += 1) {
            pointAlong(other, t, beside);
            least = Math.min(least, Math.hypot(at.x - beside.x, at.z - beside.z));
          }
          expect(least).toBeGreaterThan(2.5);
        }
      }
    }
  });
});

describe('the numbers by the hour', () => {
  it('is busiest into town in the morning and out of town in the evening, and never empty', () => {
    expect(flowAt(8 * 60, true)).toBeGreaterThan(flowAt(NOON, true) * 1.15);
    expect(flowAt(8 * 60, true)).toBeGreaterThan(flowAt(8 * 60, false) * 1.2);
    expect(flowAt(17 * 60, false)).toBeGreaterThan(flowAt(NOON, false) * 1.15);
    for (let minutes = 0; minutes <= 1440; minutes += 10) {
      for (const way of [true, false]) {
        expect(flowAt(minutes, way)).toBeGreaterThan(0.04);
        expect(flowAt(minutes, way)).toBeLessThan(0.55);
      }
    }
  });
});

describe('the traffic over the bridge', () => {
  it('stays as thick as the hour asks for', () => {
    const count = (minutes: number): number => {
      const { goTo, run, flow } = setUp();
      goTo(300, 0);
      run(60, minutes);
      return flow.count;
    };
    const [night, noon, rush] = [count(3 * 60), count(NOON), count(17 * 60)];
    expect(night).toBeGreaterThan(40);
    expect(noon).toBeGreaterThan(300);
    expect(rush).toBeGreaterThan(noon);
    expect(rush).toBeLessThan(900);
  });

  it('lets a player drive among them: nobody touches anybody and nobody leaves the road', () => {
    const { drive, goTo, run, flow, all } = setUp();
    let s = -700;
    let least = Infinity;
    let slowest = Infinity;
    let changes = 0;
    let most = 0;
    let off = 0;
    const streamOf = new Map<number, number>();
    run(100, NOON, () => {
      s += 19 * STEP_S;
      goTo(s, 0);
      least = Math.min(least, nearestGapM(drive.cars));
      most = Math.max(most, flow.realCount);
      for (const car of drive.cars) {
        off = Math.max(off, car.isChangingLane ? 0 : Math.abs(car.side));
        slowest = Math.min(slowest, car.speedMps);
      }
      for (const car of all()) {
        const was = streamOf.get(car.id);
        if (was !== undefined && was !== car.stream) changes += 1;
        streamOf.set(car.id, car.stream);
      }
    });
    expect(least).toBeGreaterThan(0.2);
    expect(off).toBeLessThan(0.6);
    expect(most).toBeLessThanOrEqual(MOST_REAL);
    expect(changes).toBeGreaterThan(3);
    expect(slowest).toBeGreaterThan(3);
  });

  it('goes round somebody standing in a lane', () => {
    const { drive, goTo, run, all } = setUp();
    goTo(500, 0);
    const lane = graph.lanes.find(
      (one) => one.street === highway.pieces.get('bridgeNorth') && one.index === 1,
    );
    if (lane === undefined) throw new Error('no lane');
    const at = { x: 0, y: 0, z: 0 };
    let best = Infinity;
    let there = 0;
    const [x, , z] = on(500, 0, 0);
    for (let t = 0; t < lane.lengthM; t += 2) {
      pointAlong(lane, t, at);
      const away = Math.hypot(at.x - x, at.z - z);
      if (away < best) [best, there] = [away, t];
    }
    pointAlong(lane, there, at);
    const player: Obstacle = { x: at.x, z: at.z, radiusM: 0.9, vx: 0, vz: 0, kind: 'ride' };
    let least = Infinity;
    let hit = Infinity;
    let passed = 0;
    const seen = new Set<number>();
    run(
      90,
      NOON,
      () => {
        least = Math.min(least, nearestGapM(drive.cars));
        for (const car of drive.cars) {
          const dx = Math.abs(car.x - at.x);
          const dz = Math.abs(car.z - at.z);
          if (dx + dz < 12) hit = Math.min(hit, Math.hypot(dx, dz));
        }
        for (const car of all()) {
          if (car.stream !== 4 && car.stream !== 3 && car.stream !== 5) continue;
          if (car.z < at.z - 20 && car.z > at.z - 60 && !seen.has(car.id)) {
            seen.add(car.id);
            passed += 1;
          }
        }
      },
      [player],
    );
    const stuck = drive.cars.filter((car) => car.stillS > 30).length;
    expect(least).toBeGreaterThan(0);
    // Half a car and a shoulder.
    expect(hit).toBeGreaterThan(1.8);
    expect(passed).toBeGreaterThan(40);
    expect(stuck).toBeLessThan(4);
  });
});

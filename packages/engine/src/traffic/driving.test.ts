import { describe, expect, it, vi } from 'vitest';

import { createDrive, wrap, type Car, type Drive, type Obstacle } from './driving.js';
import { LANES as CITY } from './lanes-on-disk.js';
import { LANES as MISSION } from './lanes-mission.js';
import { createLaneGraph, type Lane, type LaneGraph } from './lanes.js';
import { decodeStreets } from './streets.js';
import { pickKind } from './vehicles.js';

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Whether two bodies overlap, by the separating axis of either. */
function overlapM(a: Car, b: Car): number {
  let least = Infinity;
  for (const heading of [
    a.headingRad,
    a.headingRad + Math.PI / 2,
    b.headingRad,
    b.headingRad + Math.PI / 2,
  ]) {
    const ax = Math.sin(heading);
    const az = Math.cos(heading);
    const reach = (car: Car): number =>
      (Math.abs(Math.sin(car.headingRad) * ax + Math.cos(car.headingRad) * az) * car.spec.lengthM) /
        2 +
      (Math.abs(Math.cos(car.headingRad) * ax - Math.sin(car.headingRad) * az) * car.spec.widthM) /
        2;
    const apart = Math.abs((a.x - b.x) * ax + (a.z - b.z) * az);
    least = Math.min(least, reach(a) + reach(b) - apart);
  }
  return least;
}

function fill(
  drive: Drive,
  graph: LaneGraph,
  count: number,
  random: () => number,
  x: number,
  z: number,
  r: number,
): void {
  const near: Lane[] = [];
  graph.near(x, z, r, near);
  for (let i = 0; i < 3000 && drive.cars.length < count; i += 1) {
    const lane = near[Math.floor(random() * near.length)];
    if (lane === undefined) return;
    if (graph.isDeadEnd(lane)) continue;
    const kind = pickKind(random(), lane.kerbM + lane.passM > 7);
    const s = random() * lane.lengthM;
    if (drive.isFree(lane, s, kind, [])) drive.add(kind, lane, s, i);
  }
}

const missionGraph = createLaneGraph(decodeStreets(MISSION), {
  openAt: (x, z) => x < -490 || x > 240 || z < 1260 || z > 1990,
});

function emptyLane(lengthM = 90): Lane {
  const lane = missionGraph.lanes.find(
    (one) => one.lengthM > lengthM && one.passM > 5 && one.index === 0 && one.control === 'signal',
  );
  if (lane === undefined) throw new Error('No such lane.');
  return lane;
}

// Four minutes of traffic takes two seconds, and more with every other test running beside it.
vi.setConfig({ testTimeout: 20_000 });

describe('driving', () => {
  it.each([
    ['mission', missionGraph, -120, 1620, 300],
    ['city', createLaneGraph(decodeStreets(CITY)), 606, -2222, 260],
  ] as const)(
    'keeps thirty cars moving in the %s without touching',
    (_, graph, x, z, r) => {
      const random = seeded(7);
      const drive = createDrive(graph, random);
      fill(drive, graph, 30, random, x, z, r);
      expect(drive.cars.length).toBeGreaterThan(15);
      let touches = 0;
      let looks = 0;
      let longestStill = 0;
      let travelled = 0;
      let jump = 0;
      let twist = 0;
      for (let t = 0; t < 240; t += 1 / 30) {
        const before = drive.cars.map((car) => [car, car.x, car.z, car.headingRad] as const);
        drive.step(1 / 30, t, []);
        for (const [car, bx, bz, h] of before) {
          const moved = Math.hypot(car.x - bx, car.z - bz);
          travelled += moved;
          jump = Math.max(jump, moved);
          twist = Math.max(twist, Math.abs(wrap(car.headingRad - h)));
          longestStill = Math.max(longestStill, car.stillS);
          expect(Number.isFinite(car.x + car.y + car.z + car.headingRad + car.pitchRad)).toBe(true);
        }
        drive.cars.forEach((a, i) => {
          for (const b of drive.cars.slice(i + 1)) {
            if (Math.hypot(a.x - b.x, a.z - b.z) > 12) continue;
            looks += 1;
            if (overlapM(a, b) > 0.12) touches += 1;
          }
        });
        for (const car of [...drive.cars]) if (car.done) drive.remove(car);
        fill(drive, graph, 30, random, x, z, r);
      }
      const mean = travelled / 240 / 30;
      expect(looks).toBeGreaterThan(1000);
      expect(touches).toBe(0);
      expect(longestStill).toBeLessThan(60);
      expect(mean).toBeGreaterThan(2.5);
      expect(jump).toBeLessThan(0.6);
      expect(twist).toBeLessThan(0.2);
    },
    30_000,
  );

  it('does not stop across one junction to wait for the next', () => {
    // Two crossings six metres apart, as where a street jogs on its way over another.
    const point = (x: number, z: number): { x: number; y: number; z: number } => ({ x, y: 0, z });
    const ends = [
      point(0, 0),
      point(12, 0),
      point(-120, 0),
      point(132, 0),
      point(0, -120),
      point(12, 120),
    ];
    const graph = createLaneGraph({
      junctions: ends.map(({ x, z }, i) => ({ x, z, isOpen: i > 1 })),
      streets: (
        [
          [0, 1],
          [2, 0],
          [1, 3],
          [4, 0],
          [1, 5],
        ] as const
      ).map(([from, to]) => ({
        from,
        to,
        widthM: 8,
        oneWay: false,
        points: [ends[from], ends[to]].filter((end) => end !== undefined),
      })),
    });
    const random = seeded(4);
    const drive = createDrive(graph, random);
    let worst = -Infinity;
    let through = 0;
    for (let t = 0; t < 240; t += 1 / 30) {
      fill(drive, graph, 10, random, 6, 0, 130);
      drive.step(1 / 30, t, []);
      drive.cars.forEach((a, i) => {
        for (const b of drive.cars.slice(i + 1)) worst = Math.max(worst, overlapM(a, b));
      });
      for (const car of [...drive.cars]) {
        if (!car.done) continue;
        drive.remove(car);
        through += 1;
      }
    }
    expect(worst).toBeLessThan(0.05);
    expect(through).toBeGreaterThan(30);
  });

  const person = (x: number, z: number, kind: Obstacle['kind'] = 'player'): Obstacle => ({
    x,
    z,
    kind,
    radiusM: 0.4,
    vx: 0,
    vz: 0,
  });

  it('stops for somebody standing in the road, and goes round them in the end', () => {
    const drive = createDrive(missionGraph, seeded(3));
    const lane = emptyLane();
    const car = drive.add('waymore', lane, 8, 0);
    const ahead = drive.add('sedan', lane, 45, 0);
    const spot = person(ahead.x, ahead.z);
    drive.remove(ahead);
    let nearest = Infinity;
    for (let t = 0; t < 10; t += 1 / 60) {
      drive.step(1 / 60, t, [spot]);
      nearest = Math.min(nearest, Math.hypot(car.x - spot.x, car.z - spot.z));
    }
    expect(car.speedMps).toBe(0);
    expect(car.blockedBy).toBe('player');
    expect(nearest).toBeGreaterThan(3.2);
    for (let t = 10; t < 30; t += 1 / 60) {
      drive.step(1 / 60, t, [spot]);
      nearest = Math.min(nearest, Math.hypot(car.x - spot.x, car.z - spot.z));
    }
    expect(car.path !== lane || car.s > 48).toBe(true);
    expect(nearest).toBeGreaterThan(1.2);
  });

  it('queues behind a car left in the lane, then goes round it', () => {
    const drive = createDrive(missionGraph, seeded(3));
    const lane = emptyLane();
    const first = drive.add('sedan', lane, 20, 0);
    const second = drive.add('waymore', lane, 8, 0);
    const parked = drive.add('sedan', lane, 55, 0);
    const along = { x: Math.sin(parked.headingRad), z: Math.cos(parked.headingRad) };
    const left = [-1.35, 0, 1.35].map((m): Obstacle => ({
      ...person(parked.x + along.x * m, parked.z + along.z * m),
      radiusM: 0.95,
      kind: 'parked',
    }));
    drive.remove(parked);
    let nearest = Infinity;
    let sawQueue = false;
    for (let t = 0; t < 60; t += 1 / 60) {
      drive.step(1 / 60, t, left);
      sawQueue ||= first.blockedBy === 'parked' && second.blockedBy === 'car';
      for (const { x, z } of left) {
        for (const car of [first, second]) {
          nearest = Math.min(nearest, Math.hypot(car.x - x, car.z - z));
        }
      }
    }
    expect(sawQueue).toBe(true);
    for (const car of [first, second]) expect(car.path !== lane || car.s > 60).toBe(true);
    expect(nearest).toBeGreaterThan(1.7);
  });

  it('gets past a car left at the kerb of a street with traffic both ways', () => {
    const graph = createLaneGraph(decodeStreets(CITY));
    const drive = createDrive(graph, seeded(5));
    // Where free roam leaves the player's own car.
    const at = { x: 635.2, z: -2260.4, headingRad: 1.702 };
    const left = [-1.25, 0, 1.25].map((m): Obstacle => ({
      ...person(at.x + Math.sin(at.headingRad) * m, at.z + Math.cos(at.headingRad) * m, 'parked'),
      radiusM: 0.95,
    }));
    const lanes: Lane[] = [];
    graph.near(at.x, at.z, 3, lanes);
    expect(lanes.length).toBeGreaterThan(1);
    let longest = 0;
    const past = new Set<Car>();
    for (let t = 0; t < 240; t += 1 / 30) {
      // A car up each side of the street every eight seconds, clear of the queue at the junction.
      if (Math.round(t * 30) % 240 === 0) {
        for (const lane of lanes) {
          if (drive.isFree(lane, 40, 'sedan', [])) drive.add('sedan', lane, 40, t);
        }
      }
      drive.step(1 / 30, t, left);
      for (const car of [...drive.cars]) {
        longest = Math.max(longest, car.stillS);
        if (Math.hypot(car.x - at.x, car.z - at.z) < 6) past.add(car);
        if (car.done || Math.hypot(car.x - at.x, car.z - at.z) > 200) drive.remove(car);
      }
    }
    expect(longest).toBeLessThan(60);
    expect(past.size).toBeGreaterThan(15);
  });

  it('slides when hit, stands there with its hazards on, then drives on', () => {
    const drive = createDrive(missionGraph, seeded(3));
    const car = drive.add('sedan', emptyLane(), 20, 0);
    const from = { x: car.x, z: car.z };
    drive.shove(car, 6, 0, 0.8);
    for (let t = 0; t < 3; t += 1 / 60) drive.step(1 / 60, t, []);
    const slid = Math.hypot(car.x - from.x, car.z - from.z);
    expect(slid).toBeGreaterThan(0.8);
    expect(slid).toBeLessThan(6);
    expect(car.hazardsS).toBeGreaterThan(0);
    let jump = 0;
    for (let t = 3; t < 25; t += 1 / 60) {
      const { x, z } = car;
      drive.step(1 / 60, t, []);
      jump = Math.max(jump, Math.hypot(car.x - x, car.z - z));
    }
    expect(car.loose).toBeNull();
    expect(jump).toBeLessThan(0.5);
  });

  it('sets its wheels on the road as drawn, and not on a road over it', () => {
    const lane = emptyLane();
    const alone = createDrive(missionGraph, seeded(3));
    const line = alone.add('sedan', lane, 10, 0);
    const drive = createDrive(missionGraph, seeded(3));
    const car = drive.add('sedan', lane, 10, 0);
    // Half a hand over the line, and higher on the side of greater x.
    drive.ground = (x) => line.y + 0.1 + (x - line.x) * 0.05;
    for (let i = 0; i < 60; i += 1) {
      car.pauseS = 1;
      line.pauseS = 1;
      alone.step(1 / 30, i / 30, []);
      drive.step(1 / 30, i / 30, []);
    }
    const middle = car.spec.noseM - car.spec.lengthM / 2;
    const frontX = car.x - Math.sin(car.headingRad) * middle;
    expect(car.y).toBeCloseTo(line.y + 0.1 + (frontX - line.x) * 0.05, 1);
    expect(car.bankRad).toBeCloseTo(Math.atan(0.05 * Math.cos(car.headingRad)), 2);
    drive.ground = () => line.y + 5;
    for (let i = 0; i < 60; i += 1) drive.step(1 / 30, i / 30, []);
    expect(Math.abs(car.frontUpM)).toBeLessThan(0.01);
  });

  it('leans with a street as steep as any across, driving or shoved off its line', () => {
    const lane = emptyLane();
    const drive = createDrive(missionGraph, seeded(3));
    const car = drive.add('sedan', lane, 10, 0);
    const { x, y } = car;
    drive.ground = (atX) => y + (atX - x) * 0.36;
    const look = (): void => {
      for (let i = 0; i < 60; i += 1) {
        car.pauseS = 1;
        drive.step(1 / 30, i / 30, []);
      }
      const across = Math.cos(car.headingRad) * car.spec.trackM;
      expect(Math.tan(car.bankRad) * car.spec.trackM).toBeCloseTo(across * 0.36, 1);
    };
    look();
    drive.shove(car, 0.5, 0, 0);
    look();
  });

  it('stays on a street that slopes across, right beside a house', () => {
    const lane = emptyLane();
    const drive = createDrive(missionGraph, seeded(3));
    const car = drive.add('sedan', lane, 10, 0);
    const { x, y, z, spec } = car;
    // How far to the car's own left a place is.
    const [east, south] = [Math.cos(car.headingRad), -Math.sin(car.headingRad)];
    const across = (atX: number, atZ: number): number => (atX - x) * east + (atZ - z) * south;
    // As by the bay: the line runs well under the road, and the map has a roof at the wheels.
    drive.ground = (atX, atZ) => {
      const left = across(atX, atZ);
      return left > spec.trackM * 0.7 ? y + 11 : y + 0.8 + left * 0.25;
    };
    for (let i = 0; i < 60; i += 1) {
      car.pauseS = 1;
      drive.step(1 / 30, i / 30, []);
    }
    expect(car.y).toBeCloseTo(y + 0.8, 1);
    expect(Math.tan(car.bankRad)).toBeCloseTo(0.25, 2);
  });

  it('goes the way it was told', () => {
    const drive = createDrive(missionGraph, seeded(9));
    const lane = emptyLane();
    const car = drive.add('waymore', lane, 10, 0);
    // The rarest way on each time, so that wandering would not get it right by luck.
    const route: Lane[] = [];
    let at = lane;
    for (let i = 0; i < 4; i += 1) {
      const next = missionGraph
        .turnsFrom(at)
        .filter((turn) => missionGraph.turnsFrom(turn.to).length > 1)
        .sort((a, b) => Math.abs(b.bendRad) - Math.abs(a.bendRad))[0];
      if (next === undefined) throw new Error('No way on.');
      route.push(next.to);
      at = next.to;
    }
    drive.send(car, route);
    const driven: Lane[] = [];
    for (let t = 0; t < 240 && driven.length < 4; t += 1 / 30) {
      const { path } = car;
      drive.step(1 / 30, t, []);
      if (car.path !== path && car.path.kind === 'lane') driven.push(car.path);
    }
    expect(driven.map((one) => one.id)).toEqual(route.map((one) => one.id));
  });
});

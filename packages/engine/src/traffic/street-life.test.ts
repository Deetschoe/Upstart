import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { createRoutes } from '../airport/routes.js';
import { FOOT_Z } from '../outer/ground.js';
import { pushOut } from '../world/blockers.js';
import {
  createMovingBlocker,
  gapBetween,
  gapToPoint,
  moveClear,
  placeBlocker,
  type Body,
} from './contact.js';
import { createDrive, type Car } from './driving.js';
import { faresFrom } from './fares.js';
import { LANES as CITY } from './lanes-on-disk.js';
import { LANES as MISSION } from './lanes-mission.js';
import { createLaneGraph, type Lane } from './lanes.js';
import { findRoute, nearestLane } from './routes.js';
import { loudness } from './sounds.js';
import { createSpawner, type Watcher } from './spawn.js';
import { decodeStreets, withRoadLines } from './streets.js';
import { createTrafficShapes } from './vehicle-shapes.js';
import { VEHICLE_KINDS } from './vehicles.js';

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** The model's streets and those of the city round it, which the game downloads. */
const WHOLE = readFileSync(
  new URL('../../../../content/sf/outer/lanes.txt', import.meta.url),
  'utf8',
);

const mission = createLaneGraph(decodeStreets(MISSION));

/** Looking south down Valencia, with a right angle of view. */
const watcher: Watcher = {
  x: -110,
  z: 1621,
  forwardX: 0,
  forwardZ: 1,
  sees: (x, _y, z) => z - 1621 > Math.abs(x + 110),
};

describe('finding a way', () => {
  it('takes connected lanes to the door of every address in the Mission', () => {
    const start = nearestLane(mission, -110, 1650, 40);
    expect(start).not.toBeNull();
    if (start === null) return;
    for (const { id, at } of faresFrom('mission', 0, 0)) {
      if (at === undefined) continue;
      const door = nearestLane(mission, at.x, at.z, 40);
      expect(door, id).not.toBeNull();
      const route = findRoute(mission, start.lane, at.x, at.z);
      let last = start.lane;
      for (const lane of route.lanes) {
        expect(mission.turnsFrom(last).some((turn) => turn.to === lane)).toBe(true);
        last = lane;
      }
      const end = nearestLane(mission, at.x, at.z, 60);
      expect([last.street, end?.lane.street]).toContain(last.street);
      expect(route.lengthM).toBeLessThan(1500);
    }
  });

  it('sends a car past a point half way down a street without searching the town', () => {
    const real = createLaneGraph(decodeStreets(CITY));
    let looks = 0;
    const graph = {
      ...real,
      turnsFrom: (lane: Lane) => {
        looks += 1;
        return real.turnsFrom(lane);
      },
    };
    const start = nearestLane(graph, 1160, 1736, 40);
    const there = nearestLane(graph, 1060, 1640, 60);
    if (start === null || there === null) throw new Error('No road.');
    const route = findRoute(graph, start.lane, there.x, there.z, there.lane);
    expect(route.lanes.at(-1)).toBe(there.lane);
    expect(looks).toBeLessThan(400);
  });
});

describe('the freeway', () => {
  it('can be driven onto from the streets of the city, and off again', () => {
    const { lines } = createRoutes();
    const graph = createLaneGraph(withRoadLines(decodeStreets(WHOLE), lines, () => 30));
    const town = nearestLane(graph, 1160, 1736, 12);
    if (town === null) throw new Error('No road.');
    const out = findRoute(graph, town.lane, 1490, 16700);
    const last = out.lanes[out.lanes.length - 1];
    expect(last?.speedMps).toBeGreaterThan(12);
    const inbound = graph.lanes.find(
      ({ speedMps, zs }) => speedMps === 27 && (zs[0] ?? 0) > (zs[1] ?? 0),
    );
    if (inbound === undefined) throw new Error('Nobody comes back.');
    const back = findRoute(graph, inbound, town.x, town.z);
    expect(back.lanes[back.lanes.length - 1]?.speedMps).toBeLessThan(12);
    expect(back.lanes.length).toBeGreaterThan(1);
  });

  it('goes over the county line without a stop, a bend or a leap', () => {
    const graph = createLaneGraph(
      withRoadLines(decodeStreets(WHOLE), createRoutes().lines, () => 30),
    );
    const isAtLine = (x: number, z: number): boolean => Math.hypot(x - 2132, z - FOOT_Z) < 25;
    const arriving = graph.lanes.filter(({ xs, zs }) => isAtLine(xs.at(-1) ?? 0, zs.at(-1) ?? 0));
    const ways = new Set(arriving.map(({ zs }) => Math.sign((zs.at(-1) ?? 0) - (zs.at(-2) ?? 0))));
    expect(ways).toEqual(new Set([1, -1]));
    for (const lane of arriving) {
      expect(lane.control).toBe('free');
      const turns = graph.turnsFrom(lane);
      expect(turns.length).toBeGreaterThan(0);
      for (const { bendRad } of turns) expect(Math.abs(bendRad)).toBeLessThan(0.3);
      // Ours has a lane more, so one of theirs opens into two. But nobody has to change places.
      const aside = turns.map(({ to }) => Math.abs((to.xs[0] ?? 0) - (lane.xs.at(-1) ?? 0)));
      expect(Math.min(...aside)).toBeLessThan(2.5);
    }
  });
});

describe('who turns up where', () => {
  it('fills the street in front, and after that adds nobody in plain sight nearby', () => {
    const random = seeded(4);
    const drive = createDrive(mission, random);
    const spawner = createSpawner(mission, drive, random);
    spawner.fill(watcher, 28, []);
    expect(drive.cars.length).toBeGreaterThan(18);
    const known = new Set<Car>(drive.cars);
    let robots = 0;
    let added = 0;
    for (let frame = 0; frame < 60 * 60; frame += 1) {
      drive.step(1 / 60, frame / 60, []);
      spawner.step(watcher, 28, [], () => false);
      for (const car of drive.cars) {
        if (known.has(car)) continue;
        known.add(car);
        added += 1;
        const away = Math.hypot(car.x - watcher.x, car.z - watcher.z);
        expect(away).toBeGreaterThan(24);
        // Straight down the road there is nothing to hide behind.
        const isDownTheRoad = Math.abs(car.x - watcher.x) < 4 && car.z > watcher.z;
        if (isDownTheRoad) expect(away).toBeGreaterThan(140);
      }
      expect(drive.cars.length).toBeLessThanOrEqual(28);
    }
    for (const car of known) if (car.kind === 'waymore') robots += 1;
    expect(added).toBeGreaterThan(5);
    expect(robots / known.size).toBeGreaterThan(0.35);
  });

  it('fills miles of freeway near the player, both ways, and lets them leave at its end', () => {
    const freeway = createLaneGraph(
      withRoadLines(
        { junctions: [], streets: [] },
        [
          {
            points: [
              { x: 0, z: 0 },
              { x: 0, z: 16000 },
            ],
            lanesEachWay: 3,
            laneWidthM: 3.8,
            speedMps: 27,
          },
        ],
        () => 0,
      ),
    );
    const random = seeded(9);
    const drive = createDrive(freeway, random);
    const spawner = createSpawner(freeway, drive, random);
    const here: Watcher = { x: 0, z: 200, forwardX: 0, forwardZ: -1, sees: (_x, _y, z) => z < 200 };
    spawner.fill(here, 28, []);
    expect(drive.cars.length).toBe(28);
    expect(new Set(drive.cars.map((car) => Math.cos(car.headingRad) > 0)).size).toBe(2);
    let worstM = Infinity;
    for (let frame = 0; frame < 60 * 60; frame += 1) {
      drive.step(1 / 60, frame / 60, []);
      spawner.step(here, 28, [], () => false);
      worstM = Math.min(worstM, ...drive.cars.map((car) => car.z));
    }
    // Nobody drives off the end of it, and nobody is queueing for a road that is not there.
    expect(worstM).toBeGreaterThan(-6);
    expect(drive.cars.filter((car) => car.stillS > 3).length).toBeLessThan(3);
  });
});

describe('touching', () => {
  const car: Body = { x: 10, z: 20, headingRad: 0.6, halfWidthM: 0.9, halfLengthM: 2.3 };
  const touch = { gapM: 0, nx: 0, nz: 0 };

  it('measures nose to tail and side by side', () => {
    const ahead = (m: number, right: number): Body => ({
      ...car,
      x: car.x + Math.sin(0.6) * m - Math.cos(0.6) * right,
      z: car.z + Math.cos(0.6) * m + Math.sin(0.6) * right,
    });
    gapBetween(car, ahead(6, 0), touch);
    expect(touch.gapM).toBeCloseTo(1.4);
    expect(touch.nx * Math.sin(0.6) + touch.nz * Math.cos(0.6)).toBeCloseTo(1);
    gapBetween(car, ahead(0, 1.5), touch);
    expect(touch.gapM).toBeCloseTo(-0.3);
  });

  it('knows which side a person is standing on', () => {
    // Off the left side, which is +x for a car facing south.
    gapToPoint({ ...car, headingRad: 0 }, 12, 20, touch);
    expect(touch.gapM).toBeCloseTo(1.1);
    expect(touch.nx).toBeCloseTo(1);
    gapToPoint(car, car.x + 0.1, car.z, touch);
    expect(touch.gapM).toBe(0);
  });

  it('leaves a car that slides into a wall beside the wall', () => {
    const wall = { minX: 100, maxX: 110, minZ: 1500, maxZ: 1520, maxY: 9 };
    const out = { x: 0, z: 0 };
    expect(moveClear(99.5, 1510, 0.9, [wall], out)).toBe(true);
    expect(out.x).toBeCloseTo(99.1);
    expect(out.z).toBeCloseTo(1510);
    expect(moveClear(98, 1510, 0.9, [wall], out)).toBe(false);
    expect(out).toEqual({ x: 98, z: 1510 });
  });

  it('is solid from every side, and pushes outwards', () => {
    const drive = createDrive(mission, seeded(2));
    const place = nearestLane(mission, -110, 1650, 40);
    if (place === null) throw new Error('No lane on Valencia.');
    const parked = drive.add('sedan', place.lane, place.s, 0);
    const blocker = createMovingBlocker();
    placeBlocker(blocker, parked);
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const x = parked.x + Math.sin(angle) * 0.7;
      const z = parked.z + Math.cos(angle) * 0.7;
      const push = pushOut(x, z, 0.3, blocker);
      expect(push).not.toBeNull();
      if (push === null) continue;
      gapToPoint(
        {
          x: parked.x,
          z: parked.z,
          headingRad: parked.headingRad,
          halfWidthM: parked.spec.widthM / 2,
          halfLengthM: parked.spec.lengthM / 2,
        },
        x + push.x,
        z + push.z,
        touch,
      );
      expect(touch.gapM).toBeCloseTo(0.3, 1);
    }
  });
});

describe('what they charge', () => {
  it('never offers a ride to where you are', () => {
    const ids = (world: 'mission' | 'city', x: number, z: number): readonly string[] =>
      faresFrom(world, x, z).map(({ id }) => id);
    expect(ids('mission', -115, 1621)).toEqual(['cafe', 'home', 'party', 'airport']);
    expect(ids('mission', -206, 1607)).not.toContain('cafe');
    expect(ids('city', 606, -2222)).toEqual(['mission', 'airport']);
    expect(ids('city', 2500, 18080)).toEqual(['mission']);
  });

  it('gives free roam a way back to the whole city, and only from outside it', () => {
    const ids = (world: 'mission' | 'city', x: number, z: number): readonly string[] =>
      faresFrom(world, x, z, true).map(({ id }) => id);
    expect(ids('mission', -115, 1621)[0]).toBe('city');
    expect(ids('city', 2500, 18080)).toEqual(['city', 'mission']);
    expect(ids('city', 606, -2222)).toEqual(['mission', 'airport']);
  });

  it('is quiet far off', () => {
    expect(loudness(0)).toBe(1);
    expect(loudness(1000)).toBe(0);
    expect(loudness(10)).toBeGreaterThan(loudness(20));
  });
});

describe('what a vehicle costs to draw', () => {
  const shapes = createTrafficShapes();
  it.each(VEHICLE_KINDS)('keeps the %s cheap, and cheaper from afar', (kind) => {
    const { paint, trim, glass, signs, farPaint, farTrim } = shapes.vehicles[kind];
    const lettering = Math.max(0, ...signs.map((sign) => sign.triangles));
    const near = paint.triangles + trim.triangles + (glass?.triangles ?? 0) + lettering;
    expect(near).toBeLessThan(1700);
    expect(farPaint.triangles + farTrim.triangles).toBeLessThan(Math.min(near / 2, 340));
  });
});

import { describe, expect, it } from 'vitest';

import { canRam, honkEveryS, MOST_DEFEATS, standOffM, temperOf, type Blocking } from './anger.js';
import { gapBetween, type Touch } from './contact.js';
import { createDrive, type Car, type Obstacle } from './driving.js';
import { LANES as CITY } from './lanes-on-disk.js';
import { createLaneGraph, pointAlong } from './lanes.js';
import { decodeStreets } from './streets.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

const graph = createLaneGraph(decodeStreets(CITY));

interface Left {
  readonly thing: Blocking;
  readonly hits: number[];
  readonly circles: Obstacle[];
  movedM(): number;
}

/** A car left across the lane, with the circles the layer would put round it. */
function leave(x: number, z: number, headingRad: number, canMove = true): Left {
  const hits: number[] = [];
  const circles = [-1.25, 0, 1.25].map((): Obstacle => ({
    x: 0,
    z: 0,
    radiusM: 0.95,
    vx: 0,
    vz: 0,
    kind: 'parked',
  }));
  const settle = (): void => {
    circles.forEach((circle, i) => {
      circle.x = thing.x + Math.sin(thing.headingRad) * (i - 1) * 1.25;
      circle.z = thing.z + Math.cos(thing.headingRad) * (i - 1) * 1.25;
      circle.blocking = thing;
    });
  };
  // The driving only reads where it stands. Here it is the test that moves it.
  const thing: { -readonly [K in keyof Blocking]: Blocking[K] } = {
    x,
    z,
    headingRad,
    halfWidthM: 0.95,
    halfLengthM: 2.2,
    speedMps: 0,
    isDriven: false,
    by: null,
    defeats: 0,
    push(dx, dz, turnRad) {
      if (!canMove) return false;
      thing.x += dx;
      thing.z += dz;
      thing.headingRad += turnRad;
      settle();
      return true;
    },
    hit: (_kind, _x, _z, closingMps) => void hits.push(closingMps),
  };
  settle();
  return { thing, hits, circles, movedM: () => Math.hypot(thing.x - x, thing.z - z) };
}

/** One driver with a vehicle standing square in the way, 14 metres ahead. */
function scene(kind: VehicleKind, canMove = true) {
  const lane = graph.lanes.find((one) => one.lengthM > 70 && one.kerbM < 3 && one.passM < 3);
  if (lane === undefined) throw new Error('no narrow street');
  const at = { x: 0, y: 0, z: 0 };
  const on = { x: 0, y: 0, z: 0 };
  pointAlong(lane, 40, at);
  pointAlong(lane, 41, on);
  const left = leave(at.x, at.z, Math.atan2(on.x - at.x, on.z - at.z), canMove);
  const drive = createDrive(graph, () => 0.5);
  const car = drive.add(kind, lane, 18, 0.5);
  return { drive, car, left };
}

const STEP_S = 1 / 30;

function play(
  { drive, car, left }: ReturnType<typeof scene>,
  forS: number,
  others: readonly Obstacle[] = [],
  each?: (atS: number) => void,
): void {
  for (let atS = 0; atS < forS; atS += STEP_S) {
    drive.step(STEP_S, atS, [...left.circles, ...others]);
    if (!drive.cars.includes(car)) return;
    each?.(atS);
  }
}

describe('how long they put up with it', () => {
  it('is six to twelve seconds, and not the same for everybody', () => {
    const all = Array.from({ length: 200 }, (_, id) => temperOf(id));
    for (const { patienceS } of all) {
      expect(patienceS).toBeGreaterThanOrEqual(6);
      expect(patienceS).toBeLessThanOrEqual(12);
    }
    expect(new Set(all.map(({ patienceS }) => patienceS.toFixed(1))).size).toBeGreaterThan(30);
    const calm = all.filter(({ isCalm }) => isCalm).length;
    expect(calm).toBeGreaterThan(5);
    expect(calm).toBeLessThan(60);
  });

  it('honks more and creeps closer as it goes', () => {
    expect(honkEveryS(1, 8, false)).toBe(Infinity);
    expect(honkEveryS(3, 8, false)).toBeGreaterThan(honkEveryS(7, 8, false));
    expect(standOffM(7.5, 8)).toBeLessThan(standOffM(1, 8) - 1);
  });

  it('never makes a Waymore or anybody on two wheels do it', () => {
    for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
      expect(canRam({ kind, hurried: false })).toBe(
        !['waymore', 'cyclist', 'motorbike'].includes(kind),
      );
    }
  });
});

describe('a driver behind a car somebody left in the road', () => {
  it.each(['sedan', 'van', 'bus'] as const)('waits, then a %s pushes it and drives on', (kind) => {
    const at = scene(kind);
    let firstS = Infinity;
    play(at, 90, [], (atS) => {
      if (at.left.hits.length > 0) firstS = Math.min(firstS, atS);
    });
    expect(firstS).toBeGreaterThan(6);
    expect(firstS).toBeLessThan(20);
    expect(at.left.movedM()).toBeGreaterThan(0.8);
    expect(at.left.hits.length).toBeGreaterThan(1);
    for (const mps of at.left.hits) expect(mps).toBeLessThan(3.5);
    // On its way again, and nobody holds anything against the car any more.
    expect(at.car.ram).toBeNull();
    expect(at.left.thing.by).toBeNull();
  });

  it('never drives through it', () => {
    const at = scene('truck');
    const touch: Touch = { gapM: 0, nx: 0, nz: 0 };
    let deepest = 0;
    play(at, 60, [], () => {
      if (at.car.ram === null) return;
      const { widthM, lengthM } = at.car.spec;
      gapBetween(
        { ...bodyOf(at.car), halfWidthM: widthM / 2, halfLengthM: lengthM / 2 },
        at.left.thing,
        touch,
      );
      deepest = Math.min(deepest, touch.gapM);
    });
    expect(at.left.hits.length).toBeGreaterThan(0);
    expect(deepest).toBeGreaterThan(-0.35);
  });

  it.each(['waymore', 'cyclist'] as const)('leaves it alone if it is a %s', (kind) => {
    const at = scene(kind);
    play(at, 60);
    expect(at.left.hits).toHaveLength(0);
    expect(at.left.movedM()).toBe(0);
  });

  it('minds its own business when the car is parked along the kerb', () => {
    const at = scene('sedan');
    const { thing } = at.left;
    // Its left side just off the middle of the lane, and the rest towards the kerb.
    thing.push(-Math.cos(thing.headingRad) * 0.8, Math.sin(thing.headingRad) * 0.8, 0);
    const wasX = thing.x;
    play(at, 60);
    expect(at.left.hits).toHaveLength(0);
    expect(thing.x).toBe(wasX);
  });

  it('does not move while somebody stands between them', () => {
    const at = scene('sedan');
    const { thing } = at.left;
    const person: Obstacle = { x: 0, z: 0, radiusM: 0.35, vx: 0, vz: 0, kind: 'player' };
    person.x = thing.x - Math.sin(thing.headingRad) * 3;
    person.z = thing.z - Math.cos(thing.headingRad) * 3;
    play(at, 40, [person]);
    expect(at.left.hits).toHaveLength(0);
    expect(Math.hypot(at.car.x - person.x, at.car.z - person.z)).toBeGreaterThan(2.4);
  });

  it('gives up on something that will not move', () => {
    const at = scene('pickup', false);
    play(at, 150);
    expect(at.left.hits.length).toBeGreaterThan(0);
    expect(at.left.hits.length).toBeLessThan(20);
    expect(at.left.thing.defeats).toBeGreaterThan(0);
    expect(at.left.thing.defeats).toBeLessThanOrEqual(MOST_DEFEATS);
    expect(at.left.thing.by).toBeNull();
  });

  it('shoves harder in a bus than in a small car', () => {
    const small = scene('hatch');
    const large = scene('bus');
    const furthest = (at: ReturnType<typeof scene>): number => {
      let afterOneM = 0;
      play(at, 60, [], () => {
        if (at.left.hits.length === 1) afterOneM = at.left.movedM();
      });
      return afterOneM;
    };
    expect(furthest(large)).toBeGreaterThan(furthest(small));
  });
});

/** Runs until the driver has hit it once. */
function untilHit({ drive, left }: ReturnType<typeof scene>): number {
  let atS = 0;
  for (; atS < 40 && left.hits.length === 0; atS += STEP_S) drive.step(STEP_S, atS, left.circles);
  expect(left.thing.by).not.toBeNull();
  return atS;
}

describe('a ram that is over before its time', () => {
  it('lets go of the vehicle when the streets are taken away', () => {
    const at = scene('sedan');
    untilHit(at);
    at.drive.clear();
    expect(at.left.thing.by).toBeNull();
  });

  it('lets go of it when the driver is taken away', () => {
    const at = scene('sedan');
    untilHit(at);
    at.drive.remove(at.car);
    expect(at.left.thing.by).toBeNull();
  });

  it('stops when the vehicle is gone, and pushes nothing that is not there', () => {
    const at = scene('sedan');
    const atS = untilHit(at);
    const { x, z } = at.left.thing;
    const hits = at.left.hits.length;
    for (let s = atS; s < atS + 10; s += STEP_S) at.drive.step(STEP_S, s, []);
    expect(at.car.ram).toBeNull();
    expect(at.left.thing.by).toBeNull();
    expect([at.left.thing.x, at.left.thing.z]).toEqual([x, z]);
    expect(at.left.hits).toHaveLength(hits);
  });

  it('stops at once for somebody who walks in, and does not count that as beaten', () => {
    const at = scene('sedan');
    const atS = untilHit(at);
    const { x, z, headingRad } = at.left.thing;
    const person: Obstacle = { x, z, radiusM: 0.35, vx: 0, vz: 0, kind: 'person' };
    person.x -= Math.sin(headingRad) * 2.6;
    person.z -= Math.cos(headingRad) * 2.6;
    for (let s = atS; s < atS + 70; s += STEP_S) {
      at.drive.step(STEP_S, s, [...at.left.circles, person]);
    }
    expect([at.left.thing.x, at.left.thing.z]).toEqual([x, z]);
    expect(at.left.thing.defeats).toBe(0);
  });
});

function bodyOf({ x, z, headingRad }: Car): { x: number; z: number; headingRad: number } {
  return { x, z, headingRad };
}

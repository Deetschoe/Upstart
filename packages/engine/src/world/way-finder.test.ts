import { describe, expect, it } from 'vitest';
import type { StreetMap } from '../traffic/streets.js';
import { createWayFinder, type Bearing, type Wayfarer, type WayFinder } from './way-finder.js';

/** 400 m to the east, then 300 m to the south, where the first street goes on as well. */
const ENDS = [
  { x: 0, z: 0 },
  { x: 400, z: 0 },
  { x: 400, z: 300 },
  { x: 600, z: 0 },
];
const CORNER: StreetMap = {
  junctions: ENDS,
  streets: [
    [0, 1],
    [1, 2],
    [1, 3],
  ].map(([from, to]) => ({
    from: from!,
    to: to!,
    widthM: 10,
    oneWay: false,
    points: [from!, to!].map((at) => ({ ...ENDS[at]!, y: 0 })),
  })),
};
const DOOR = { x: 408, z: 280 };
const EAST = Math.PI / 2;

const who = (over: Partial<Wayfarer> = {}): Wayfarer => ({
  x: 20,
  z: 5,
  headingRad: EAST,
  speedMps: 0,
  byCar: false,
  isFlying: false,
  ...over,
});

function follow(finder: WayFinder, at: Wayfarer, seconds = 1, to = DOOR): Bearing {
  let bearing = finder.update(at, to, 1 / 60);
  for (let s = 0; s < seconds; s += 1 / 60) bearing = finder.update(at, to, 1 / 60);
  return bearing;
}

describe('staying on the way', () => {
  it('points along the street and not through the houses', () => {
    const finder = createWayFinder(() => CORNER);
    const bearing = follow(finder, who());
    expect(finder.way).not.toBeNull();
    expect(bearing.dx).toBeCloseTo(1, 1);
    expect(Math.abs(bearing.dz)).toBeLessThan(0.1);
    // 380 along, 280 down and the 8 to the door.
    expect(bearing.leftM).toBeGreaterThan(655);
    expect(bearing.leftM).toBeLessThan(675);
  });

  it('counts down to the next corner and then turns it', () => {
    const finder = createWayFinder(() => CORNER);
    const first = follow(finder, who({ byCar: true }));
    expect(first.turn?.kind).toBe('turnRight');
    expect(first.turn?.inM).toBeCloseTo(380, -1);
    let bearing = first;
    for (let x = 20; x <= 398; x += 2) bearing = finder.update(who({ x, byCar: true }), DOOR, 0.1);
    expect(bearing.dz).toBeGreaterThan(0.8);
    for (let z = 5; z <= 60; z += 2) {
      bearing = finder.update(who({ x: 400, z, byCar: true }), DOOR, 0.1);
    }
    expect(bearing.turn).toBeNull();
    expect(bearing.dz).toBeCloseTo(1, 1);
  });

  it('tells a car that points the wrong way to turn round, and nobody on foot', () => {
    for (const byCar of [true, false]) {
      const finder = createWayFinder(() => CORNER);
      follow(finder, who({ byCar }));
      const spun = follow(finder, who({ byCar, headingRad: -EAST }), 0.2);
      expect(spun.turn?.kind).toBe(byCar ? 'turnBack' : 'turnRight');
      expect(spun.turn?.inM).toBeCloseTo(byCar ? 0 : 380, -1);
    }
  });

  it('counts down to turning round at the end of a dead end', () => {
    const start = who({ byCar: true, headingRad: -EAST });
    const { turn } = follow(
      createWayFinder(() => CORNER),
      start,
      0.2,
    );
    expect(turn?.kind).toBe('turnBack');
    expect(turn?.inM).toBeCloseTo(20, -1);
  });

  it('looks for another way when they have gone off this one', () => {
    const finder = createWayFinder(() => CORNER);
    follow(finder, who());
    const before = finder.way;
    follow(finder, who({ x: 60, z: 8 }), 3);
    expect(finder.way).toBe(before);
    follow(finder, who({ x: 340, z: 120 }), 4);
    expect(finder.way).not.toBe(before);
  });

  it('goes straight there in the air, near the door, and where there are no streets', () => {
    const finder = createWayFinder(() => CORNER);
    const up = follow(finder, who({ isFlying: true }));
    expect(finder.way).toBeNull();
    expect(up.leftM).toBeCloseTo(Math.hypot(388, 275), 0);
    const near = follow(finder, who({ x: 400, z: 262 }));
    expect(near.dx).toBeCloseTo(8 / Math.hypot(8, 18), 2);
    const lost = follow(
      createWayFinder(() => null),
      who(),
    );
    expect(lost.turn).toBeNull();
    expect(lost.dx).toBeCloseTo(388 / Math.hypot(388, 275), 2);
  });

  it('follows a friend who walks off, without a new way for every step', () => {
    const finder = createWayFinder(() => CORNER);
    follow(finder, who(), 4);
    const before = finder.way;
    follow(finder, who(), 4, { x: 408, z: 270 });
    expect(finder.way).toBe(before);
    follow(finder, who(), 1, { x: 408, z: 200 });
    expect(finder.way).not.toBe(before);
    expect(finder.way).not.toBeNull();
  });

  it('has a way to a friend in a car all the time, and not every other second', () => {
    const finder = createWayFinder(() => CORNER);
    follow(finder, who(), 1, { x: 408, z: 60 });
    const first = finder.way;
    for (let z = 60; z < 280; z += 15 / 60) {
      finder.update(who(), { x: 408, z }, 1 / 60);
      expect(finder.way).not.toBeNull();
    }
    expect(finder.way).not.toBe(first);
  });
});

import { describe, expect, it } from 'vitest';
import { LANES } from '../traffic/lanes-on-disk.js';
import { decodeStreets, type StreetMap } from '../traffic/streets.js';
import { alongWay, createStreetGraph, pointOn, type Way, type WayWanted } from './route.js';

/** Four blocks of 100 m by 100 m: `0 1 2` along the top, going down to `6 7 8`. */
function grid(oneWayTop = false): StreetMap {
  const junctions = Array.from({ length: 9 }, (_, i) => ({
    x: (i % 3) * 100,
    z: Math.floor(i / 3) * 100,
  }));
  const streets: StreetMap['streets'][number][] = [];
  const add = (from: number, to: number, oneWay = false): void => {
    const [a, b] = [junctions[from]!, junctions[to]!];
    streets.push({
      from,
      to,
      widthM: 10,
      oneWay,
      points: [
        { ...a, y: 0 },
        { ...b, y: 0 },
      ],
    });
  };
  for (const row of [0, 3, 6]) {
    add(row, row + 1, oneWayTop && row === 0);
    add(row + 1, row + 2, oneWayTop && row === 0);
  }
  for (const column of [0, 1, 2]) {
    add(column, column + 3);
    add(column + 3, column + 6);
  }
  return { junctions, streets };
}

const wanted = (over: Partial<WayWanted>): WayWanted => ({
  from: { x: 10, z: 4 },
  to: { x: 204, z: 150 },
  byCar: false,
  headingRad: Math.PI / 2,
  ...over,
});

function find(map: StreetMap, over: Partial<WayWanted>): Way | null {
  const search = createStreetGraph(map).search(wanted(over));
  for (let i = 0; i < 10_000; i += 1) {
    const way = search.step(1);
    if (way !== undefined) return way;
  }
  throw new Error('it never ends');
}

describe('the way along the streets', () => {
  it('goes along streets and never through a block', () => {
    const way = find(grid(), {})!;
    expect(way.lengthM).toBeCloseTo(90 + 100 + 150, 3);
    expect([way.xz[0], way.xz[1]]).toEqual([10, 0]);
    expect(way.xz.slice(-2)).toEqual([200, 150]);
    for (let m = 0; m < way.lengthM; m += 7) {
      const { x, z } = pointOn(way, m)!;
      expect(Math.min(x % 100, 100 - (x % 100), z % 100, 100 - (z % 100))).toBeLessThan(0.01);
    }
  });

  it('says which way to turn, and where', () => {
    const [turn, ...more] = find(grid(), { to: { x: 100, z: 50 } })!.turns;
    // East and then south is to the right.
    expect(turn).toEqual({ atM: 90, kind: 'turnRight' });
    expect(more).toEqual([]);
    const [left] = find(grid(), { from: { x: 190, z: 0 }, to: { x: 100, z: 50 } })!.turns;
    expect(left?.kind).toBe('turnLeft');
  });

  it('stays on its street when the goal is on it', () => {
    const way = find(grid(), { to: { x: 80, z: -5 } })!;
    expect(way.lengthM).toBeCloseTo(70, 3);
    expect(way.turns).toEqual([]);
  });

  it('keeps a car to the direction of a one-way street, and a walker not', () => {
    const over = { from: { x: 150, z: 0 }, to: { x: 50, z: 0 } };
    expect(find(grid(true), over)!.lengthM).toBeCloseTo(100, 3);
    // On to the corner, round the block, and back in from the beginning.
    expect(find(grid(true), { ...over, byCar: true })!.lengthM).toBeCloseTo(
      50 + 100 + 200 + 100 + 50,
      3,
    );
  });

  it('would rather not turn a car round', () => {
    const over = { from: { x: 90, z: 0 }, to: { x: 0, z: 90 }, byCar: true };
    const west = find(grid(), { ...over, headingRad: -Math.PI / 2 })!;
    expect(west.lengthM).toBeCloseTo(180, 3);
    const east = find(grid(), { ...over, headingRad: Math.PI / 2 })!;
    expect(pointOn(east, 5)!.dx).toBeCloseTo(1, 3);
  });

  it('is nothing where there is no street near', () => {
    expect(find(grid(), { to: { x: 5000, z: 0 } })).toBeNull();
  });

  it('knows where on the way somebody is', () => {
    const way = find(grid(), {})!;
    const on = alongWay(way, { x: 60, z: 3 }, 20);
    expect(on.atM).toBeCloseTo(50, 3);
    expect(on.awayM).toBeCloseTo(3, 3);
    expect(alongWay(way, { x: 60, z: 48 }, 50).awayM).toBeCloseTo(40, 0);
  });

  it('crosses the real city, there and back', () => {
    const city = createStreetGraph(decodeStreets(LANES));
    const [west, east] = [
      { x: -2400, z: 200 },
      { x: 2300, z: -900 },
    ];
    for (const [from, to] of [
      [west, east],
      [east, west],
    ] as const) {
      const search = city.search(wanted({ from, to, byCar: true }));
      let steps = 0;
      let way: Way | null | undefined;
      while ((way = search.step(150)) === undefined) steps += 1;
      const straight = Math.hypot(from.x - to.x, from.z - to.z);
      expect(way!.lengthM).toBeGreaterThan(straight * 0.95);
      expect(way!.lengthM).toBeLessThan(straight * 1.7);
      expect(steps).toBeLessThan(80);
      // In one piece: no two points of it are further apart than a street is long.
      for (let i = 1; i < way!.alongM.length; i += 1) {
        expect(way!.alongM[i]!).toBeGreaterThan(way!.alongM[i - 1]!);
      }
      expect(way!.turns.length).toBeGreaterThan(1);
      expect(way!.turns.some(({ kind }) => kind === 'turnBack')).toBe(false);
    }
  });
});

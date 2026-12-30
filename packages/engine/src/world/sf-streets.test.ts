import { describe, expect, it } from 'vitest';

import { drivenWidthM, planStreets, type Street } from './sf-streets.js';
import type { Way, WayKind } from './sf-ways.js';

const way = (
  points: readonly (readonly [number, number])[],
  kind: WayKind = 'street',
  rest: Partial<Way> = {},
): Way => ({
  kind,
  oneWay: false,
  lanes: 0,
  level: 0,
  points: points.map(([x, y]) => ({ x, y })),
  ...rest,
});

/** Four arms of 200 m, in pieces, as the map has them. */
const CROSSROADS = [
  way([
    [-200, 0],
    [-40, 0],
  ]),
  way([
    [-40, 0],
    [0, 0],
    [200, 0],
  ]),
  way([
    [0, -200],
    [0, 0],
  ]),
  way([
    [0, 0],
    [0, 200],
  ]),
];
const across = (y: number, kind?: WayKind, rest?: Partial<Way>): Way =>
  way(
    [
      [0, y],
      [450, y],
    ],
    kind,
    rest,
  );

const isDriven = ({ traffic }: Street): boolean => traffic !== null;

describe('planStreets', () => {
  it('joins loose pieces into streets that run from junction to junction', () => {
    const { streets, corners } = planStreets(CROSSROADS, () => 16);
    expect(streets).toHaveLength(4);
    expect(corners).toHaveLength(4);
    for (const street of streets) {
      expect(street.footpath).toBe(false);
      expect(isDriven(street)).toBe(true);
      const mouths = [street.start, street.end].filter((mouth) => mouth !== null);
      expect(mouths).toHaveLength(1);
      // The street that crosses is as wide, so its kerb is half a width from the middle.
      expect(mouths[0]?.reachM).toBeCloseTo(street.halfM, 5);
      expect(mouths[0]?.turnsLeft).toBe(true);
      expect(mouths[0]?.turnsRight).toBe(true);
    }
  });

  it('gives every street that meets at a junction the same name for it', () => {
    const { streets } = planStreets(CROSSROADS, () => 16);
    const names = streets.flatMap(({ traffic }) =>
      traffic === null ? [] : [traffic.from, traffic.to],
    );
    expect(new Set(names).size).toBe(5);
    expect(
      names.filter((name) => names.filter((other) => other === name).length === 4),
    ).toHaveLength(4);
  });

  it('turns the kerb on one side only where a street ends against another', () => {
    const { streets, corners } = planStreets(CROSSROADS.slice(0, 3), () => 16);
    expect(corners).toHaveLength(2);
    const through = streets.filter((street) => street.points.every((point) => point.y === 0));
    expect(through).toHaveLength(2);
    for (const { start, end } of through) {
      const mouth = start ?? end;
      expect(mouth?.turnsLeft).not.toBe(mouth?.turnsRight);
    }
  });

  it('leaves the end of a narrow strip between two streets square, and turns round a wide one', () => {
    /** Two halves of a street this far apart, and one that ends in both. */
    const divided = (apartM: number): readonly Way[] => [
      way([[0, 0], [0, -200]]),
      way([[0, 0], [0, apartM]]),
      way([[0, apartM], [0, 200]]),
      way([[0, 0], [200, 0]]),
      way([[0, apartM], [200, apartM]]),
    ]; // prettier-ignore
    const wide = planStreets(divided(40), () => 8);
    const narrow = planStreets(divided(12), () => 8);
    const between = (y: number, apartM: number): boolean => y > 0 && y < apartM;
    expect(wide.corners.filter(({ corner }) => between(corner.y, 40))).toHaveLength(2);
    expect(narrow.corners.filter(({ corner }) => between(corner.y, 12))).toHaveLength(0);
    // The corner on the outside of the lower half is as it was.
    expect(narrow.corners.filter(({ corner }) => corner.y < 0)).toHaveLength(1);
  });

  it('takes the word of the map for what is a street, and not the room round it', () => {
    for (const room of [4, 7, 40]) {
      expect(planStreets([across(0)], () => room).streets.filter(isDriven)).toHaveLength(1);
      const [path] = planStreets([across(0, 'path')], () => room).streets;
      expect(path?.footpath).toBe(true);
      expect(path?.traffic).toBeNull();
    }
  });

  it('keeps traffic out of the back ways', () => {
    const main = way([
      [0, -200],
      [0, 0],
      [0, 200],
    ]);
    const { streets } = planStreets([main, across(0, 'service')], () => 16);
    const [alley] = streets.filter((street) => !isDriven(street));
    expect(alley?.footpath).toBe(false);
    expect(alley?.halfM).toBeLessThan(streets.find(isDriven)!.halfM);
  });

  it('keeps the direction of a one way street', () => {
    const [street] = planStreets([across(0, 'street', { oneWay: true })], () => 16).streets;
    expect(street?.oneWay).toBe(true);
    expect(street!.points[0]!.x).toBeLessThan(street!.points[street!.points.length - 1]!.x);
  });

  it('makes a street with more lanes wider', () => {
    const halfM = (lanes: number): number =>
      planStreets([across(0, 'avenue', { lanes })], () => 30).streets[0]!.halfM;
    expect(halfM(4)).toBeGreaterThan(halfM(2));
  });

  it('keeps the stairs that go on from the end of a street, but not a pavement beside it', () => {
    const beside = (kind: WayKind): readonly Street[] =>
      planStreets(
        [
          way([
            [-400, 0],
            [100, 0],
          ]),
          way([
            [160, -300],
            [160, 300],
          ]),
          way(
            [
              [10, 5],
              [100, 5],
              [148, 2],
            ],
            kind,
          ),
        ],
        () => 20,
      ).streets.filter(({ footpath }) => footpath);
    expect(beside('path')).toEqual([]);
    const [stairs, ...others] = beside('steps');
    expect(others).toEqual([]);
    expect(stairs).toMatchObject({ stairs: true, traffic: null, pavementM: 0 });
    // From past the end of the street, as far as the pavement of the next.
    expect(stairs!.points[0]!.x).toBeGreaterThan(95);
    expect(stairs!.points.at(-1)!.x).toBeGreaterThan(140);
  });

  it('leaves out a tunnel, which has nowhere to be drawn', () => {
    expect(planStreets([across(0, 'street', { level: -1 })], () => 16).streets).toHaveLength(0);
  });
});

describe('drivenWidthM', () => {
  it('leaves room to park where there is any, and never less than there is to drive on', () => {
    let before = 0;
    for (let halfM = 2.6; halfM <= 8.5; halfM += 0.1) {
      const width = drivenWidthM({ halfM });
      expect(width).toBeLessThanOrEqual(halfM * 2);
      expect(width).toBeGreaterThanOrEqual(before);
      before = width;
    }
    expect(drivenWidthM({ halfM: 8.5 })).toBeLessThan(17);
  });
});

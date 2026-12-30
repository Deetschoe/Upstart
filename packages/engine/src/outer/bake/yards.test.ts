import { describe, expect, it } from 'vitest';

import { cutLand } from '../../world/sf-cut.js';
import type { Survey } from '../../world/sf-land.js';
import { FORECOURT, LOTS, mapLand, YARDS, type LandMap } from '../../world/sf-land-map.js';
import type { MapPoint, Street } from '../../world/sf-streets.js';
import { BufferAttribute, BufferGeometry } from 'three';
import { layYards, type Plot } from './yards.js';

const SIDE_M = 200;
const survey: Survey = {
  cols: 5,
  rows: 5,
  minX: 0,
  minY: 0,
  stepX: SIDE_M / 4,
  stepY: SIDE_M / 4,
  heights: new Float64Array(25).fill(20),
};
const box = (x: number, y: number, wide: number, tall: number): MapPoint[] => [
  { x, y },
  { x: x + wide, y },
  { x: x + wide, y: y + tall },
  { x, y: y + tall },
];
const street = (from: MapPoint, to: MapPoint, more: Partial<Street> = {}): Street => ({
  points: [from, to],
  halfM: 6,
  pavementM: 4,
  footpath: false,
  oneWay: false,
  traffic: null,
  start: null,
  end: null,
  ...more,
});
/** Streets along y = 20 and y = 100, with their pavements up to 30 and down to 90. */
const STREETS = [
  street({ x: 0, y: 20 }, { x: SIDE_M, y: 20 }),
  street({ x: 0, y: 100 }, { x: SIDE_M, y: 100 }),
];
/** Two rows of houses back to back, with a passage a metre wide after every one. */
const HOUSES: readonly Plot[] = Array.from({ length: 12 }, (_, n) => [
  { use: 'home' as const, rings: [box(20 + n * 10, 31, 9, 15)] },
  { use: 'home' as const, rings: [box(20 + n * 10, 74, 9, 15)] },
]).flat();

const regionAt = (map: LandMap, x: number, y: number): readonly [string | null, number] => {
  const { kind, detail } = map.regions[map.cells[map.cellAt(x, y)]!]!;
  return [kind, detail];
};
const laid = (
  plots: readonly Plot[],
  streets = STREETS,
): { map: LandMap; fences: LandMap['fences'] } => {
  const map = mapLand(survey, [], 1);
  return { map, fences: layYards(map, streets, plots, () => 'grass') };
};
const PAVED = ['paving', FORECOURT];
const GARDEN = [null, YARDS];

describe('layYards', () => {
  it('paves from the kerb to the doors and has gardens behind them', () => {
    const { map } = laid(HOUSES);
    for (let x = 22; x < 135; x += 1.7) {
      // Between the pavement and the front, in front of a passage as of a house.
      expect(regionAt(map, x, 30.5)).toEqual(PAVED);
      expect(regionAt(map, x, 89.5)).toEqual(PAVED);
      expect(regionAt(map, x, 60)).toEqual(GARDEN);
    }
  });

  it('shuts a passage with a fence, and puts none where a house stands', () => {
    const { map, fences } = laid(HOUSES);
    const ground = new BufferGeometry();
    ground.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([0, 0, 20, 1, 0, 20, 0, 1, 20, 0, 0, -9]), 3),
    );
    ground.setAttribute(
      'normal',
      new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3),
    );
    ground.setIndex([0, 1, 2]);
    const cut = cutLand(ground, survey, { ...map, fences }, 1);
    const position = cut.getAttribute('position');
    const tops: MapPoint[] = [];
    for (let at = 0; at < position.count; at += 1) {
      if (position.getZ(at) > 21) tops.push({ x: position.getX(at), y: position.getY(at) });
    }
    const inPassage = tops.filter(({ y }) => y > 29 && y < 35);
    expect(inPassage.length).toBeGreaterThan(20);
    for (const { x } of inPassage.filter(({ x: at }) => at > 30 && at < 138)) {
      // A passage runs from 9 to 10 m past the start of each house. Either end may be in a wall.
      const past = (x - 20) % 10;
      expect(past < 1.6 || past > 7.4).toBe(true);
    }
  });

  it('has no gardens among sheds, and turf on a hillside', () => {
    const sheds = HOUSES.map(({ rings }) => ({ use: 'shed' as const, rings }));
    expect(regionAt(laid(sheds).map, 80, 60)).toEqual([null, LOTS]);
    expect(regionAt(laid([]).map, 80, 60)).toEqual(['grass', 0]);
  });

  it('paves the gap between the two halves of a street, and beside an alley', () => {
    const halves = [
      street({ x: 0, y: 20 }, { x: SIDE_M, y: 20 }),
      street({ x: 0, y: 46 }, { x: SIDE_M, y: 46 }),
      street({ x: 100, y: 56 }, { x: 100, y: 190 }, { halfM: 2, pavementM: 0 }),
    ];
    const { map } = laid([], halves);
    expect(regionAt(map, 80, 33)).toEqual(PAVED);
    expect(regionAt(map, 102.4, 150)).toEqual(PAVED);
    expect(regionAt(map, 106, 150)).toEqual(['grass', 0]);
  });

  describe('at the end of a street that stops short of the next', () => {
    // The hill is too steep between the end at y = 58 and the pavement at y = 90.
    const start = { reachM: 7, turnsLeft: true, turnsRight: true, overrunM: 0 };
    const dead = street({ x: 100, y: 30 }, { x: 100, y: 58 }, { start, end: null });
    const beside: readonly Plot[] = [66, 76, 115, 125].map((x) => ({
      use: 'home' as const,
      rings: [box(x, 74, 9, 15)],
    }));

    it('leaves the hillside open, and fences the gardens beside it only', () => {
      const { map, fences } = laid(beside, [...STREETS, dead]);
      for (let y = 70; y < 87; y += 1.3) {
        expect(regionAt(map, 100, y)).toEqual(['grass', 0]);
      }
      const label = (x: number, y: number): number => map.cells[map.cellAt(x, y)]!;
      expect(fences!.between(label(100, 80), 0)).toBe(false);
      expect(regionAt(map, 80, 68)).toEqual(GARDEN);
    });

    it('has gardens there if a house stands in the way', () => {
      const { map } = laid(
        [...beside, { use: 'home' as const, rings: [box(88, 74, 24, 15)] }],
        [...STREETS, dead],
      );
      expect(regionAt(map, 100, 71)).toEqual(GARDEN);
    });
  });
});

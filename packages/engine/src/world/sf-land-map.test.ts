import { describe, expect, it } from 'vitest';

import { frameOf, homeOf, mapLand } from './sf-land-map.js';
import type { LandShape } from './sf-land-use.js';
import type { Survey } from './sf-land.js';
import type { MapPoint } from './sf-streets.js';

const survey: Survey = {
  cols: 5,
  rows: 5,
  minX: 0,
  minY: 0,
  stepX: 25,
  stepY: 25,
  heights: new Float64Array(25).fill(2),
};
const box = (x: number, y: number, wide: number, tall: number): MapPoint[] => [
  { x, y },
  { x: x + wide, y },
  { x: x + wide, y: y + tall },
  { x, y: y + tall },
];
const shape = (kind: LandShape['kind'], ring: MapPoint[], detail = 0): LandShape => ({
  kind,
  detail,
  rings: [ring],
});
const kindAt = (map: ReturnType<typeof mapLand>, x: number, y: number): string | null => {
  const col = Math.floor((x / 100) * map.width);
  const row = Math.floor((y / 100) * map.height);
  return map.regions[map.cells[row * map.width + col]!]!.kind;
};

describe('mapLand', () => {
  const water = shape('water', box(50, 0, 50, 100));

  it('paints in order, and has a pier only where there is water', () => {
    const map = mapLand(
      survey,
      [shape('grass', box(10, 10, 20, 20)), water, shape('pier', box(40, 40, 30, 10))],
      1,
    );
    expect(kindAt(map, 20, 20)).toBe('grass');
    expect(kindAt(map, 5, 5)).toBeNull();
    expect(kindAt(map, 45, 45)).toBeNull();
    expect(kindAt(map, 60, 45)).toBe('pier');
    expect(map.isSea(60, 45)).toBe(false);
    expect(map.isSea(60, 80)).toBe(true);
    // Off the map there is nothing to be sure of.
    expect(map.isSea(-5, 5)).toBe(false);
  });

  it('paves the holes of a plaza, but for those something is known of', () => {
    const plaza: LandShape = {
      kind: 'paving',
      detail: 0,
      rings: [box(10, 10, 60, 60), box(20, 20, 12, 12), box(45, 45, 12, 12)],
    };
    const map = mapLand(survey, [plaza, shape('grass', box(45, 45, 12, 12))], 1);
    expect(kindAt(map, 26, 26)).toBe('paving');
    expect(kindAt(map, 51, 51)).toBe('grass');
    expect(kindAt(map, 80, 80)).toBeNull();
  });

  it('leaves out what is too small to be seen', () => {
    const map = mapLand(survey, [shape('grass', box(10, 10, 3, 3))], 1);
    expect(kindAt(map, 11.5, 11.5)).toBeNull();
  });

  it('carries a street over the water', () => {
    const map = mapLand(survey, [water], 1);
    map.bridge(
      [
        { x: 40, y: 50 },
        { x: 90, y: 50 },
      ],
      4,
    );
    expect(map.isSea(80, 52)).toBe(false);
    expect(map.isSea(80, 58)).toBe(true);
    expect(kindAt(map, 45, 50)).toBeNull();
  });
});

describe('where the lines of a pitch go', () => {
  it('finds the box of a court that stands askew, long side first', () => {
    const [cos, sin] = [Math.cos(0.5), Math.sin(0.5)];
    const court = box(0, 0, 11, 24).map(({ x, y }) => ({
      x: x * cos - y * sin,
      y: x * sin + y * cos,
    }));
    const frame = frameOf(court)!;
    expect(frame.longM).toBeCloseTo(24);
    expect(frame.wideM).toBeCloseTo(11);
    expect(Math.abs(frame.ux * -sin + frame.uy * cos)).toBeCloseTo(1);
  });

  it('finds home, though the map has rounded it off', () => {
    const field = [
      { x: 0, y: 2 },
      { x: 0.6, y: 0.6 },
      { x: 2, y: 0 },
      { x: 90, y: 0 },
      { x: 85, y: 60 },
      { x: 60, y: 85 },
      { x: 0, y: 90 },
    ];
    const home = homeOf(field)!;
    expect(Math.hypot(home.x, home.y)).toBeLessThan(3);
    // First base is on the right of whoever looks out from home.
    expect(home.ux).toBeGreaterThan(0.95);
    expect(homeOf(box(0, 0, 20, 20))).toBeNull();
  });
});

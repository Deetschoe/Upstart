import { describe, expect, it } from 'vitest';

import type { LandShape } from '../../world/sf-land-use.js';
import type { Footprint } from '../bake/houses.js';
import { AREAS, isInside, withAreas, type OpenData } from './index.js';

const [OFFSET_X, OFFSET_Z] = [300, -200];

const house = (use: Footprint['use'], x: number, z: number): Footprint => ({
  use,
  heightM: 6,
  rings: [],
  centre: { x, z },
  square: '',
});
const pond: LandShape = { kind: 'water', detail: 0, rings: [] };
const asked = (houses: readonly Footprint[]): OpenData =>
  withAreas({
    survey: {
      cols: 1,
      rows: 1,
      minX: 0,
      minY: 0,
      stepX: 1,
      stepY: 1,
      heights: new Float64Array(1),
    },
    houses,
    shapes: [pond],
    ways: [],
    placement: { horizontalScale: 1, offsetX: OFFSET_X, offsetY: 0, offsetZ: OFFSET_Z },
  });

describe('what an area asks of the open data', () => {
  it('makes sheds of the homes on the fishing quay, and of nothing else', () => {
    const uses = asked([
      house('home', 60, -3290),
      house('shop', 60, -3290),
      house('home', 60, -3100),
    ]).houses.map(({ use }) => use);
    expect(uses).toEqual(['shed', 'shop', 'home']);
  });

  it('lays its ground where it said, under what the map knows of', () => {
    const { shapes } = asked([]);
    expect(shapes.at(-1)).toBe(pond);
    const cars = shapes.find(({ kind }) => kind === 'parking')!;
    const inGame = cars.rings[0]!.map(({ x, y }) => [x + OFFSET_X, OFFSET_Z - y] as const);
    expect(isInside(inGame, 690, -3250)).toBe(true);
    expect(AREAS['pier']!.ground.length).toBeGreaterThan(0);
  });
});

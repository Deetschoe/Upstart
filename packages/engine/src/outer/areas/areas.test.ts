import { describe, expect, it } from 'vitest';

import { eastAt, placeAt } from '../../bridge/bridge-plan.js';
import type { LandShape } from '../../world/sf-land-use.js';
import type { Way } from '../../world/sf-ways.js';
import type { Footprint } from '../bake/houses.js';
import { AREAS, isAtArea, isInside, withAreas, type OpenData } from './index.js';
import { AREA_PLACES } from './places.js';

/** A way along the road of the bridge, whose tar is laid by the bridge itself. */
function wayAlong(from: number, to: number): Way {
  const points = Array.from({ length: 30 }, (_, n) => {
    const [x, z] = placeAt(from + ((to - from) * n) / 29, 0);
    return { x, y: -z };
  });
  return { points } as unknown as Way;
}

const waysLeftOf = (way: Way): readonly Way[] =>
  withAreas({
    survey: { cols: 1, minX: 0, minY: 0, stepX: 1, stepY: 1, heights: new Float32Array(1) },
    houses: [],
    shapes: [],
    ways: [way],
    placement: { offsetX: 0, offsetZ: 0, horizontalScale: 1 },
  } as unknown as OpenData).ways;

describe('a street that comes to a place built by hand', () => {
  it('ends at the line, whichever way round it is drawn', () => {
    for (const [from, to] of [
      [-1000, -700],
      [-700, -1000],
    ] as const) {
      const [left, ...more] = waysLeftOf(wayAlong(from, to));
      expect(more).toEqual([]);
      const [x, z] = placeAt(-700, 0);
      for (const end of [left?.points[0], left?.points.at(-1)]) {
        expect(Math.hypot((end?.x ?? x) - x, -(end?.y ?? -z) - z)).toBeGreaterThan(100);
      }
    }
  });

  it('comes right up to the line, and counts as having got somewhere', () => {
    const across = Array.from({ length: 9 }, (_, n) => {
      const [x, z] = placeAt(-818, 100 - n * 11);
      return { x, y: -z };
    });
    const end = waysLeftOf({ points: across } as unknown as Way)[0]?.points.at(-1);
    const [x, z] = placeAt(-818, eastAt(-818));
    expect(Math.hypot((end?.x ?? 0) - x, -(end?.y ?? 0) - z)).toBeLessThan(0.6);
    expect(isAtArea(end?.x ?? 0, -(end?.y ?? 0))).toBe(true);
    const [farX, farZ] = placeAt(-818, 60);
    expect(isAtArea(farX, farZ)).toBe(false);
  });

  it('is gone where all of it lies inside, and whole where none of it does', () => {
    expect(waysLeftOf(wayAlong(-800, -500))).toEqual([]);
    const outside = wayAlong(-1000, -900);
    expect(waysLeftOf(outside)[0]).toBe(outside);
  });
});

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
    const areas = Object.values(AREAS).flatMap(({ ground }) => ground);
    // Only what asks for it lies over the map's own words.
    const onTop = areas.filter(({ over }) => over === 'all');
    expect(shapes).toHaveLength(areas.length + 1);
    expect(shapes.at(-1 - onTop.length)).toBe(pond);
    expect(shapes.slice(-onTop.length).map(({ kind }) => kind)).toEqual(
      onTop.map(({ kind }) => kind),
    );
    const cars = shapes.find(({ kind }) => kind === 'parking')!;
    const inGame = cars.rings[0]!.map(({ x, y }) => [x + OFFSET_X, OFFSET_Z - y] as const);
    expect(isInside(inGame, 690, -3250)).toBe(true);
    expect(AREAS['pier']!.ground.length).toBeGreaterThan(0);
  });

  it('gives the map every name an area has, without the outlines', () => {
    expect(AREA_PLACES).toEqual(Object.values(AREAS).flatMap(({ places }) => places));
  });

  it('paints the lines of a game on a schoolyard, over the tar of it', () => {
    const { shapes } = asked([]);
    const courts = shapes.filter(({ kind, detail }) => kind === 'pitch' && detail === 2);
    expect(courts.length).toBeGreaterThan(20);
    const tar = shapes.map(({ kind }) => kind).lastIndexOf('parking');
    expect(shapes.indexOf(courts[0]!)).toBeGreaterThan(tar);
    expect(AREAS['east']!.ground.every(({ within }) => within.length > 2)).toBe(true);
  });

  it('covers a lawn where it asks to, and neither a car park nor the water', () => {
    const plain = (kind: LandShape['kind']): LandShape => ({ kind, detail: 0, rings: [] });
    const known = [plain('grass'), plain('parking'), plain('water')];
    const { shapes } = withAreas({ ...asked([]), shapes: known });
    const [lawn, cars, sea] = known.map((shape) => shapes.indexOf(shape));
    expect(cars! - lawn!).toBeGreaterThan(1);
    expect(shapes[lawn! + 1]?.kind).toBe('paving');
    expect(sea! - cars!).toBe(1);
  });

  it('leaves out a dock whose middle is in a harbour, and no pier beside it', () => {
    const block = (kind: LandShape['kind'], x: number, z: number): LandShape => ({
      kind,
      detail: 0,
      rings: [
        ([[-9, -9], [9, -9], [9, 9], [-9, 9]] as const) // prettier-ignore
          .map(([dx, dz]) => ({ x: x + dx - OFFSET_X, y: OFFSET_Z - z - dz })),
      ],
    });
    const data = asked([]);
    const dock = block('pier', -2234, -3047);
    const lawn = block('grass', -2234, -3047);
    const pier = block('pier', -560, -3500);
    const { shapes } = withAreas({ ...data, shapes: [dock, lawn, pier] });
    expect(shapes).not.toContain(dock);
    expect(shapes).toContain(lawn);
    expect(shapes).toContain(pier);
  });
});

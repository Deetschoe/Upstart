import { describe, expect, it } from 'vitest';

import { PRINT_ASPECT, PRINT_RECTS } from '../character/clothes-layout.js';
import { PRINT_AREAS, type PrintLayer } from '../character/look.js';
import {
  MIN_PRINT_SCALE,
  contains,
  corners,
  cropTo,
  fillArea,
  fillingScale,
  moveTo,
  reorder,
  resizeFrom,
  snapAngle,
  startingScale,
  tidyAngle,
} from './print-geometry.js';

const LAYER: PrintLayer = {
  id: 'a',
  area: 'front',
  kind: 'image',
  imageId: 'pic-1',
  x: 0.5,
  y: 0.5,
  scale: 0.4,
  rotationRad: 0,
};

describe('moving a print', () => {
  it('holds to the middle when near it, and only when asked', () => {
    const near = { x: 0.51, y: 0.2 };
    expect(moveTo(LAYER, near, true)).toEqual({
      layer: { ...LAYER, y: 0.2 },
      snapped: { x: true, y: false },
    });
    expect(moveTo(LAYER, near, false).layer.x).toBe(0.51);
  });

  it('never lets the middle off the shirt', () => {
    const { layer } = moveTo(LAYER, { x: -4, y: 9 }, true);
    expect([layer.x, layer.y]).toEqual([0, 1]);
  });
});

describe('resizing a print', () => {
  it.each([0, 0.7, -2.1])('keeps the far corner still at a turn of %f', (rotationRad) => {
    const layer = { ...LAYER, rotationRad };
    for (const corner of [0, 1, 2, 3] as const) {
      const far = ((corner + 2) % 4) as 0 | 1 | 2 | 3;
      const from = corners(layer, 2);
      const to = {
        x: from[corner].x + (from[corner].x - from[far].x) / 2,
        y: from[corner].y + (from[corner].y - from[far].y) / 2,
      };
      const next = resizeFrom(layer, 2, corner, to);
      expect(next.scale).toBeCloseTo(0.6);
      expect(corners(next, 2)[far].x).toBeCloseTo(from[far].x);
      expect(corners(next, 2)[far].y).toBeCloseTo(from[far].y);
    }
  });

  it('keeps the middle still when asked', () => {
    const corner = { x: 0.8, y: 0.5 + 0.3 * PRINT_ASPECT.front };
    const next = resizeFrom(LAYER, 1, 2, corner, true);
    expect(next).toMatchObject({ x: 0.5, y: 0.5 });
    expect(next.scale).toBeCloseTo(0.6);
  });

  it('stops at the smallest size when dragged through itself', () => {
    expect(resizeFrom(LAYER, 1, 2, { x: -1, y: -1 }).scale).toBe(MIN_PRINT_SCALE);
  });

  it.each(PRINT_AREAS)('covers every corner of the %s whatever the shape', (area) => {
    for (const aspect of [0.4, 0.875, 1, 1.5, 3]) {
      const filled = fillArea({ ...LAYER, area, x: 0.1, rotationRad: 1 }, aspect);
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ] as const) {
        expect(contains(filled, aspect, { x, y }, 1e-9)).toBe(true);
      }
    }
  });

  it('is no larger than filling takes', () => {
    expect(fillingScale(0.5, 'front')).toBe(1);
    expect(fillingScale(2, 'front')).toBeCloseTo(2 / PRINT_ASPECT.front);
    expect(fillingScale(2, 'left-sleeve')).toBe(2);
  });

  it.each(PRINT_AREAS)('starts a print inside the %s', (area) => {
    for (const aspect of [0.2, 1, 5]) {
      const scale = startingScale(aspect, area);
      const [from, , to] = corners({ ...LAYER, area, scale }, aspect);
      expect(from.x).toBeGreaterThan(0.1);
      expect(from.y).toBeGreaterThan(0.1);
      expect(to.y).toBeLessThan(0.9);
    }
  });
});

describe('agreeing with the shirt', () => {
  // The dresser paints into a texture: a middle, a turn, then a rectangle, all in pixels.
  it.each(PRINT_AREAS)('puts the corners where the %s is painted', (area) => {
    const layer = { ...LAYER, area, x: 0.31, y: 0.72, scale: 0.45, rotationRad: 0.6 };
    const aspect = 1.6;
    const panel = PRINT_RECTS[area];
    const [halfWide, halfHigh] = [
      (layer.scale * panel.width) / 2,
      (layer.scale * panel.width) / aspect / 2,
    ];
    const [cos, sin] = [Math.cos(layer.rotationRad), Math.sin(layer.rotationRad)];
    const painted = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([right = 0, down = 0]) => {
      const [x, y] = [right * halfWide, down * halfHigh];
      return [
        layer.x * panel.width + x * cos - y * sin,
        layer.y * panel.height + x * sin + y * cos,
      ];
    });
    corners(layer, aspect).forEach((corner, index) => {
      expect(corner.x * panel.width).toBeCloseTo(painted[index]?.[0] ?? NaN);
      expect(corner.y * panel.height).toBeCloseTo(painted[index]?.[1] ?? NaN);
    });
  });
});

describe('cropTo', () => {
  it.each([0, 0.8, -2])('leaves what is left where it was at a turn of %f', (rotationRad) => {
    const layer = { ...LAYER, rotationRad };
    const aspect = 1.5;
    // The bottom right quarter: its far corner is the old one, its near corner the old middle.
    const box = { x: 0.5, y: 0.5, width: 0.5, height: 0.5 };
    const [near, , far] = corners(cropTo(layer, aspect, box), aspect);
    const before = corners(layer, aspect)[2];
    expect(far.x).toBeCloseTo(before.x);
    expect(far.y).toBeCloseTo(before.y);
    expect(near.x).toBeCloseTo(0.5);
    expect(near.y).toBeCloseTo(0.5);
  });
});

describe('turning a print', () => {
  it('settles near an eighth of a turn, and in steps when asked', () => {
    expect(snapAngle(Math.PI / 4 + 0.05, false)).toBeCloseTo(Math.PI / 4);
    expect(snapAngle(0.3, false)).toBeCloseTo(0.3);
    expect(snapAngle(0.3, true)).toBeCloseTo(Math.PI / 12);
  });

  it('stores ten turns as none', () => {
    expect(tidyAngle(Math.PI * 20)).toBe(0);
    expect(tidyAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2);
  });

  it('hits a turned print where it is, not where it was', () => {
    const tall = { ...LAYER, rotationRad: Math.PI / 2 };
    expect(contains(tall, 4, { x: 0.5, y: 0.67 })).toBe(true);
    expect(contains(tall, 4, { x: 0.68, y: 0.5 })).toBe(false);
    // The front is taller than wide, so the same length down is a smaller fraction of it.
    expect(contains(tall, 4, { x: 0.5, y: 0.695 })).toBe(false);
    expect(contains({ ...tall, area: 'left-sleeve' }, 4, { x: 0.5, y: 0.695 })).toBe(true);
  });
});

describe('reorder', () => {
  const ids = (prints: readonly PrintLayer[]): string => prints.map(({ id }) => id).join('');
  const prints = [LAYER, { ...LAYER, id: 'b', area: 'back' as const }, { ...LAYER, id: 'c' }];

  it('steps past layers on other sides', () => {
    expect(ids(reorder(prints, 'a', 1))).toBe('cba');
    expect(ids(reorder(prints, 'c', -1))).toBe('cba');
  });

  it('changes nothing at the ends', () => {
    expect(reorder(prints, 'c', 1)).toBe(prints);
    expect(reorder(prints, 'b', 1)).toBe(prints);
    expect(reorder(prints, 'nobody', 1)).toBe(prints);
  });
});

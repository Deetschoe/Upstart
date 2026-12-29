import { BoxGeometry, Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { SF_CELL_M } from './sf-heightfield.js';
import { gridFrame, openWater } from './sf-source.js';
import type { Way } from './sf-ways.js';

const bridge = (toX: number, kind: Way['kind'] = 'avenue', level = 1): Way => ({
  kind,
  level,
  oneWay: false,
  lanes: 2,
  points: [
    { x: -2, y: 0 },
    { x: toX, y: 0 },
  ],
});
/** A creek from x = 0 to 100. */
const isCreek = (x: number): boolean => x > 0 && x < 100;

describe('openWater', () => {
  it('does not count what is under a bridge from shore to shore', () => {
    const isOpen = openWater([bridge(102)], isCreek);
    expect(isOpen(50, 5)).toBe(false);
    expect(isOpen(50, 60)).toBe(true);
    expect(isOpen(-10, 60)).toBe(false);
  });

  it.each([
    ['a bridge that ends out in the water', bridge(50)],
    ['a footbridge', bridge(102, 'path')],
    ['a street that is not a bridge', bridge(102, 'avenue', 0)],
  ])('counts what is under %s', (_, way) => {
    expect(openWater([way], isCreek)(50, 5)).toBe(true);
  });
});

describe('gridFrame', () => {
  const cityFrom = (x: number, z: number): Object3D => {
    const root = new Object3D();
    const block = new Mesh(new BoxGeometry(100, 10, 100));
    block.position.set(x + 50, 5, z + 50);
    root.add(block);
    root.updateMatrixWorld(true);
    return root;
  };

  it('covers a house that hangs over the edge without moving a cell of the city', () => {
    const own = gridFrame(cityFrom(-3042, -2971)).min;
    const hung = gridFrame(cityFrom(-3094.3, -2990.7)).min;
    expect(hung.x).toBeLessThanOrEqual(-3094.3);
    expect(hung.z).toBeLessThanOrEqual(-2990.7);
    for (const by of [own.x - hung.x, own.z - hung.z]) {
      expect(by / SF_CELL_M).toBeCloseTo(Math.round(by / SF_CELL_M), 6);
    }
  });
});

import { describe, expect, it } from 'vitest';

import { edgePush } from './map-hand.js';

describe('a pointer at the edge of the map', () => {
  it('moves nothing from the middle, nor from where the buttons begin', () => {
    expect(edgePush({ x: 400, y: 300 }, 800, 600)).toEqual({ x: 0, z: 0 });
    expect(edgePush({ x: 60, y: 540 }, 800, 600)).toEqual({ x: 0, z: 0 });
  });

  it('pushes the way it points, harder towards the very edge', () => {
    expect(edgePush({ x: 0, y: 300 }, 800, 600)).toEqual({ x: -1, z: 0 });
    expect(edgePush({ x: 800, y: 600 }, 800, 600)).toEqual({ x: 1, z: 1 });
    const near = edgePush({ x: 790, y: 300 }, 800, 600).x;
    const less = edgePush({ x: 770, y: 300 }, 800, 600).x;
    expect(near).toBeGreaterThan(less);
    expect(less).toBeGreaterThan(0);
    expect(less).toBeLessThan(0.2);
  });
});

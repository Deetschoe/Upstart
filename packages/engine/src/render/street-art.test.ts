import { describe, expect, it } from 'vitest';

import { KEPT_DOOR_UNIFORM, keepDoorsClean, STREET_ART_GLSL } from './street-art.js';

describe('street art', () => {
  it('has no loop, which a wall shader pays for on every pixel of the city', () => {
    expect(STREET_ART_GLSL).not.toMatch(/\b(for|while)\s*\(/);
    const open = STREET_ART_GLSL.split('{').length;
    expect(STREET_ART_GLSL.split('}').length).toBe(open);
  });

  it('keeps off the four doors that are nearest, and off none that are far away', () => {
    const doors = [900, 10, 60, 30, 20, 40].map((x) => ({ x, z: 0 }));
    keepDoorsClean(doors, 0, 0);
    expect(KEPT_DOOR_UNIFORM.value.map(({ x, w }) => [x, w])).toEqual([
      [10, 1], [20, 1], [30, 1], [40, 1],
    ]); // prettier-ignore
    keepDoorsClean([{ x: 900, z: 0 }], 0, 0);
    expect(KEPT_DOOR_UNIFORM.value.every(({ w }) => w === 0)).toBe(true);
  });
});

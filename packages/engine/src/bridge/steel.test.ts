import { describe, expect, it } from 'vitest';

import { Steel } from './steel.js';

describe('steel at night', () => {
  it('adds the glow to what is lit, and to nothing else, and takes it back by day', () => {
    const steel = new Steel();
    steel.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], 0xff0000);
    steel.tri([0, 0, 1], [1, 0, 1], [0, 1, 1], 0x00ff00, 0.5);
    const { geometry, light } = steel.build();
    const paint = geometry.getAttribute('color').array;
    const day = [...paint];
    light(1);
    expect([...paint].slice(0, 9)).toEqual(day.slice(0, 9));
    expect(paint[10]).toBeCloseTo(1.5);
    light(0);
    expect([...paint]).toEqual(day);
  });
});

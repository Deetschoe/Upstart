import { describe, expect, it } from 'vitest';

import type { Street } from '../../world/sf-streets.js';
import { withoutStrays } from './plan.js';

const path = (...points: readonly (readonly [number, number])[]): Street => ({
  points: points.map(([x, y]) => ({ x, y })),
  halfM: 1.2,
  pavementM: 0,
  footpath: true,
  oneWay: false,
  traffic: null,
  start: null,
  end: null,
});
const street = (...points: readonly (readonly [number, number])[]): Street => ({
  ...path(...points),
  halfM: 5,
  pavementM: 3,
  footpath: false,
});
const nowhere = (): boolean => false;

describe('the paths that are laid', () => {
  it('keep a trail the map draws in pieces, though neither end of it meets a street', () => {
    const trail = [
      path([0, 0], [0, 70]),
      path([0, 70], [30, 100]),
      path([30, 100], [90, 100], [90, 130]),
    ];
    expect(withoutStrays(trail, nowhere)).toEqual(trail);
  });

  it('lose what leads nowhere, and what only led to that', () => {
    const stub = [path([0, 0], [0, 30]), path([0, 30], [0, 60])];
    expect(withoutStrays(stub, nowhere)).toEqual([]);
  });

  it('do not count a street or a fork as part of a stub', () => {
    const road = street([-200, 0], [200, 0]);
    const stub = path([0, 9], [0, 60]);
    expect(withoutStrays([road, stub], nowhere)).toEqual([road]);
    const long = path([-200, 0], [200, 0]);
    const stray = path([0, 2], [0, 60]);
    expect(withoutStrays([long, stray], nowhere)).toEqual([long]);
  });

  it('keep a path from one street to another, however short', () => {
    const streets = [street([-50, 0], [50, 0]), street([-50, 40], [50, 40]), path([0, 8], [0, 32])];
    expect(withoutStrays(streets, nowhere)).toEqual(streets);
  });
});

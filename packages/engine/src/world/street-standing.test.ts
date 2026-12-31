import { afterEach, describe, expect, it } from 'vitest';

import type { SfFurniture } from './sf-furniture.js';
import {
  isAway,
  isDown,
  putBack,
  reportFurniture,
  standingVersion,
  takeAway,
} from './street-standing.js';

describe('what still stands', () => {
  afterEach(() => reportFurniture(null));

  it('knows shaking from knocked over', () => {
    takeAway(3, true);
    expect([isAway(3), isDown(3)]).toEqual([true, false]);
    takeAway(3);
    expect([isAway(3), isDown(3)]).toEqual([true, true]);
    putBack(3);
    expect([isAway(3), isDown(3)]).toEqual([false, false]);
  });

  it('says that something changed, and only then', () => {
    const before = standingVersion();
    putBack(5);
    expect(standingVersion()).toBe(before);
    takeAway(5);
    const after = standingVersion();
    expect(after).toBeGreaterThan(before);
    takeAway(5);
    expect(standingVersion()).toBe(after);
  });

  it('starts over with new furniture', () => {
    takeAway(1);
    reportFurniture(null);
    expect(isAway(1)).toBe(false);
  });

  it('leaves out what a newer place was built over, in every list it is told', () => {
    const at = (x: number[], z: number[]): SfFurniture => ({
      ...{ squareM: 64, minX: 0, minZ: 0, cols: 1, rows: 1, first: new Uint32Array(2) },
      ...{ x: new Float32Array(x), y: new Float32Array(x.length), z: new Float32Array(z) },
      headingRad: new Float32Array(x.length),
    });
    reportFurniture(at([0, 1475.25], [0, -1808]));
    expect([isDown(0), isDown(1)]).toEqual([false, true]);
    reportFurniture(at([1475.25, 0, 1475.25], [-1808, 0, -1800]));
    expect([isDown(0), isDown(1), isDown(2)]).toEqual([true, false, false]);
  });
});

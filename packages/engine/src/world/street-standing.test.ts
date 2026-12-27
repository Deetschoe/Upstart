import { afterEach, describe, expect, it } from 'vitest';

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
});

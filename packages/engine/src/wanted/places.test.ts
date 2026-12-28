import { describe, expect, it } from 'vitest';

import { nextBlink } from './stars.js';
import { nearestStation, STATIONS } from './stations.js';
import { crossesStrip, STRIP_HALF_M } from './strip.js';

describe('the station somebody wakes at', () => {
  it('is the nearest, from wherever they were', () => {
    for (const station of STATIONS) {
      expect(nearestStation(station.x + 40, station.z - 30)).toBe(station);
    }
    expect(nearestStation(9000, 9000).name).toBe('Southern Station');
  });
});

describe('the spikes', () => {
  const across = (from: number, to: number, at: number, halfWidthM = 0.9): boolean =>
    crossesStrip({ along: from, across: at }, { along: to, across: at }, halfWidthM);

  it('are felt from either side, however fast', () => {
    expect(across(-0.2, 0.3, 0)).toBe(true);
    expect(across(14, -11, 1)).toBe(true);
  });

  it('are not felt before, after, or on the pavement', () => {
    expect(across(-3, -1, 0)).toBe(false);
    expect(across(1, 3, 0)).toBe(false);
    expect(across(-1, 1, STRIP_HALF_M + 1)).toBe(false);
  });
});

describe('the blinking', () => {
  it('is quicker the nearer they are to giving up', () => {
    const blinks = (share: number): number => {
      let at = 0;
      let count = 0;
      for (let i = 0; i < 600; i += 1) {
        const next = nextBlink(at, share, 1 / 60);
        if (next < at) count += 1;
        at = next;
      }
      return count;
    };
    expect(blinks(0)).toBeGreaterThanOrEqual(8);
    expect(blinks(1)).toBeGreaterThan(blinks(0) * 2);
  });
});

import { describe, expect, it } from 'vitest';

import { isOffStreets, isRampAt, levelAsked, onStreet } from './aloft.js';
import { bayLanding } from './bay-landing.js';
import { lookoutAt } from './lookout.js';
import { BAY, ROADS, depthOf } from './plan.js';

describe('onStreet', () => {
  it('asks for the street under a deck, and leaves everything else of the host as it is', () => {
    let asked: (number | null)[] = [];
    const ask = (_x: number, _z: number): number => {
      asked.push(levelAsked());
      return 4;
    };
    const host = {
      name: 'world',
      groundAt: ask,
      streetAt: ask,
      get now() {
        return this.name;
      },
    };
    const street = onStreet<typeof host & { wheelAt?(x: number, z: number): number }>(host);
    expect(street.groundAt(1, 2) + street.streetAt(1, 2) + street.wheelAt!(1, 2)).toBe(12);
    expect(asked).toEqual([-Infinity, -Infinity, -Infinity]);
    asked = [];
    host.groundAt(1, 2);
    expect(asked).toEqual([null]);
    host.name = 'later';
    expect(street.now).toBe('later');
  });
});

describe('isRampAt', () => {
  it('keeps people off every ramp as long as they would hit their heads under it', () => {
    let low = 0;
    for (const { stations } of ROADS) {
      for (const at of stations) {
        if (at.left + at.right < 3 || at.y - depthOf(at) - at.ground > 2) continue;
        low += 1;
        expect(isRampAt(at.x, at.z)).toBe(true);
      }
    }
    expect(low).toBeGreaterThan(40);
  });

  it('lets them walk under the skyway and beside it', () => {
    expect(isRampAt(1459, 170)).toBe(false);
    expect(isRampAt(1690, 376)).toBe(false);
  });
});

describe('isOffStreets', () => {
  it('holds on the decks, all the way round the loop and on the lookout', () => {
    for (const { stations } of [BAY.out, BAY.loop, BAY.back]) {
      const at = stations[Math.floor(stations.length / 2)]!;
      expect(isOffStreets(at.x, at.y, at.z)).toBe(true);
    }
    const lookout = bayLanding(4900, -3500, () => false)!;
    expect(isOffStreets(lookout.x, lookoutAt(lookout.x, lookout.z), lookout.z)).toBe(true);
  });

  it('does not hold in the street, not even under the skyway', () => {
    expect(isOffStreets(0, 4, 0)).toBe(false);
    expect(isOffStreets(1690, 4, 376)).toBe(false);
  });
});

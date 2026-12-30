import { describe, expect, it } from 'vitest';

import { NODE, layCutting, roadY } from './ground.js';
import {
  FOOT_S,
  LAID,
  ROAD,
  STATIONS,
  WAY,
  between,
  endsOf,
  floorAt,
  onFreeway,
  onWay,
  placeAt,
  type Floor,
} from './plan.js';

/** About what the city has under all of this. */
const CITY = [[1640, 27.4], [1740, 32], [1786, 34], [1830, 36.4], [2130, 36.6]] as const; // prettier-ignore
const hill = (x: number, z: number): number =>
  between(CITY, z) + Math.max(-3, Math.min(6, (x - 1180) * 0.05));
const cutting = layCutting(hill);

describe('the ground in the cutting', () => {
  it('meets the city at both lines beside it', () => {
    for (let i = LAID.from; i < LAID.to; i += 1) {
      const [ax, az, bx, bz] = endsOf(i);
      for (const [x, z] of [
        [ax, az],
        [bx, bz],
      ] as const) {
        // prettier-ignore
        expect(Math.abs((cutting.heightAt(x, z) ?? hill(x, z)) - hill(x, z))).toBeLessThan(0.05);
      }
    }
  });

  it('is the road in the middle, and one can walk along it without a step', () => {
    for (let i = LAID.from + 1; i < LAID.to; i += 1) {
      const { x, z } = STATIONS[i] ?? { x: 0, z: 0 };
      const here = cutting.heightAt(x, z);
      const next = STATIONS[i + 1] ?? { x, z };
      if (here === null) throw new Error('a hole in the road');
      if (z > 1790 && z < 2095) expect(here).toBeCloseTo(roadY(z, 0), 1);
      expect(Math.abs(here - (cutting.heightAt(next.x, next.z) ?? here))).toBeLessThan(0.8);
    }
  });

  it('has corners that follow one another', () => {
    for (const { us } of cutting.sections) {
      for (let n = 1; n < us.length; n += 1) expect((us[n] ?? 0) - (us[n - 1] ?? 0)).toBeGreaterThan(0); // prettier-ignore
      expect(Math.abs((us[NODE.road] ?? 0) - ROAD.west)).toBeLessThan(0.8);
    }
  });

  it('is nothing beyond what is laid', () => {
    expect(cutting.heightAt(...placeAt(LAID.from - 2, 0))).toBeNull();
    expect(cutting.heightAt(...placeAt(LAID.to + 2, 0))).toBeNull();
    expect(cutting.heightAt(0, 0)).toBeNull();
  });
});

describe('the freeway', () => {
  it('is known as one before anything is laid, and ends where the banks begin', () => {
    expect(onFreeway(...placeAt(56, 0))).toBe(true);
    expect(onFreeway(...placeAt(40, -17))).toBe(true);
    expect(onFreeway(...placeAt(56, 24))).toBe(false);
    expect(onFreeway(...placeAt(56, -25))).toBe(false);
    expect(onFreeway(0, 0)).toBe(false);
  });
});

describe('the way over the freeway', () => {
  const floor: Floor = { s: 0, off: 0, y: 0 };
  it('climbs without a step and is high enough over the cars', () => {
    let before: number | null = null;
    for (let s = FOOT_S + 0.2; s < WAY.length - 1.2; s += 0.5) {
      const { x, y, z } = onWay(s);
      const at = floorAt(x, z, y, floor);
      if (at === null) throw new Error(`no floor at ${String(s)}`);
      if (before !== null) expect(Math.abs(at.y - before)).toBeLessThan(0.14);
      before = at.y;
      if (s > 76 && s < 108) expect(at.y - (cutting.heightAt(x, z) ?? 0)).toBeGreaterThan(5);
    }
  });
});

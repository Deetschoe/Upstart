import { describe, expect, it } from 'vitest';

import { buildFlat } from './flat.js';
import { lidsAt, lyingAt } from './falling-asleep.js';
import { FLAT_SIZE } from './plan.js';
import { buildStairs, FLAT_DOOR, isStairAir, STAIRS_IN, stairFloorAt, TOP_M } from './stairs.js';
import { hourOf, type Hour } from './view.js';

const ORIGIN = Object.freeze({ x: 0, y: -120, z: 0 });
const HOURS: readonly Hour[] = ['morning', 'day', 'dusk', 'night'];
const triangles = (geometry: {
  getIndex(): { count: number } | null;
  getAttribute(name: string): { count: number };
}): number => (geometry.getIndex()?.count ?? geometry.getAttribute('position').count) / 3;

describe('the stairs', () => {
  it('lead from the street door to the third floor without a step that is too high', () => {
    // Up one side, across the landing and back on the other, as one walks it.
    let y = 0;
    const far = 7.4;
    const walk = (x: number, z: number): void => {
      const next = stairFloorAt(x, z, y);
      if (next === null) throw new Error(`No floor at ${String(x)}, ${String(z)}.`);
      expect(Math.abs(next - y)).toBeLessThan(0.3);
      y = next;
    };
    for (let z = STAIRS_IN.z; z < far; z += 0.05) walk(-FLAT_DOOR.x, z);
    expect(y).toBeGreaterThan(TOP_M / 3);
    for (let x = -FLAT_DOOR.x; x < FLAT_DOOR.x; x += 0.05) walk(x, far);
    for (let z = far; z > 0.9; z -= 0.05) walk(FLAT_DOOR.x, z);
    expect(y).toBeCloseTo(TOP_M);
  });

  it('have air over every step and none in the wall', () => {
    expect(isStairAir(-FLAT_DOOR.x, 1.6, 1)).toBe(true);
    expect(isStairAir(9, 1.6, 1)).toBe(false);
  });
});

describe('the flat', () => {
  it('and the stairs stay within what a room may have', () => {
    for (const isNight of [true, false]) {
      expect(triangles(buildStairs(ORIGIN, isNight, () => -120).body)).toBeLessThan(40_000);
    }
    for (const hour of HOURS) {
      const { body, view } = buildFlat('good', ORIGIN, hour);
      expect(triangles(body) + triangles(view)).toBeLessThan(40_000);
    }
  });

  it('has less in it when the rent is not paid', () => {
    const [good, plain, bad] = (['good', 'plain', 'bad'] as const).map((kind) =>
      triangles(buildFlat(kind, ORIGIN, 'day').body),
    );
    expect(good).toBeGreaterThan(plain!);
    expect(plain).toBeGreaterThan(bad!);
    expect(FLAT_SIZE.depth).toBeGreaterThan(6);
  });

  it('has the hour of the city outside', () => {
    expect(hourOf(8 * 60, 0)).toBe('morning');
    expect(hourOf(13 * 60, 0)).toBe('day');
    expect(hourOf(23 * 60, 1)).toBe('night');
    expect(hourOf(19 * 60 + 30, 0.3)).toBe('dusk');
  });
});

describe('falling asleep', () => {
  it('begins and ends with open eyes, and the night is behind closed ones', () => {
    expect(lidsAt(0)).toBe(0);
    expect(lidsAt(3.3)).toBe(1);
    expect(lidsAt(5)).toBe(1);
    expect(lidsAt(8)).toBe(0);
    expect(lyingAt(0)).toBe(0);
    expect(lyingAt(4)).toBe(1);
    expect(lyingAt(9)).toBe(0);
  });
});

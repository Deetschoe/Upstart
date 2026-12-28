import { describe, expect, it } from 'vitest';

import { isRunInto, spotsFor, type SignGround } from './corner-spots.js';
import { createStreetBook } from './street-book.js';

const book = createStreetBook(
  ['Oak St', '4 -300 0 600 0', 'First Ave', '4 0 -100 0 200'].join('\n'),
);
const [corner] = book.corners;

/** Two roads twelve metres wide, on a hill of one in ten. */
const ground = (more: Partial<SignGround> = {}): SignGround => ({
  isRoad: (x, z) => Math.abs(x) < 6 || Math.abs(z) < 6,
  heightAt: (x) => 20 + x / 10,
  isTaken: () => false,
  ...more,
});

describe('where the signs on a corner stand', () => {
  it('puts two on the pavement across from each other', () => {
    if (corner === undefined) throw new Error('no corner');
    const spots = spotsFor(corner, ground()) ?? [];
    expect(spots).toHaveLength(2);
    for (const { x, y, z } of spots) {
      expect(Math.abs(x)).toBeGreaterThan(6.2);
      expect(Math.abs(x)).toBeLessThan(8);
      expect(Math.abs(z)).toBeGreaterThan(6.2);
      expect(y).toBeCloseTo(20 + x / 10);
    }
    expect((spots[0]?.x ?? 0) * (spots[1]?.x ?? 0)).toBeLessThan(0);
  });
  it('points each plate along its own street, over the pavement', () => {
    if (corner === undefined) throw new Error('no corner');
    for (const { x, z, plates } of spotsFor(corner, ground()) ?? []) {
      expect(plates.map(({ name }) => name).sort()).toEqual(['First Ave', 'Oak St']);
      for (const { name, dirX, dirZ } of plates) {
        expect(Math.abs(name === 'Oak St' ? dirX : dirZ)).toBeCloseTo(1);
        expect(dirX * x + dirZ * z).toBeGreaterThan(0);
      }
    }
  });
  it('goes round a tree and leaves out a corner that has no room', () => {
    if (corner === undefined) throw new Error('no corner');
    const [free] = spotsFor(corner, ground()) ?? [];
    const taken = (x: number, z: number): boolean =>
      Math.hypot(x - (free?.x ?? 0), z - (free?.z ?? 0)) < 0.6;
    const [moved] = spotsFor(corner, ground({ isTaken: taken })) ?? [];
    expect(moved).toBeDefined();
    expect(taken(moved?.x ?? 0, moved?.z ?? 0)).toBe(false);
    expect(spotsFor(corner, ground({ isTaken: () => true }))).toEqual([]);
  });
  it('does not stand on a step', () => {
    if (corner === undefined) throw new Error('no corner');
    const steps = ground({ heightAt: (x, z) => (Math.abs(z) > 6.5 ? 21 : 20) + x * 0 });
    for (const { z } of spotsFor(corner, steps) ?? []) {
      expect(Math.abs(Math.abs(z) - 6.5)).toBeGreaterThan(0.4);
    }
  });
  it('puts up no sign for an alley that was never built', () => {
    if (corner === undefined) throw new Error('no corner');
    const only = ground({ isRoad: (_x, z) => Math.abs(z) < 6 });
    expect(spotsFor(corner, only)).toEqual([]);
  });
  it('waits for ground that has not come yet', () => {
    if (corner === undefined) throw new Error('no corner');
    expect(spotsFor(corner, ground({ heightAt: () => null }))).toBeNull();
  });
});

describe('a car and a post', () => {
  it('meet at the bumper and not beside the door', () => {
    const car = { x: 10, z: 20, headingRad: Math.PI / 2 };
    expect(isRunInto(car, { x: 12.2, z: 20.5 })).toBe(true);
    expect(isRunInto(car, { x: 10, z: 21.5 })).toBe(false);
    expect(isRunInto(car, { x: 13, z: 20 })).toBe(false);
  });
});

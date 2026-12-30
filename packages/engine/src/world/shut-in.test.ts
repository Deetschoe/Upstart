import { describe, expect, it } from 'vitest';

import type { LandingGround } from './sf-landing.js';
import { createStuckWatch, isShutIn } from './shut-in.js';

/** A street, a block of houses on it, and what the block has in the middle. */
function block(middle: (x: number, z: number) => number | null): LandingGround {
  return {
    heightAt: (x, z) => middle(x, z) ?? (Math.abs(x) < 30 && Math.abs(z) < 30 ? 12 : 0),
    isSea: (x) => x > 200,
    surfaceAt: (x, z) => (Math.abs(x) < 30 && Math.abs(z) < 30 ? 'yard' : 'pavement'),
    isBlocked: () => false,
  };
}

const isIn = (x: number, z: number, halfM: number): boolean =>
  Math.abs(x) < halfM && Math.abs(z) < halfM;

describe('isShutIn', () => {
  it('knows a light well, and a yard with houses all round it', () => {
    for (const halfM of [1.5, 12]) {
      const well = block((x, z) => (isIn(x, z, halfM) ? 0 : null));
      expect(isShutIn(well, 0, 0)).toBe(true);
    }
  });

  it('finds the passage to the street', () => {
    const yard = block((x, z) => (isIn(x, z, 8) || (Math.abs(x) < 1 && z > 0) ? 0 : null));
    expect(isShutIn(yard, -5, -5)).toBe(false);
  });

  it('leaves whoever is on a roof there, unless something taller stands round it', () => {
    expect(
      isShutIn(
        block(() => null),
        0,
        0,
      ),
    ).toBe(false);
    const walled = block((x, z) => (isIn(x, z, 30) && !isIn(x, z, 28) ? 15 : null));
    expect(isShutIn(walled, 0, 0)).toBe(true);
  });

  it('is not troubled by what can be jumped, by open country or by the shore', () => {
    const fenced = block((x, z) => (isIn(x, z, 30) ? (isIn(x, z, 28) ? 0 : 1.6) : null));
    expect(isShutIn(fenced, 0, 0)).toBe(false);
    const country: LandingGround = { ...fenced, heightAt: () => 0, surfaceAt: () => 'yard' };
    expect(isShutIn(country, 0, 0)).toBe(false);
    const beach: LandingGround = {
      ...country,
      heightAt: (x) => (x < -4 ? 20 : 0),
      isSea: (x) => x > 4,
    };
    expect(isShutIn(beach, 0, 0)).toBe(false);
  });

  it('counts a wall that somebody built', () => {
    const country = { ...block(() => 0), surfaceAt: () => 'yard' as const };
    const isBlocked = (x: number, z: number): boolean => !isIn(x, z, 4) && isIn(x, z, 6);
    expect(isShutIn({ ...country, isBlocked }, 0, 0)).toBe(true);
  });
});

describe('createStuckWatch', () => {
  const STEP_S = 1 / 60;

  /** @returns Everything but `fine`, in the order it was said. */
  function walk(
    seconds: number,
    at: (s: number) => { x: number; z: number; pushRad: number | null },
  ): string[] {
    const watch = createStuckWatch();
    const said: string[] = [];
    for (let s = 0; s < seconds; s += STEP_S) {
      const { x, z, pushRad } = at(s);
      const says = watch.step(STEP_S, x, z, pushRad);
      if (says !== 'fine') said.push(says);
    }
    return said;
  }

  it('asks once somebody has gone from wall to wall for a while, and then not again soon', () => {
    // Up and down a yard of six metres, stopped a second at each end.
    const pace = (s: number): { x: number; z: number; pushRad: number } => {
      const lap = s % 6;
      const isUp = lap < 3;
      const along = Math.min((lap % 3) * 3, 6);
      return { x: isUp ? along : 6 - along, z: 0, pushRad: isUp ? Math.PI / 2 : -Math.PI / 2 };
    };
    expect(walk(12, pace)).toEqual(['ask']);
    expect(walk(24, pace)).toEqual(['ask']);
    expect(walk(32, pace)).toEqual(['ask', 'ask']);
  });

  it('says nothing of somebody who walks across town, or stands and looks', () => {
    expect(walk(60, (s) => ({ x: s * 1.5, z: 0, pushRad: 1 }))).toEqual([]);
    expect(walk(60, () => ({ x: 0, z: 0, pushRad: null }))).toEqual([]);
  });

  it('knows somebody who cannot move whichever way they try', () => {
    const said = walk(5.5, (s) => ({ x: 0, z: 0, pushRad: Math.floor(s) * (Math.PI / 2) }));
    expect(said).toEqual(['wedged']);
  });

  it('does not take leaning on a wall for being wedged', () => {
    expect(walk(7, () => ({ x: 0, z: 0, pushRad: 0 }))).toEqual([]);
  });
});

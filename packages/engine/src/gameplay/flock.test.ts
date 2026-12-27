import { describe, expect, it } from 'vitest';

import {
  createFlock,
  isNear,
  movePatch,
  scare,
  settleFlock,
  stepFlock,
  type Flock,
} from './flock.js';

/** The same numbers every time. */
function chance(seed = 7): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}
const hill = (x: number, z: number): number => 10 + x * 0.12 - z * 0.05;

function settled(rng = chance()): Flock {
  const flock = createFlock(12, rng);
  movePatch(flock, 0, 0, 0.6, 2.5, 0.8);
  settleFlock(flock, hill, rng);
  return flock;
}
function run(flock: Flock, seconds: number, rng: () => number, each?: () => void): void {
  for (let i = 0; i < seconds * 60; i += 1) {
    stepFlock(flock, 1 / 60, hill, rng);
    each?.();
  }
}

describe('birds on the ground', () => {
  it('peck, walk and stay on their own patch of the pavement', () => {
    const rng = chance();
    const flock = settled(rng);
    const from = flock.birds.map(({ x, z }) => ({ x, z }));
    const moods = new Set<string>();
    run(flock, 40, rng, () => {
      for (const bird of flock.birds) {
        moods.add(bird.mood);
        expect(Math.hypot(bird.x, bird.z)).toBeLessThan(2.7);
        expect(bird.y).toBeCloseTo(hill(bird.x, bird.z), 5);
      }
    });
    expect([...moods].sort()).toEqual(['peck', 'stand', 'walk']);
    const moved = flock.birds.filter(
      (b, i) => Math.hypot(b.x - from[i]!.x, b.z - from[i]!.z) > 0.3,
    );
    expect(moved.length).toBeGreaterThan(6);
  });

  it('notices only what is near', () => {
    const flock = settled();
    expect(isNear(flock, 1, 0, 3)).toBe(true);
    expect(isNear(flock, 30, 0, 3)).toBe(false);
  });
});

describe('a frightened flock', () => {
  it('bursts up and away from what frightened it, and spreads', () => {
    const rng = chance();
    const flock = settled(rng);
    movePatch(flock, 40, 10, 0, 2, 1);
    scare(flock, -4, 0, 22, rng);
    run(flock, 1.1, rng);
    expect(flock.birds.every((bird) => bird.mood === 'fly')).toBe(true);
    expect(flock.birds.every((bird) => bird.y > hill(bird.x, bird.z) + 1.2)).toBe(true);
    const xs = flock.birds.map((bird) => bird.x);
    expect(Math.min(...xs)).toBeGreaterThan(-3);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2.5);
    expect(isNear(flock, 0, 0, 5)).toBe(false);
  });

  it('comes down in its new place, never through the ground on the way', () => {
    const rng = chance(3);
    const flock = settled(rng);
    movePatch(flock, 45, -20, 1, 2, 0.8);
    scare(flock, 0, 3, 24, rng);
    let highest = 0;
    run(flock, 14, rng, () => {
      for (const bird of flock.birds) {
        expect(bird.y).toBeGreaterThanOrEqual(hill(bird.x, bird.z) - 1e-6);
        highest = Math.max(highest, bird.y);
      }
    });
    expect(highest).toBeGreaterThan(20);
    for (const bird of flock.birds) {
      expect(['stand', 'peck', 'walk']).toContain(bird.mood);
      expect(Math.hypot(bird.x - 45, bird.z + 20)).toBeLessThan(3);
    }
  });

  it('changes its mind in the air when the new place is no good either', () => {
    const rng = chance(5);
    const flock = settled(rng);
    movePatch(flock, 30, 0, 0, 2, 1);
    scare(flock, 0, 0, 20, rng);
    run(flock, 2, rng);
    movePatch(flock, -30, 0, 0, 2, 1);
    scare(flock, 30, 0, 20, rng);
    run(flock, 14, rng);
    for (const bird of flock.birds) expect(bird.x).toBeLessThan(-27);
  });

  it('does the same again with the same chances', () => {
    const [a, b] = [1, 2].map(() => {
      const rng = chance(11);
      const flock = settled(rng);
      scare(flock, 1, 1, 20, rng);
      run(flock, 3, rng);
      return flock.birds.map(({ x, y, z }) => [x, y, z]);
    });
    expect(a).toEqual(b);
  });
});

import { describe, expect, it } from 'vitest';
import { createRng, PHASE0_WORLD_SEED } from './rng.js';

/** Draws `count` raw values from a fresh stream at `seed`. */
function draw(seed: number, count: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.next());
}

describe('createRng', () => {
  it('is deterministic: the same seed replays the same sequence', () => {
    // The benchmark compares numbers across runs, which is meaningless if the generated
    // world differs, so this is the property the whole module exists for.
    expect(draw(12345, 64)).toEqual(draw(12345, 64));
    expect(draw(PHASE0_WORLD_SEED, 64)).toEqual(draw(PHASE0_WORLD_SEED, 64));
  });

  it('diverges between different seeds', () => {
    const a = draw(1, 32);
    const b = draw(2, 32);
    expect(a).not.toEqual(b);
    // Not merely offset by one draw either.
    expect(a[0]).not.toBe(b[0]);
  });

  it('keeps next() inside [0, 1) over a long run', () => {
    const rng = createRng(PHASE0_WORLD_SEED);
    let lowest = Number.POSITIVE_INFINITY;
    let highest = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < 5000; i += 1) {
      const value = rng.next();
      expect(Number.isFinite(value)).toBe(true);
      if (value < lowest) lowest = value;
      if (value > highest) highest = value;
    }
    expect(lowest).toBeGreaterThanOrEqual(0);
    expect(highest).toBeLessThan(1);
    // A generator stuck in a corner of the unit interval would pass the bounds check
    // above and still be useless for placing props.
    expect(lowest).toBeLessThan(0.05);
    expect(highest).toBeGreaterThan(0.95);
  });

  it('spreads range() over the half-open interval', () => {
    const rng = createRng(99);
    for (let i = 0; i < 2000; i += 1) {
      const value = rng.range(-3, 7);
      expect(value).toBeGreaterThanOrEqual(-3);
      expect(value).toBeLessThan(7);
    }
  });

  it('makes int() inclusive of both ends and never escapes them', () => {
    const rng = createRng(4242);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i += 1) {
      const value = rng.int(0, 3);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(3);
      seen.add(value);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
  });

  it('collapses int() to the single value of a degenerate range', () => {
    const rng = createRng(5);
    for (let i = 0; i < 50; i += 1) {
      expect(rng.int(7, 7)).toBe(7);
    }
  });

  it('honours the extremes of chance()', () => {
    const rng = createRng(31337);
    for (let i = 0; i < 200; i += 1) {
      expect(rng.chance(1)).toBe(true);
      expect(rng.chance(0)).toBe(false);
    }
  });

  it('picks only real members of the list', () => {
    const rng = createRng(808);
    const items = ['a', 'b', 'c'] as const;
    const seen = new Set<string>();
    for (let i = 0; i < 500; i += 1) {
      const chosen = rng.pick(items);
      expect(items).toContain(chosen);
      seen.add(chosen);
    }
    expect(seen.size).toBe(items.length);
  });

  it('throws RangeError on an empty list rather than returning undefined', () => {
    const rng = createRng(1);
    expect(() => rng.pick([])).toThrow(RangeError);
  });

  it('does not degenerate at seed 0', () => {
    // mulberry32 seeded with 0 has a short, near-constant cycle; createRng substitutes a
    // non-zero constant. Without that substitution this test sees one repeated value.
    const values = draw(0, 32);
    expect(new Set(values).size).toBe(values.length);
    expect(values).not.toEqual(draw(1, 32));

    const rng = createRng(0);
    const ints = new Set<number>();
    for (let i = 0; i < 2000; i += 1) {
      ints.add(rng.int(0, 9));
    }
    expect(ints.size).toBe(10);
  });

  it('treats -0 and 0 as the same seed', () => {
    expect(draw(-0, 16)).toEqual(draw(0, 16));
  });
});

describe('PHASE0_WORLD_SEED', () => {
  it('is a fixed constant, because every benchmark number depends on it', () => {
    expect(PHASE0_WORLD_SEED).toBe(0x6772_616e);
  });
});

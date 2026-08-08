/**
 * A deterministic pseudo-random generator.
 *
 * The proving-ground world is generated, not authored, and a benchmark whose scene
 * differs between runs measures nothing. `Math.random()` is therefore banned from world
 * construction: every prop position, building height and façade colour comes from a
 * seeded stream, so two runs at the same seed render byte-identical geometry and a
 * regression in the numbers is a regression in the code.
 *
 * mulberry32: 32-bit state, four operations per draw, passes gjrand's basic suite. It is
 * not cryptographic and does not need to be.
 */
export interface Rng {
  /** Uniform in `[0, 1)`. */
  next(): number;
  /** Uniform in `[min, max)`. */
  range(min: number, max: number): number;
  /** Uniform integer in `[min, max]`, inclusive of both ends. */
  int(min: number, max: number): number;
  /** True with probability `p`. */
  chance(p: number): boolean;
  /** Uniformly selects an element. Throws on an empty list rather than returning undefined. */
  pick<T>(items: readonly T[]): T;
}

export function createRng(seed: number): Rng {
  // Seed 0 degenerates mulberry32 into a short cycle; any non-zero constant avoids it.
  let state = (seed | 0) === 0 ? 0x9e3779b9 : seed | 0;

  function next(): number {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    range(min: number, max: number): number {
      return min + next() * (max - min);
    },
    int(min: number, max: number): number {
      return Math.floor(min + next() * (max - min + 1));
    },
    chance(p: number): boolean {
      return next() < p;
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new RangeError('Rng.pick received an empty list.');
      }
      const chosen = items[Math.floor(next() * items.length)];
      // `noUncheckedIndexedAccess` is right to insist: the index is in range by
      // construction, but only the length check above makes that true.
      if (chosen === undefined) {
        throw new RangeError('Rng.pick computed an out-of-range index.');
      }
      return chosen;
    },
  };
}

/**
 * The seed the Phase 0 proving ground is built from.
 *
 * Changing this changes every measured number in `docs/benchmarks/`, so it is a constant
 * with a name rather than a literal passed at a call site.
 */
export const PHASE0_WORLD_SEED = 0x6772_616e;

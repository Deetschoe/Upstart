import { describe, expect, it } from 'vitest';

import { PICKUP_RADIUS_M, PUNCH_REACH_M, createTrashField } from './trash.js';

/**
 * A fixed sequence standing in for `Math.random`, so bag placement, hit counts and drops are
 * all decided by the test rather than by luck. The field consumes two values per bag when
 * placing it and one more for its hit count, which is why the sequence is read cyclically
 * instead of being spelled out per call.
 */
function sequence(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

/** One bag, placed at a known distance due north of the origin. */
function oneBag(rng: () => number = sequence([0])) {
  return createTrashField({ count: 1, innerRadiusM: 4, outerRadiusM: 4, rng });
}

describe('trash field', () => {
  it('places every bag inside the requested ring', () => {
    const field = createTrashField({ count: 20, innerRadiusM: 8, outerRadiusM: 20 });
    for (const bag of field.group.children) {
      const radius = Math.hypot(bag.position.x, bag.position.z);
      expect(radius).toBeGreaterThanOrEqual(8);
      expect(radius).toBeLessThanOrEqual(20);
    }
    expect(field.bagsRemaining).toBe(20);
  });

  it('misses a bag that is out of reach, and one that is behind the player', () => {
    // rng 0 puts the single bag at angle 0, which is straight along +z.
    const field = oneBag();

    // Standing well short of it, facing it: too far.
    expect(field.punch(0, 0, 0).hit).toBe(false);

    // In range but facing the other way. Turning to face what you are hitting is the whole
    // interaction; a punch that lands behind you is a punch you did not aim.
    const closeZ = 4 - PUNCH_REACH_M * 0.5;
    expect(field.punch(0, closeZ, Math.PI).hit).toBe(false);

    // In range and facing it.
    expect(field.punch(0, closeZ, 0).hit).toBe(true);
  });

  it('takes several hits to break, then drops exactly one pickup', () => {
    // rng 0.99 maximises the hit count, so this asserts the top of the 2-4 band.
    const field = oneBag(sequence([0.99]));
    const z = 4 - PUNCH_REACH_M * 0.5;

    let punches = 0;
    let broke = false;
    while (!broke && punches < 10) {
      const outcome = field.punch(0, z, 0);
      expect(outcome.hit).toBe(true);
      broke = outcome.broke;
      punches += 1;
    }

    expect(punches).toBeGreaterThanOrEqual(2);
    expect(punches).toBeLessThanOrEqual(4);
    expect(field.bagsRemaining).toBe(0);
    expect(field.pickupsOnGround).toBe(1);

    // The bag is gone, so further swings find nothing rather than dropping a second item.
    expect(field.punch(0, z, 0)).toEqual({ hit: false, broke: false, dropped: null });
    expect(field.pickupsOnGround).toBe(1);
  });

  it('hits only the nearest bag, so one swing never bursts two', () => {
    // Two bags on the same bearing, one behind the other, both inside reach.
    const field = createTrashField({
      count: 2,
      innerRadiusM: 1.2,
      outerRadiusM: 1.8,
      rng: sequence([0, 0.5]),
    });
    const before = field.bagsRemaining;
    let bursts = 0;
    for (let swing = 0; swing < 4; swing += 1) {
      if (field.punch(0, 0, 0).broke) {
        bursts += 1;
      }
    }
    expect(before).toBe(2);
    expect(bursts).toBeLessThanOrEqual(1);
  });

  it('hands a dropped pickup to whoever walks over it, once', () => {
    const field = oneBag(sequence([0]));
    const z = 4 - PUNCH_REACH_M * 0.5;
    let dropped: string | null = null;
    while (dropped === null) {
      dropped = field.punch(0, z, 0).dropped;
    }

    // Standing away from it collects nothing.
    expect(field.collect(0, 0)).toBeNull();

    expect(field.collect(0, 4 - PICKUP_RADIUS_M * 0.5)).toBe(dropped);
    expect(field.pickupsOnGround).toBe(0);
    // Gone means gone: a second pass over the same spot must not duplicate the item.
    expect(field.collect(0, 4)).toBeNull();
  });
});

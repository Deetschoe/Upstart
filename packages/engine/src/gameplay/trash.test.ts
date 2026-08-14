import { describe, expect, it } from 'vitest';

import { createInventory, type ItemKind } from './inventory.js';
import { PICKUP_RADIUS_M, PUNCH_REACH_M, createTrashField, type TrashField } from './trash.js';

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

/**
 * Places the bag as `oneBag` does, then answers every later draw with `dropRoll`.
 *
 * A single bag spends three values being placed — angle jitter, radius, hit count — and
 * every draw after that belongs to the drop, so this pins which item bursts out without the
 * test having to know how many values the drop itself consumes.
 */
function placingThenRolling(dropRoll: number): () => number {
  let placementDraws = 3;
  return () => {
    if (placementDraws > 0) {
      placementDraws -= 1;
      // Angle 0 and the inner radius, so the bag is due north at 4 m and takes MIN_HITS.
      return 0;
    }
    return dropRoll;
  };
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

  /**
   * Both kinds survive the whole journey: dropped by the burst, handed over by `collect`,
   * and accepted by the inventory.
   *
   * Stated for each kind separately even though nothing between the drop and the slot reads
   * one, because that is exactly the invariant worth pinning: the moment anything on this
   * path grows a per-kind branch — a registry, an accept rule, a per-kind pickup radius —
   * one of the two goes missing *silently*, since `collect` removes the pickup from the
   * world with the same call that offers it. There is then nothing on the ground to retry
   * and nothing in the strip to see.
   */
  it.each(['food', 'drink'] as const)('carries a dropped %s into the inventory', (kind) => {
    const field = oneBag(placingThenRolling(kind === 'food' ? 0.1 : 0.9));
    const z = 4 - PUNCH_REACH_M * 0.5;

    let dropped: ItemKind | null = null;
    while (dropped === null) {
      dropped = field.punch(0, z, 0).dropped;
    }
    expect(dropped).toBe(kind);

    const inventory = createInventory();
    const found = field.collect(0, 4 - PICKUP_RADIUS_M * 0.5);
    expect(found).toBe(kind);
    expect(found !== null && inventory.add(found)).toBe(true);
    expect(inventory.slots[0]).toBe(kind);
    expect(inventory.count).toBe(1);
  });
});

describe('pickupAt', () => {
  /** Bursts the single bag due north at 4 m, leaving its pickup at exactly (0, 4). */
  function burstOneBag(dropRoll: number): TrashField {
    const field = oneBag(placingThenRolling(dropRoll));
    // Standing half a punch-reach short of the bag and facing it, the same way the other
    // tests here do — the origin is 4 m away and out of reach.
    const from = 4 - PUNCH_REACH_M * 0.5;
    for (let swing = 0; swing < 10 && field.bagsRemaining > 0; swing += 1) {
      field.punch(0, from, 0);
    }
    expect(field.pickupsOnGround).toBe(1);
    return field;
  }

  it('reports what is underfoot without taking it', () => {
    // 0 rolls under 0.6, so the drop is food — the kind the player reported never arriving.
    const field = burstOneBag(0);

    expect(field.pickupAt(0, 4)).toBe('food');
    // The whole point: the HUD asks every frame and must change nothing by asking.
    expect(field.pickupAt(0, 4)).toBe('food');
    expect(field.pickupsOnGround).toBe(1);

    // And it agrees with what walking over it actually yields.
    expect(field.collect(0, 4)).toBe('food');
    expect(field.pickupsOnGround).toBe(0);
    expect(field.pickupAt(0, 4)).toBeNull();
  });

  it('answers for drink too, so the prompt is not food-only', () => {
    // 0.9 rolls above 0.6.
    expect(burstOneBag(0.9).pickupAt(0, 4)).toBe('drink');
  });

  it('agrees with collect about reach, on both sides of the radius', () => {
    const inside = burstOneBag(0);
    const justInside = 4 + PICKUP_RADIUS_M - 0.01;
    expect(inside.pickupAt(0, justInside)).toBe('food');

    const outside = burstOneBag(0);
    const justOutside = 4 + PICKUP_RADIUS_M + 0.01;
    expect(outside.pickupAt(0, justOutside)).toBeNull();
    // `collect` must draw the boundary in the same place, or the HUD promises a pickup the
    // player cannot take — which is the bug this whole prompt exists to remove.
    expect(outside.collect(0, justOutside)).toBeNull();
    expect(outside.pickupsOnGround).toBe(1);
  });
});

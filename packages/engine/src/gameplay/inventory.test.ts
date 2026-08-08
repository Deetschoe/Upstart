import { describe, expect, it } from 'vitest';

import { INVENTORY_SLOTS, createInventory } from './inventory.js';

describe('inventory', () => {
  it('fills the lowest empty slot and reports when it is full', () => {
    const inventory = createInventory();
    for (let index = 0; index < INVENTORY_SLOTS; index += 1) {
      expect(inventory.add('food')).toBe(true);
    }
    expect(inventory.full).toBe(true);
    expect(inventory.count).toBe(INVENTORY_SLOTS);
    // Refusing rather than dropping the oldest: silently discarding something the player
    // walked over is worse than not picking it up.
    expect(inventory.add('drink')).toBe(false);
  });

  it('reuses a slot emptied in the middle', () => {
    const inventory = createInventory();
    inventory.add('food');
    inventory.add('drink');
    inventory.add('food');

    inventory.select(1);
    expect(inventory.take()).toBe('drink');
    expect(inventory.slots[1]).toBeNull();

    inventory.add('food');
    expect(inventory.slots[1]).toBe('food');
  });

  it('returns null rather than throwing on an empty slot', () => {
    const inventory = createInventory();
    inventory.select(3);
    expect(inventory.take()).toBeNull();
    expect(inventory.count).toBe(0);
  });

  it('ignores a selection outside the strip', () => {
    // Driven by a keyboard, so an out-of-range index is a user event rather than a bug.
    const inventory = createInventory();
    inventory.select(2);
    inventory.select(99);
    inventory.select(-1);
    inventory.select(1.5);
    expect(inventory.selected).toBe(2);
  });
});

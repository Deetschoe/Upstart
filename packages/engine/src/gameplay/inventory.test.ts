import { describe, expect, it } from 'vitest';

import { INVENTORY_SLOTS, QUICK_SLOTS, addToHand, createInventory } from './inventory.js';

describe('inventory', () => {
  it('has seven quick slots and as much storage as when there were five', () => {
    expect(QUICK_SLOTS).toBe(7);
    expect(INVENTORY_SLOTS - QUICK_SLOTS).toBe(20 - 5);
  });

  it('keeps what is on keys 1 to 5 there, and begins with nothing on 6 and 7', () => {
    const inventory = createInventory();
    const five = ['food', 'drink', 'coffee', 'building', 'laptop'] as const;
    for (const [index, kind] of five.entries()) inventory.exchange(index, kind);
    expect(inventory.slots.slice(0, QUICK_SLOTS)).toEqual([...five, null, null]);
    inventory.select(6);
    expect(inventory.held).toBeNull();
    // What is picked up next goes to the hand, not to storage.
    inventory.add('food');
    inventory.select(5);
    expect(inventory.held).toBe('food');
  });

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

  it('refuses to select storage, so the strip always shows what F will consume', () => {
    // The invariant the whole quick-bar split exists for. Slot 7 holds something, and there
    // must be no way to point `take` at it without first swapping it into the bar — otherwise
    // `F` consumes an item the HUD never drew.
    const inventory = createInventory();
    for (let index = 0; index < 8; index += 1) {
      inventory.add('food');
    }
    inventory.select(QUICK_SLOTS);
    inventory.select(7);
    expect(inventory.selected).toBe(0);
    expect(inventory.selected).toBeLessThan(QUICK_SLOTS);
  });

  it('swaps storage into the quick bar in both directions, empties included', () => {
    const inventory = createInventory();
    inventory.add('food');
    inventory.swap(0, 12);
    expect(inventory.slots[0]).toBeNull();
    expect(inventory.slots[12]).toBe('food');
    expect(inventory.count).toBe(1);

    // Back again, which is the same call — an empty quick slot is a legal source.
    inventory.swap(12, 0);
    expect(inventory.slots[0]).toBe('food');
    expect(inventory.slots[12]).toBeNull();
    expect(inventory.held).toBe('food');
  });

  it('ignores a swap with an index off either end, or with itself', () => {
    const inventory = createInventory();
    inventory.add('drink');
    inventory.swap(0, INVENTORY_SLOTS);
    inventory.swap(0, -1);
    inventory.swap(0, 2.5);
    inventory.swap(0, 0);
    expect(inventory.slots[0]).toBe('drink');
    expect(inventory.count).toBe(1);
  });

  it('exchanges a slot with something outside the bag, in both directions', () => {
    const inventory = createInventory();
    inventory.add('drink');

    // Onto the crafting grid: the slot empties and the caller receives the drink.
    expect(inventory.exchange(0, null)).toBe('drink');
    expect(inventory.slots[0]).toBeNull();
    expect(inventory.count).toBe(0);

    // And back, which is the same call with the arguments the other way round.
    expect(inventory.exchange(0, 'drink')).toBeNull();
    expect(inventory.held).toBe('drink');

    // A genuine swap: what was in the slot comes out as what goes in goes in.
    expect(inventory.exchange(0, 'food')).toBe('drink');
    expect(inventory.slots[0]).toBe('food');
    expect(inventory.count).toBe(1);
  });

  it('hands back a refused exchange rather than eating the item', () => {
    const inventory = createInventory();
    // The caller stores the return value into the cell the item came from, so returning the
    // input is what makes an out-of-range index a no-op instead of a deletion.
    expect(inventory.exchange(INVENTORY_SLOTS, 'food')).toBe('food');
    expect(inventory.exchange(-1, 'food')).toBe('food');
    expect(inventory.exchange(1.5, 'food')).toBe('food');
    expect(inventory.count).toBe(0);
  });

  it('reports what is held without removing it', () => {
    const inventory = createInventory();
    expect(inventory.held).toBeNull();
    inventory.add('building');
    expect(inventory.held).toBe('building');
    expect(inventory.count).toBe(1);
  });

  it('puts what the story asks for where the slot buttons reach it, whatever is held', () => {
    const inventory = createInventory();
    const carried = [
      'drink',
      'food',
      'coffee',
      'boardingPass',
      'laptop',
      'food',
      'coffee',
    ] as const;
    for (const kind of carried) {
      inventory.add(kind);
    }
    addToHand(inventory, 'building');
    expect(inventory.slots.slice(0, QUICK_SLOTS)).toEqual([
      'building',
      'food',
      'coffee',
      'boardingPass',
      'laptop',
      'food',
      'coffee',
    ]);
    // The drink is in the bag, not gone.
    expect(inventory.slots[QUICK_SLOTS]).toBe('drink');
  });

  it('takes an empty quick slot first', () => {
    const inventory = createInventory();
    inventory.add('drink');
    addToHand(inventory, 'coffee');
    expect(inventory.slots.slice(0, 2)).toEqual(['drink', 'coffee']);
  });
});

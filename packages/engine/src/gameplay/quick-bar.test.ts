import { describe, expect, it } from 'vitest';

import { QUICK_SLOTS, createInventory } from './inventory.js';
import { createQuickBar } from './quick-bar.js';

describe('the bar with a phone at the end of it', () => {
  it('goes past every slot, to the phone and round again', () => {
    const inventory = createInventory();
    const bar = createQuickBar(inventory, { hasPhone: true });
    const seen: number[] = [];
    for (let press = 0; press <= QUICK_SLOTS; press += 1) {
      seen.push(bar.position);
      bar.step(1);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(bar.position).toBe(0);
    bar.step(-1);
    expect(bar.isPhone).toBe(true);
    bar.step(-1);
    expect(bar.isPhone).toBe(false);
    expect(inventory.selected).toBe(QUICK_SLOTS - 1);
  });

  it('holds nothing to eat while the phone is in hand', () => {
    const inventory = createInventory();
    inventory.add('food');
    const bar = createQuickBar(inventory, { hasPhone: true });
    expect(bar.held).toBe('food');
    bar.step(-1);
    expect(bar.held).toBeNull();
    expect(inventory.count).toBe(1);
  });

  it('puts the phone away for a slot, also for the one that was lit before it', () => {
    const inventory = createInventory();
    const bar = createQuickBar(inventory, { hasPhone: true });
    bar.step(-1);
    bar.select(QUICK_SLOTS);
    expect(bar.isPhone).toBe(true);
    bar.select(0);
    expect(bar.isPhone).toBe(false);
    expect(bar.position).toBe(0);
  });

  it('is only the slots where there is no phone', () => {
    const inventory = createInventory();
    const bar = createQuickBar(inventory, { hasPhone: false });
    bar.step(-1);
    expect(bar.isPhone).toBe(false);
    expect(inventory.selected).toBe(QUICK_SLOTS - 1);
    bar.step(1);
    expect(inventory.selected).toBe(0);
  });
});

/**
 * What is in the player's hand: one of the quick slots, or the phone at the end of the bar.
 *
 * The phone is a place on the bar and not a thing in the bag. Were it an item it could be dropped,
 * crafted with or pushed into storage, and somebody would one day have no phone. So the bag knows
 * nothing about it, and this is the one place where the two meet.
 *
 * While the phone is in hand nothing else is: {@link QuickBar.held} is `null` even when the slot
 * chosen before it is full. Otherwise the use button would eat what is not lit on the bar.
 */

import type { Inventory, ItemKind } from './inventory.js';

export interface QuickBar {
  /** Counted from the left, the phone last. */
  readonly position: number;
  readonly isPhone: boolean;
  /** What is in the lit slot. `null` when that is empty, and when the phone is in hand. */
  readonly held: ItemKind | null;
  /** Lights a slot of the bag, and puts the phone away. An index that is no quick slot does nothing. */
  select(index: number): void;
  /** One along, right or left, round the ends. Stops at the phone when there is one. */
  step(by: -1 | 1): void;
}

export function createQuickBar(
  inventory: Inventory,
  { hasPhone }: { readonly hasPhone: boolean },
): QuickBar {
  const places = inventory.quickSlots + (hasPhone ? 1 : 0);
  let isPhone = false;

  const position = (): number => (isPhone ? inventory.quickSlots : inventory.selected);

  return {
    get position() {
      return position();
    },
    get isPhone() {
      return isPhone;
    },
    get held() {
      return isPhone ? null : inventory.held;
    },
    select(index): void {
      inventory.select(index);
      // Not for an index the bag refused, or a bad key would put the phone away.
      if (inventory.selected === index) isPhone = false;
    },
    step(by): void {
      const next = (position() + by + places) % places;
      isPhone = next === inventory.quickSlots;
      if (!isPhone) inventory.select(next);
    },
  };
}

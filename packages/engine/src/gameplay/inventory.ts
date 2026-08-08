/**
 * The player's five carried items.
 *
 * Five slots, no grid, no weight, no stacking and no crafting. That is a design constraint
 * from `docs/GAMEPLAY.md` rather than an unfinished version of a bigger system: the loop is
 * "punch trash, eat what falls out", and anything more would need a reason to exist.
 *
 * Pure data — no Three.js, no DOM — so the rules can be asserted in Node.
 */

/**
 * What a broken trash bag drops.
 *
 * Eating and drinking are one verb for now (`E`), because the only thing that distinguishes
 * them is what happens afterwards: food restores health, drink restores less of it and makes
 * you drunk.
 */
export type ItemKind = 'food' | 'drink';

export const INVENTORY_SLOTS = 5;

export interface Inventory {
  /** One entry per slot, `null` where empty. Index is the `1`–`5` key minus one. */
  readonly slots: readonly (ItemKind | null)[];
  readonly selected: number;
  readonly count: number;
  readonly full: boolean;
  /** Fills the lowest empty slot. False when there is nowhere to put it. */
  add(kind: ItemKind): boolean;
  /** Out-of-range indices are ignored rather than throwing: this is driven by a keyboard. */
  select(index: number): void;
  /** Empties the selected slot and returns what was in it, or `null` if it was empty. */
  take(): ItemKind | null;
}

export function createInventory(size: number = INVENTORY_SLOTS): Inventory {
  const slots: (ItemKind | null)[] = Array.from({ length: size }, () => null);
  let selected = 0;

  return {
    slots,

    get selected(): number {
      return selected;
    },

    get count(): number {
      return slots.reduce<number>((total, slot) => (slot === null ? total : total + 1), 0);
    },

    get full(): boolean {
      return slots.every((slot) => slot !== null);
    },

    add(kind: ItemKind): boolean {
      const index = slots.indexOf(null);
      if (index === -1) {
        return false;
      }
      slots[index] = kind;
      return true;
    },

    select(index: number): void {
      if (Number.isInteger(index) && index >= 0 && index < slots.length) {
        selected = index;
      }
    },

    take(): ItemKind | null {
      const kind = slots[selected] ?? null;
      slots[selected] = null;
      return kind;
    },
  };
}

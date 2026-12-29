/**
 * The player's twenty-two carried items, of which seven are reachable without opening anything.
 *
 * No weight and no stacking — those remain design constraints from `docs/GAMEPLAY.md` rather
 * than unfinished work. Only the count has grown, with what there is to carry: food and drink at
 * first, then buildings, then a laptop, a coffee and a boarding pass.
 *
 * Crafting is a separate module (`gameplay/crafting.ts`) and stays that way. A recipe is a
 * rule about *kinds*; a bag is a rule about *slots*. The only thing the bag lends it is
 * {@link Inventory.exchange}, which moves one item across the boundary.
 *
 * **The first {@link QUICK_SLOTS} are special, and everything else is storage.** `1`–`7`
 * select a quick slot, the HUD strip draws exactly those seven, and `take` can only ever
 * empty one of them. The other fifteen are reached by opening the screen on `Tab` and swapping
 * something into the quick bar. This is the one rule that keeps the HUD honest: what is drawn
 * along the bottom of the screen is precisely what the player can use, so there is no state
 * where `E` consumes something invisible.
 *
 * Pure data — no Three.js, no DOM — so the rules can be asserted in Node.
 */

/**
 * What a broken trash bag drops, plus what a builder places.
 *
 * Eating and drinking are one verb (`E`), because the only thing that distinguishes them is
 * what happens afterwards: food restores health, drink restores less of it and makes you
 * drunk. A `building` is not consumed at all — it is placed, and the runtime is what knows
 * the difference.
 */
export type ItemKind =
  | 'food'
  | 'drink'
  | 'building'
  | 'laptop'
  | 'coffee'
  | 'boardingPass'
  /** Food that comes on a board and is eaten a piece at a time. See `places/sushi/`. */
  | 'sushi';

/** Every slot the player owns, quick bar included. */
export const INVENTORY_SLOTS = 22;

/**
 * The slots the number keys reach, and the only ones {@link Inventory.take} will empty.
 *
 * Seven, and the phone on `8` beside them where there is one (`gameplay/quick-bar.ts`). It was
 * five, and the two came at the end: `1`–`5` are the slots they always were, the laptop is still
 * on `5`, and storage is still {@link INVENTORY_SLOTS} less this, fifteen.
 */
export const QUICK_SLOTS = 7;

export interface Inventory {
  /**
   * One entry per slot, `null` where empty. Indices below {@link QUICK_SLOTS} are the
   * `1`–`7` keys minus one; the rest are storage, visible only on the inventory screen.
   */
  readonly slots: readonly (ItemKind | null)[];
  /** Always a quick slot: `0 <= selected < QUICK_SLOTS`. */
  readonly selected: number;
  /** How many of {@link Inventory.slots} the number keys and the HUD strip reach. */
  readonly quickSlots: number;
  readonly count: number;
  readonly full: boolean;
  /** What is in the selected quick slot right now, without removing it. */
  readonly held: ItemKind | null;
  /** Fills the lowest empty slot. False when there is nowhere to put it. */
  add(kind: ItemKind): boolean;
  /** Out-of-range indices are ignored rather than throwing: this is driven by a keyboard. */
  select(index: number): void;
  /** Empties the selected quick slot and returns what was in it, or `null` if it was empty. */
  take(): ItemKind | null;
  /**
   * Exchanges the contents of two slots, in either direction, empties included.
   *
   * This is the whole interaction on the inventory screen: clicking a storage slot swaps it
   * with the selected quick slot. Out-of-range indices are ignored for the same reason
   * {@link Inventory.select} ignores them — the caller is a UI, not a proof.
   */
  swap(a: number, b: number): void;
  /**
   * Puts `kind` in a slot and returns what was there — a swap with something that is not a
   * slot at all.
   *
   * This exists for the crafting grid, which holds items while they are neither in the bag nor
   * in the world. {@link Inventory.swap} cannot express that exchange because both of its
   * arguments are indices into this bag. An out-of-range index changes nothing and hands
   * `kind` straight back — the caller stores the return value, so a refused exchange puts the
   * item back where it came from instead of deleting it.
   */
  exchange(index: number, kind: ItemKind | null): ItemKind | null;
}

export function createInventory(
  size: number = INVENTORY_SLOTS,
  quickSlots: number = QUICK_SLOTS,
): Inventory {
  const slots: (ItemKind | null)[] = Array.from({ length: size }, () => null);
  // A bag smaller than the quick bar is a caller's mistake, not a state to defend against
  // downstream: clamping here keeps `selected` inside `slots` for every possible argument.
  const quick = Math.max(1, Math.min(quickSlots, size));
  let selected = 0;

  const inRange = (index: number): boolean =>
    Number.isInteger(index) && index >= 0 && index < slots.length;

  return {
    slots,
    quickSlots: quick,

    get selected(): number {
      return selected;
    },

    get count(): number {
      return slots.reduce<number>((total, slot) => (slot === null ? total : total + 1), 0);
    },

    get full(): boolean {
      return slots.every((slot) => slot !== null);
    },

    get held(): ItemKind | null {
      return slots[selected] ?? null;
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
      // Bounded by the quick bar rather than by `slots.length`: selecting storage directly
      // would let `take` empty a slot the HUD never drew.
      if (Number.isInteger(index) && index >= 0 && index < quick) {
        selected = index;
      }
    },

    take(): ItemKind | null {
      const kind = slots[selected] ?? null;
      slots[selected] = null;
      return kind;
    },

    swap(a: number, b: number): void {
      if (!inRange(a) || !inRange(b) || a === b) {
        return;
      }
      const first = slots[a] ?? null;
      slots[a] = slots[b] ?? null;
      slots[b] = first;
    },

    exchange(index: number, kind: ItemKind | null): ItemKind | null {
      if (!inRange(index)) {
        return kind;
      }
      const previous = slots[index] ?? null;
      slots[index] = kind;
      return previous;
    },
  };
}

/**
 * Adds an item the player is about to be told to use, and makes sure it lands in a quick slot.
 *
 * {@link Inventory.add} takes the first empty slot, which for a player with full hands is in
 * storage, where the slot buttons cannot reach it: "pick the building" would then point at
 * something out of reach. What gives way is food or drink, never the laptop or a boarding pass,
 * and it moves into storage. Only when the whole bag is full is the snack lost.
 */
export function addToHand(inventory: Inventory, kind: ItemKind): void {
  const quick = inventory.slots.slice(0, inventory.quickSlots);
  const snack = quick.findIndex((slot) => slot === 'food' || slot === 'drink' || slot === 'sushi');
  const spare = snack === -1 ? quick.findIndex((slot) => slot === 'coffee') : snack;
  if (quick.includes(null) || spare === -1) {
    inventory.add(kind);
    return;
  }
  const moved = inventory.exchange(spare, kind);
  if (moved !== null) inventory.add(moved);
}

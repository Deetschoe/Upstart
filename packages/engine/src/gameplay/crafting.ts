/**
 * The 2×2 grid, and what comes out of it.
 *
 * Crafting exists here for one concrete reason rather than as a genre reflex: in survival a
 * `building` item has exactly two sources, the `/building` command and the refund you get for
 * removing one you already placed. So a survival player who wants to build has to type a chat
 * command, which is not a game loop, it is a cheat code with better manners. Trash is
 * everywhere and punching it drops food and drink. Turning four empties into a building makes
 * the loop close: punch bags, collect cans, build something with them.
 *
 * **Shapeless, deliberately.** Minecraft's grid distinguishes a plank arrangement from a stick
 * arrangement, which is a real mechanic only when there are dozens of recipes and the
 * arrangement is the puzzle. There are three item kinds here. Position would be arbitrary
 * difficulty, and the first thing a player would look up rather than discover. A recipe is
 * therefore a multiset: what is in the grid, in any order, in any cells.
 *
 * Pure data — no Three.js, no DOM — so every rule below is asserted in Node.
 */

import type { ItemKind } from './inventory.js';

/** The grid is 2×2, so four inputs and one output. Sized to the panel, and to the recipes. */
export const CRAFT_SLOTS = 4;

export interface Recipe {
  /** Shown in the panel when the recipe matches, so the output is never a mystery box. */
  readonly label: string;
  /**
   * What must be in the grid, in any order. Exactly this many items and no others: a recipe
   * that matched a superset would mean a fifth item in a four-cell grid, which cannot happen,
   * and a subset match would quietly eat whatever else was in there.
   */
  readonly inputs: readonly ItemKind[];
  readonly output: ItemKind;
}

/**
 * Everything that can be made. Adding to this list is the whole extension point — the matcher
 * below is generic over it, and the panel draws whatever it returns.
 */
export const RECIPES: readonly Recipe[] = Object.freeze([
  Object.freeze({
    label: 'Building',
    // Four, because that is the whole grid, and a building should cost a real haul of trash —
    // one bag drops one pickup, so this is four bags punched. Drink rather than food because
    // the empties are the part of a drink that is plausibly a material, and because food is
    // the item that keeps you alive: a recipe that ate it would make the health economy pay
    // for the building economy.
    inputs: Object.freeze<ItemKind[]>(['drink', 'drink', 'drink', 'drink']),
    output: 'building',
  }),
]);

function sortedKinds(grid: readonly (ItemKind | null)[]): string {
  const kinds: ItemKind[] = [];
  for (const cell of grid) {
    if (cell !== null) {
      kinds.push(cell);
    }
  }
  // A multiset compared as a string. Four elements at most, so the sort is free, and it means
  // "two food and a drink" has one representation however the player arranged it.
  return kinds.sort().join(',');
}

/**
 * What the current grid makes, or `null`.
 *
 * @param grid One entry per cell, `null` where empty. Longer or shorter than
 * {@link CRAFT_SLOTS} is not rejected — the caller is a UI, and a grid that is the wrong size
 * simply matches nothing.
 */
export function matchRecipe(grid: readonly (ItemKind | null)[]): Recipe | null {
  const have = sortedKinds(grid);
  if (have === '') {
    return null;
  }
  for (const recipe of RECIPES) {
    if (sortedKinds(recipe.inputs) === have) {
      return recipe;
    }
  }
  return null;
}

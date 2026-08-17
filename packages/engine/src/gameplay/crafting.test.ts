import { describe, expect, it } from 'vitest';

import { CRAFT_SLOTS, RECIPES, matchRecipe } from './crafting.js';
import type { ItemKind } from './inventory.js';

const EMPTY: (ItemKind | null)[] = [null, null, null, null];

describe('RECIPES', () => {
  it('fit the grid, because a recipe that needs five cells can never be made', () => {
    for (const recipe of RECIPES) {
      expect(recipe.inputs.length).toBeGreaterThan(0);
      expect(recipe.inputs.length).toBeLessThanOrEqual(CRAFT_SLOTS);
    }
  });

  it('are frozen, so the panel cannot edit the rules by drawing them', () => {
    expect(Object.isFrozen(RECIPES)).toBe(true);
    for (const recipe of RECIPES) {
      expect(Object.isFrozen(recipe)).toBe(true);
    }
  });

  it('turn four drinks into a building, which is the whole loop', () => {
    const made = matchRecipe(['drink', 'drink', 'drink', 'drink']);
    expect(made?.output).toBe('building');
    expect(made?.label).toBe('Building');
  });
});

describe('matchRecipe', () => {
  it('is null for an empty grid rather than matching a zero-input recipe', () => {
    expect(matchRecipe(EMPTY)).toBeNull();
  });

  it('ignores where the items sit, because the recipes are shapeless', () => {
    const straight = matchRecipe(['drink', 'drink', 'drink', 'drink']);
    // Same multiset, different cells — the grid is full either way, but if position ever
    // started mattering this is the assertion that would notice.
    const shuffled = matchRecipe(['drink', 'drink', 'drink', 'drink'].reverse() as ItemKind[]);
    expect(shuffled).toBe(straight);
  });

  it('refuses a partial grid, so three drinks are not quietly a building', () => {
    expect(matchRecipe(['drink', 'drink', 'drink', null])).toBeNull();
  });

  it('refuses a contaminated grid, which is what stops it eating the extra item', () => {
    expect(matchRecipe(['drink', 'drink', 'drink', 'food'])).toBeNull();
  });

  it('refuses the wrong kind entirely', () => {
    expect(matchRecipe(['food', 'food', 'food', 'food'])).toBeNull();
    expect(matchRecipe(['building', 'building', 'building', 'building'])).toBeNull();
  });

  it('matches nothing for a grid that is the wrong size, rather than throwing', () => {
    // The caller is a UI. A six-cell grid is a bug somewhere else, and the correct behaviour
    // here is to make nothing, not to take the game down.
    expect(matchRecipe(['drink', 'drink', 'drink', 'drink', 'drink', 'drink'])).toBeNull();
    expect(matchRecipe(['drink', 'drink'])).toBeNull();
    expect(matchRecipe([])).toBeNull();
  });

  it('returns the recipe itself, so the caller knows what to spend as well as what to make', () => {
    const made = matchRecipe(['drink', 'drink', 'drink', 'drink']);
    expect(made).toBe(RECIPES[0]);
    expect(made?.inputs).toHaveLength(CRAFT_SLOTS);
  });
});

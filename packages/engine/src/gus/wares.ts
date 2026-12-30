/**
 * What Gus's sells, for how much, and what becomes of it. Everything is one of a kind: it is on
 * the shelf or in the basket.
 */

import type { ItemKind } from '../gameplay/inventory.js';

export type WareId =
  | 'olive'
  | 'tomato'
  | 'avocado'
  | 'strawberries'
  | 'sourdough'
  | 'eggs'
  | 'cheese'
  | 'sandwich'
  | 'juice'
  | 'oatMilk'
  | 'ice'
  | 'wine';

/**
 * Into the bag as an {@link ItemKind}, drunk on the spot, or gone before anybody is home. Juice is
 * not a `drink`: those make people drunk.
 */
export type Fate = Extract<ItemKind, 'food' | 'drink'> | 'sip' | 'melts';

export interface Grocery {
  readonly id: WareId;
  readonly name: string;
  /** Whole dollars, before anybody has looked at it. */
  readonly dollars: number;
  readonly fate: Fate;
}

const grocery = (id: WareId, name: string, dollars: number, fate: Fate): Grocery =>
  Object.freeze({ id, name, dollars, fate });

export const GROCERIES: readonly Grocery[] = Object.freeze([
  grocery('tomato', 'One heirloom tomato', 38, 'food'),
  grocery('avocado', 'Avocado, ripe today only', 44, 'food'),
  grocery('strawberries', 'Three strawberries', 57, 'food'),
  grocery('sourdough', 'Sourdough, with a past', 64, 'food'),
  grocery('eggs', 'Six eggs, on first-name terms', 89, 'food'),
  grocery('olive', 'Olive', 21, 'food'),
  grocery('sandwich', 'Half a sandwich', 58, 'food'),
  grocery('cheese', 'Cheese, the good end', 140, 'food'),
  grocery('juice', 'Juice, pressed without raising a voice', 49, 'sip'),
  grocery('oatMilk', 'Oat milk, single oat', 36, 'sip'),
  grocery('ice', 'Ice, locally sourced', 75, 'melts'),
  grocery('wine', 'Wine, seen the ocean', 220, 'drink'),
]);

const BY_ID: ReadonlyMap<WareId, Grocery> = new Map(GROCERIES.map((one) => [one.id, one]));

export function groceryOf(id: WareId): Grocery {
  const found = BY_ID.get(id);
  if (found === undefined) throw new Error(`Gus has never heard of ${id}.`);
  return found;
}

/** What was eaten where it was bought, and how much good it does. */

export interface Meal {
  /** `drink` goes to the head. */
  readonly item: 'food' | 'drink' | 'coffee';
  readonly name: string;
  readonly dollars: number;
}

/** What anything out of a glass or a cup is worth, from the bag or at a table. */
export const DRINK_HEALTH = 10;
const SNACK_HEALTH = 20;
const FEAST_HEALTH = 50;

/** A burrito out of the bag is 28: a plate of eight dollars does the same, and a feast does more. */
export function mealHealth({ item, dollars }: Meal): number {
  if (item !== 'food') return DRINK_HEALTH;
  return Math.min(FEAST_HEALTH, SNACK_HEALTH + Math.max(0, Math.round(dollars)));
}

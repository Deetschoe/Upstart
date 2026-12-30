/**
 * The till at Gus's. A bill is the shopping and then everything else, and it is paid in one go or
 * not at all: also in instalments, which are four payments, all of them now.
 */

import type { Inventory } from '../gameplay/inventory.js';
import type { Wallet } from '../gameplay/wallet.js';
import { groceryOf, type WareId } from './wares.js';

export interface Line {
  readonly name: string;
  readonly dollars: number;
  /** On the lines that can be taken off again. */
  readonly ware?: WareId;
}

/** What is not on any shelf. Whole dollars, like all the money in the city. */
const EXTRAS: readonly { readonly name: string; readonly of: (goods: number) => number }[] =
  Object.freeze([
    { name: 'Paper bag', of: () => 4 },
    { name: 'Air, conditioned', of: () => 3 },
    { name: 'Chalk', of: () => 2 },
    { name: 'City mandate 6%', of: (goods: number) => Math.ceil(goods * 0.06) },
    { name: 'Tip, already added', of: (goods: number) => Math.ceil(goods * 0.2) },
    { name: 'This receipt, by the metre', of: () => 5 },
  ]);

/** Nothing bought is nothing owed: the extras come with the first thing. */
export function billOf(wares: readonly WareId[], priceOf: (ware: WareId) => number): Line[] {
  if (wares.length === 0) return [];
  const shopping = wares.map((ware) => ({
    name: groceryOf(ware).name,
    dollars: priceOf(ware),
    ware,
  }));
  const goods = totalOf(shopping);
  return [...shopping, ...EXTRAS.map(({ name, of }) => ({ name, dollars: of(goods) }))];
}

export const totalOf = (lines: readonly Line[]): number =>
  lines.reduce((sum, { dollars }) => sum + dollars, 0);

export const PAYMENTS = 4;
/** What it costs not to pay it all at once. */
const PLAN_FEE = 0.24;

export interface Plan {
  readonly each: number;
  readonly dollars: number;
}

export function planFor(total: number): Plan {
  const each = Math.ceil((total * (1 + PLAN_FEE)) / PAYMENTS);
  return { each, dollars: each * PAYMENTS };
}

export type Paid =
  | { readonly kind: 'paid'; readonly dollars: number }
  /** Nothing has been taken, and nothing given. */
  | { readonly kind: 'short'; readonly by: number }
  /** The same: the bag is full, and the wine is not for drinking at the till. */
  | { readonly kind: 'noRoom' };

export interface Customer {
  readonly wallet: Pick<Wallet, 'dollars' | 'spend'>;
  readonly inventory: Pick<Inventory, 'add' | 'full'>;
  /** Had on the spot: what is drunk here, and what does not fit in the bag. */
  eat(): void;
}

/** Takes the money and hands over the shopping, or does neither. */
export function pay(lines: readonly Line[], dollars: number, by: Customer): Paid {
  const fates = lines.flatMap(({ ware }) => (ware === undefined ? [] : [groceryOf(ware).fate]));
  const hasWine = fates.includes('drink');
  if (hasWine && by.inventory.full) return { kind: 'noRoom' };
  if (!by.wallet.spend(dollars)) return { kind: 'short', by: dollars - by.wallet.dollars };
  // First, while there is a place for it.
  if (hasWine) by.inventory.add('drink');
  for (const fate of fates) {
    if (fate === 'sip' || (fate === 'food' && !by.inventory.add('food'))) by.eat();
  }
  return { kind: 'paid', dollars };
}

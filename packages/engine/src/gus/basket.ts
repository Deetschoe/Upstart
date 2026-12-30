/**
 * A visit to Gus's in numbers: what is in the basket, and prices that go up while somebody looks
 * at them. Nothing here is money yet: that is `bill.ts`.
 */

import { groceryOf, type WareId } from './wares.js';

/** A look this long costs another step. */
export const TICK_S = 1.1;
/** Of the first price, whatever happens. */
export const DEAREST = 2;
const STEP = 0.04;

/** What it costs after being looked at for so long. */
export function priceAfter(dollars: number, lookedS: number): number {
  const step = Math.max(1, Math.round(dollars * STEP));
  const steps = Math.floor(Math.max(0, lookedS) / TICK_S);
  return Math.min(dollars * DEAREST, dollars + steps * step);
}

export interface Basket {
  /** In the order they went in. */
  readonly wares: readonly WareId[];
  readonly dollars: number;
  priceOf(id: WareId): number;
  has(id: WareId): boolean;
  /** Looks at one for a moment. True when that made it dearer. */
  look(id: WareId, deltaS: number): boolean;
  /** Off the shelf, or back onto it. True when it is now in the basket. */
  toggle(id: WareId): boolean;
  putBack(id: WareId): void;
  /** All of it back on the shelves. The prices stay where they got to. */
  empty(): void;
}

export function createBasket(): Basket {
  const lookedS = new Map<WareId, number>();
  let wares: readonly WareId[] = [];

  const priceOf = (id: WareId): number => priceAfter(groceryOf(id).dollars, lookedS.get(id) ?? 0);
  const putBack = (id: WareId): void => {
    wares = wares.filter((other) => other !== id);
  };

  return {
    get wares() {
      return wares;
    },
    get dollars() {
      return wares.reduce((sum, id) => sum + priceOf(id), 0);
    },
    priceOf,
    has: (id) => wares.includes(id),
    look(id, deltaS): boolean {
      const before = priceOf(id);
      lookedS.set(id, (lookedS.get(id) ?? 0) + Math.max(0, deltaS));
      return priceOf(id) > before;
    },
    toggle(id): boolean {
      if (wares.includes(id)) {
        putBack(id);
        return false;
      }
      wares = [...wares, id];
      return true;
    },
    putBack,
    empty(): void {
      wares = [];
    },
  };
}

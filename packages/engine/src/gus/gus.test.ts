import { describe, expect, it, vi } from 'vitest';

import { createInventory } from '../gameplay/inventory.js';
import { createWallet } from '../gameplay/wallet.js';
import { fromDoor } from '../places/wall-foot.js';
import { createBasket, DEAREST, priceAfter, TICK_S } from './basket.js';
import { billOf, pay, PAYMENTS, planFor, totalOf } from './bill.js';
import { frontOf, GUS_DOOR, GUS_FRONT, GUS_WALL, outside, pavementAt } from './site.js';
import { GROCERIES } from './wares.js';

/** What the dearest meal anywhere else in the city costs. */
const ELSEWHERE = 19;

const customer = (dollars: number) => {
  const wallet = createWallet(null);
  wallet.topUp(dollars, true);
  return { wallet, inventory: createInventory(), eat: vi.fn<() => void>() };
};
const ofBasket = (basket: ReturnType<typeof createBasket>) => billOf(basket.wares, basket.priceOf);

describe('the front of the shop', () => {
  it('has its door in the middle of the wall and faces 4th Street', () => {
    const { left, right } = GUS_WALL;
    expect(GUS_DOOR.x).toBeCloseTo((left.x + right.x) / 2);
    expect(fromDoor(GUS_DOOR, left.x, left.z).along).toBeCloseTo(-GUS_FRONT.widthM / 2);
    expect(fromDoor(GUS_DOOR, right.x, right.z).out).toBeCloseTo(0);
    expect(outside(0, 3).x).toBeLessThan(GUS_DOOR.x - 2.9);
    expect(GUS_FRONT.widthM).toBeGreaterThan(12);
  });

  it('knows how the pavement climbs', () => {
    const { left, right } = GUS_WALL;
    const half = GUS_FRONT.widthM / 2;
    expect(pavementAt(half) - pavementAt(-half)).toBeCloseTo(right.y - left.y);
  });

  it('goes wherever the two points go', () => {
    const { door, slope, widthM } = frontOf({
      left: { x: 0, z: 10, y: 4 },
      right: { x: 12, z: 10, y: 4 },
    });
    expect(door).toEqual({ x: 6, z: 10, headingRad: Math.atan2(-0, 12) });
    expect([slope, widthM]).toEqual([0, 12]);
  });
});

describe('prices', () => {
  it('are absurd, whole, and only ever go up while somebody looks', () => {
    for (const { dollars } of GROCERIES) {
      expect(Number.isSafeInteger(dollars)).toBe(true);
      expect(dollars).toBeGreaterThan(ELSEWHERE);
      let last = 0;
      for (let s = 0; s < 200; s += 0.7) {
        const now = priceAfter(dollars, s);
        expect(now).toBeGreaterThanOrEqual(last);
        expect(Number.isSafeInteger(now)).toBe(true);
        last = now;
      }
      expect(last).toBe(dollars * DEAREST);
    }
  });

  it('say so when they have just gone up', () => {
    const basket = createBasket();
    expect(basket.look('ice', TICK_S * 0.6)).toBe(false);
    expect(basket.look('ice', TICK_S * 0.6)).toBe(true);
    expect(basket.priceOf('ice')).toBeGreaterThan(75);
    expect(basket.priceOf('wine')).toBe(220);
  });
});

describe('the basket', () => {
  it('takes one of everything, and everything back', () => {
    const basket = createBasket();
    for (const { id } of GROCERIES) expect(basket.toggle(id)).toBe(true);
    expect(basket.wares).toHaveLength(GROCERIES.length);
    expect(basket.dollars).toBe(GROCERIES.reduce((sum, { dollars }) => sum + dollars, 0));
    expect(basket.toggle('olive')).toBe(false);
    expect(basket.has('olive')).toBe(false);
    basket.putBack('wine');
    basket.putBack('wine');
    expect(basket.wares).toHaveLength(GROCERIES.length - 2);
    basket.empty();
    expect([basket.wares.length, basket.dollars]).toEqual([0, 0]);
  });
});

describe('the bill', () => {
  it('is nothing for nothing, and more than the shelves for anything', () => {
    const basket = createBasket();
    expect(ofBasket(basket)).toEqual([]);
    basket.toggle('olive');
    const lines = ofBasket(basket);
    expect(totalOf(lines)).toBeGreaterThan(basket.dollars);
    expect(lines.every(({ dollars }) => Number.isSafeInteger(dollars) && dollars > 0)).toBe(true);
  });

  it('is dearer in instalments', () => {
    for (const total of [1, 37, 412, 9_999]) {
      const plan = planFor(total);
      expect(plan.dollars).toBe(plan.each * PAYMENTS);
      expect(plan.dollars).toBeGreaterThan(total);
    }
  });

  it('takes the money and fills the bag', () => {
    const by = customer(1_000);
    const basket = createBasket();
    for (const id of ['cheese', 'wine', 'juice', 'ice'] as const) basket.toggle(id);
    const total = totalOf(ofBasket(basket));
    expect(pay(ofBasket(basket), total, by)).toEqual({ kind: 'paid', dollars: total });
    expect(by.wallet.dollars).toBe(1_000 - total);
    expect(by.inventory.slots.filter((item) => item !== null)).toEqual(['drink', 'food']);
    // The juice went down at the till. The ice went by itself.
    expect(by.eat).toHaveBeenCalledTimes(1);
  });

  it('takes nothing and gives nothing when the money is not there', () => {
    const by = customer(30);
    const basket = createBasket();
    basket.toggle('eggs');
    const total = totalOf(ofBasket(basket));
    expect(pay(ofBasket(basket), total, by)).toEqual({ kind: 'short', by: total - 30 });
    expect([by.wallet.dollars, by.inventory.count]).toEqual([30, 0]);
    expect(by.eat).not.toHaveBeenCalled();
  });

  it('has it eaten at the till with a full bag, and keeps the wine from being lost', () => {
    const by = customer(5_000);
    while (!by.inventory.full) by.inventory.add('food');
    const basket = createBasket();
    basket.toggle('tomato');
    expect(pay(ofBasket(basket), 60, by).kind).toBe('paid');
    expect(by.eat).toHaveBeenCalledTimes(1);
    basket.toggle('wine');
    const before = by.wallet.dollars;
    expect(pay(ofBasket(basket), 400, by)).toEqual({ kind: 'noRoom' });
    expect(by.wallet.dollars).toBe(before);
  });

  it('never leaves anybody owing, whatever is bought and however', () => {
    for (let dollars = 0; dollars < 1_200; dollars += 7) {
      const by = customer(dollars);
      const basket = createBasket();
      GROCERIES.forEach(({ id }, n) => {
        if ((dollars + n) % 3 !== 0) return;
        basket.look(id, dollars % 11);
        basket.toggle(id);
        const total = totalOf(ofBasket(basket));
        pay(ofBasket(basket), dollars % 2 === 0 ? total : planFor(total).dollars, by);
        expect(by.wallet.dollars).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('leaves somebody who already owes something exactly where they were', () => {
    const by = customer(0);
    by.wallet.fine(50);
    const basket = createBasket();
    basket.toggle('olive');
    expect(pay(ofBasket(basket), 40, by)).toEqual({ kind: 'short', by: 90 });
    expect(by.wallet.dollars).toBe(-50);
  });
});

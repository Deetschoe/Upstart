import { describe, expect, it } from 'vitest';

import { createWallet } from '../gameplay/wallet.js';
import { createSharedMoney } from './shared-money.js';

describe('one amount of money with two keepers', () => {
  it('writes a fine down as one, beside what was spent, and owes what is missing', () => {
    const lines: (readonly [number, string])[] = [];
    const bank = {
      dollars: 30,
      moved(by: number, text: string): void {
        this.dollars += by;
        lines.push([by, text]);
      },
    };
    const wallet = createWallet(null);
    const money = createSharedMoney(wallet, bank, 'career');
    money.share();
    expect(lines).toEqual([]);
    wallet.spend(6);
    wallet.fine(50);
    money.share();
    money.share();
    expect(lines).toEqual([
      [-50, 'Fine, San Francisco Police'],
      [-6, 'Spent in the city'],
    ]);
    expect([wallet.dollars, bank.dollars]).toEqual([-26, -26]);
  });
});

/**
 * One amount of money with two keepers: the wallet the city is paid from, and the career that
 * pays wages, writes the bank's list and is saved.
 *
 * Which pocket the wallet is, is the mode's: a career has its own and never opens the one that
 * Online Mode spends from.
 */

import type { Wallet } from '../gameplay/wallet.js';
import type { CareerDirector } from './contract.js';

export interface SharedMoney {
  /** Tells each what the other earned or spent since the last time. Every frame. */
  share(): void;
}

export function createSharedMoney(
  wallet: Wallet,
  director: Pick<CareerDirector, 'dollars' | 'moved'>,
  kind: 'career' | 'free',
): SharedMoney {
  // At the start one of the two is right: the bank in a career, the player's own purse elsewhere.
  if (kind === 'career') wallet.use('career');
  else director.moved(wallet.dollars - director.dollars, 'Your own money');
  wallet.topUp(director.dollars, true);
  /** What both held when they last agreed. */
  let agreed = director.dollars;
  let refunded = wallet.refunded;
  let fined = wallet.fined;

  return {
    share(): void {
      const back = wallet.refunded - refunded;
      if (back !== 0) director.moved(back, 'Given back', true);
      refunded = wallet.refunded;
      const fine = wallet.fined - fined;
      if (fine !== 0) director.moved(-fine, 'Fine, San Francisco Police');
      fined = wallet.fined;
      const moved = wallet.dollars - agreed - back + fine;
      if (moved !== 0) director.moved(moved, moved < 0 ? 'Spent in the city' : 'Made in the city');
      if (director.dollars === agreed && moved === 0 && back === 0 && fine === 0) return;
      agreed = director.dollars;
      wallet.topUp(agreed, true);
    },
  };
}

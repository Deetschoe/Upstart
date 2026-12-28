/**
 * Money, in whole dollars, kept between visits.
 *
 * One pocket for the whole city: the laptop fills it, and the café, the shops, a robotaxi and
 * the airline empty it. The rest of the game only ever sees whole dollars, so nothing here has
 * to round.
 */

export const WALLET_KEY = 'upstart.wallet';

/** Enough for a coffee, a ride and a ticket, so nobody has to work before they can play. */
export const STARTING_DOLLARS = 240;

/** What an afternoon at a café table costs, whichever café. */
export const LATTE_DOLLARS = 6;
/** What the corner store pays for a can brought back. */
export const CAN_DOLLARS = 2;

/** The story is about having none, so it has a pocket of its own and leaves the other alone. */
export const STORY_WALLET_KEY = 'upstart.story.wallet';

export type Purse = 'own' | 'story' | 'career';

const PURSES: Readonly<
  Record<Purse, { readonly key: string | null; readonly startsWith: number }>
> = Object.freeze({
  own: { key: WALLET_KEY, startsWith: STARTING_DOLLARS },
  story: { key: STORY_WALLET_KEY, startsWith: 0 },
  // Kept in the career's own save, with the days and debts it belongs to. Never twice.
  career: { key: null, startsWith: 0 },
});

type WalletStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface Wallet {
  readonly dollars: number;
  earn(amount: number): void;
  /** Money that was the player's before: a fare for a ride that did not happen. */
  refund(amount: number): void;
  /** All that was given back since the game began, so that nobody takes it for earnings. */
  readonly refunded: number;
  /** False, and nothing taken, when there is not enough. */
  spend(amount: number): boolean;
  /** Taken whether or not it is there. What is missing is owed, and the next income pays it. */
  fine(amount: number): void;
  /** All the fines since the game began, for whoever writes the bank's list. */
  readonly fined: number;
  /** Brings it up to this much, or to exactly this much. */
  topUp(dollars: number, exact?: boolean): void;
  /** Swaps pockets. Everybody who holds the wallet goes on holding it. */
  use(purse: Purse): void;
  /** Called after every change. Returns the way to stop listening. */
  watch(listener: (dollars: number) => void): () => void;
}

function browserStorage(): WalletStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on the property itself. The money then lasts one visit.
    return null;
  }
}

export function createWallet(storage: WalletStorage | null = browserStorage()): Wallet {
  let purse: Purse = 'own';
  let dollars = read();

  function read(): number {
    const { key, startsWith } = PURSES[purse];
    try {
      const saved = Number((key === null ? null : storage?.getItem(key)) ?? Number.NaN);
      if (Number.isSafeInteger(saved)) return saved;
    } catch {
      // As above: unreadable is the same as new.
    }
    return startsWith;
  }

  let refunded = 0;
  let fined = 0;
  const listeners = new Set<(dollars: number) => void>();

  function change(by: number): void {
    dollars += by;
    const { key } = PURSES[purse];
    try {
      if (key !== null) storage?.setItem(key, String(dollars));
    } catch {
      // Full or blocked. The balance on screen is still right.
    }
    tell();
  }

  function tell(): void {
    for (const listener of listeners) listener(dollars);
  }

  return {
    get dollars(): number {
      return dollars;
    },
    earn(amount): void {
      if (amount > 0) change(Math.round(amount));
    },
    refund(amount): void {
      if (amount <= 0) return;
      refunded += Math.round(amount);
      change(Math.round(amount));
    },
    get refunded(): number {
      return refunded;
    },
    spend(amount): boolean {
      const cost = Math.round(amount);
      // Nothing is what somebody with debts can still pay.
      if (cost < 0 || (cost > 0 && cost > dollars)) return false;
      if (cost > 0) change(-cost);
      return true;
    },
    fine(amount): void {
      if (amount <= 0) return;
      fined += Math.round(amount);
      change(-Math.round(amount));
    },
    get fined(): number {
      return fined;
    },
    topUp(wanted, exact = false): void {
      if (exact ? dollars !== wanted : dollars < wanted) change(wanted - dollars);
    },
    use(next): void {
      if (next === purse) return;
      purse = next;
      dollars = read();
      tell();
    },
    watch(listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

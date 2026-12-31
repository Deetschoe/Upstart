/**
 * The card for the gates, and what it owes. Kept beside the money of whoever is playing, one for
 * each purse, so a career does not ride on what was bought in the open city.
 */

import { fareOf, LEAST_FARE, LOST_FARE } from './line.js';
import { max, min, roundOf } from './numbers.js'; // prettier-ignore

export type Purse = 'own' | 'story' | 'career';

export interface CardStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Why a gate opens or does not. */
export type Tap =
  | { readonly kind: 'in'; readonly left: number }
  | { readonly kind: 'out'; readonly fare: number; readonly left: number }
  | { readonly kind: 'none' }
  | { readonly kind: 'short'; readonly left: number }
  /** Nobody saw this card come in, and there is not enough on it for the longest way. */
  | { readonly kind: 'lost' };

export interface Card {
  /** Whether there is one at all. */
  readonly isThere: boolean;
  /** May be below nought: the way out opens for whoever is a little short, once. */
  readonly dollars: number;
  /** Where it was last held to a gate on the way in. */
  readonly inAt: number | null;
  topUp(dollars: number): void;
  /** What a gate says to it. Nothing is taken before whoever holds it has gone through. */
  read(station: number, isIn: boolean): Tap;
  /** Through the gate: notes where they got in, or takes the fare. */
  tapIn(station: number): Tap;
  tapOut(station: number): Tap;
  use(purse: Purse): void;
}

const KEY = 'upstart.bart.card';

function browserStorage(): CardStorage | null {
  try {
    return window.localStorage;
  } catch {
    // Turned off by the browser. The card lasts as long as the page then.
    return null;
  }
}

export function createCard(purse: Purse, storage: CardStorage | null = browserStorage()): Card {
  let key = '';
  let dollars: number | null = null;
  let inAt: number | null = null;

  function use(next: Purse): void {
    key = `${KEY}.${next}`;
    dollars = null;
    inAt = null;
    let text: string | null;
    try {
      text = storage?.getItem(key) ?? null;
    } catch {
      return;
    }
    const [value, at] = (text ?? '').split('@').map(Number);
    if (text === null || value === undefined || !Number.isFinite(value)) return;
    dollars = max(-LOST_FARE * 2, min(999, roundOf(value)));
    if (at !== undefined && Number.isInteger(at) && at >= 0 && at <= 8) inAt = at;
  }
  function keep(): void {
    try {
      storage?.setItem(key, `${String(dollars ?? 0)}${inAt === null ? '' : `@${String(inAt)}`}`);
    } catch {
      // Full, or forbidden. It still works until the page is closed.
    }
  }
  use(purse);

  function read(station: number, isIn: boolean): Tap {
    if (dollars === null) return { kind: 'none' };
    if (isIn) return { kind: dollars < LEAST_FARE ? 'short' : 'in', left: dollars };
    if (inAt === null && dollars < LOST_FARE) return { kind: 'lost' };
    const fare = inAt === null ? LOST_FARE : fareOf(inAt, station);
    return { kind: 'out', fare, left: dollars - fare };
  }

  return {
    read,
    get isThere() {
      return dollars !== null;
    },
    get dollars() {
      return dollars ?? 0;
    },
    get inAt() {
      return inAt;
    },
    topUp(by): void {
      dollars = (dollars ?? 0) + by;
      keep();
    },
    tapIn(station): Tap {
      const it = read(station, true);
      if (it.kind === 'in') {
        inAt = station;
        keep();
      }
      return it;
    },
    tapOut(station): Tap {
      const it = read(station, false);
      if (it.kind === 'out') {
        dollars = it.left;
        inAt = null;
        keep();
      }
      return it;
    },
    use,
  };
}

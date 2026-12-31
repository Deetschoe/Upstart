/**
 * Buying and selling: what the phone shows and what is agreed there. Where the vehicles stand is
 * the layer's business, which asks here who sells what and tells what was handed over.
 */

import type { StoryStorage } from '../gameplay/story-save.js';
import {
  attempt,
  emptyGarage,
  parseGarage,
  withHaggle,
  withoutOwned,
  withOwned,
  withTaken,
  type Garage,
  type Haggle,
  type OwnedVehicle,
} from './garage-save.js';
import { answerTo, dice, listingsOn, resaleOf, type Listing } from './market.js';
import { usedModel } from './used-models.js';

/** So long a seller keeps something for whoever said they would come. */
const KEPT_DAYS = 2;
/** For the truck. Whoever has less pays what they have. */
export const TOW_DOLLARS = 15;

export type TowTo = 'here' | 'home';

export interface MarketDesk {
  /** Rises when anything on the page has changed. */
  readonly version: number;
  readonly garage: Garage;
  listings(): readonly Listing[];
  /** What the one offer they had came to, `null` while they still have it. */
  haggleOf(listing: Listing): Haggle | null;
  /** What it costs now, after everything that was said. */
  priceOf(listing: Listing): number;
  offer(listing: Listing, dollars: number): Haggle;
  /** The player says they are coming. */
  agree(listing: Listing): void;
  callOff(): void;
  /** Where it stands: the kerb if that is known, and otherwise the corner. */
  placeOf(key: string, corner: Listing['corner']): { readonly x: number; readonly z: number };
  isDriven(model: string): boolean;
  readonly hasHome: boolean;
  /** A truck brings it. False while somebody sits in it, or where there is no such place. */
  tow(model: string, to: TowTo): boolean;
  /** Sold on through the app. What came in, or `null` where that cannot be done now. */
  sell(model: string): number | null;
}

export interface Ledger {
  readonly version: number;
  readonly garage: Garage;
  listings(): readonly Listing[];
  haggleOf(listing: Listing): Haggle | null;
  priceOf(listing: Listing): number;
  offer(listing: Listing, dollars: number): Haggle;
  agree(listing: Listing): void;
  callOff(): void;
  /** Handed over: it is the player's now, and stands here. */
  bought(listing: Listing, paid: number, at: Omit<OwnedVehicle, 'model' | 'paid'>): void;
  moved(model: string, at: Omit<OwnedVehicle, 'model' | 'paid'>): void;
  /** Takes it off the books, and says what it brings. */
  sold(model: string): number;
  /** What day it is, by the clock of the mode. */
  setDay(day: number): void;
  /** Nothing owned, nothing agreed, and other adverts. */
  startOver(seed: number): void;
}

export function createLedger(storage: StoryStorage | null, key: string, seed: number): Ledger {
  let garage = parseGarage(attempt(() => storage?.getItem(key) ?? null));
  let version = 0;
  let listed: { readonly version: number; readonly list: readonly Listing[] } | null = null;

  const now = (): Garage => garage ?? emptyGarage(seed);
  /** @param isQuiet Nothing anybody reads on the page has changed. */
  function write(next: Garage, isQuiet = false): void {
    garage = next;
    if (!isQuiet) version += 1;
    attempt(() => storage?.setItem(key, JSON.stringify(next)));
  }

  /** The week's adverts, and with them the one somebody is keeping for the player. */
  function listings(): readonly Listing[] {
    if (listed?.version === version) return listed.list;
    const { day, since, seed: from, owned, deal, taken } = now();
    const gone = new Set(owned.map(({ model }) => model));
    let list = listingsOn(day - since, from, gone).filter(({ key }) => !taken.includes(key));
    if (deal !== null && !list.some((one) => one.key === deal.key)) {
      const kept = listingsOn(deal.day - since, from, gone).find((one) => one.key === deal.key);
      if (kept !== undefined) {
        // Whoever comes to that corner next, or sells something else next, waits for them.
        const isWaiting = ({ corner, seller }: Listing): boolean =>
          corner === kept.corner || seller === kept.seller;
        list = [kept, ...list.filter((one) => !isWaiting(one))];
      }
    }
    listed = { version, list };
    return list;
  }

  const haggleOf = (listing: Listing): Haggle | null =>
    now().haggles.find((one) => one.key === listing.key) ?? null;
  function priceOf(listing: Listing): number {
    const { deal } = now();
    if (deal?.key === listing.key) return deal.dollars;
    return haggleOf(listing)?.dollars ?? listing.asking;
  }

  return {
    get version() {
      return version;
    },
    get garage() {
      return now();
    },
    listings,
    haggleOf,
    priceOf,
    offer(listing, dollars): Haggle {
      const was = haggleOf(listing);
      if (was !== null) return was;
      const roll = dice(now().seed, dollars, listing.asking);
      const haggle = { key: listing.key, offer: dollars, ...answerTo(listing, dollars, roll) };
      write(withHaggle(now(), haggle));
      return haggle;
    },
    agree(listing): void {
      const { day } = now();
      const deal = { key: listing.key, model: listing.model.id, dollars: priceOf(listing), day };
      write({ ...now(), deal });
    },
    callOff(): void {
      if (now().deal !== null) write({ ...now(), deal: null });
    },
    bought(listing, paid, at): void {
      const { deal } = now();
      const isAgreed = deal?.key === listing.key;
      const taken = withTaken(now(), listing.key);
      const next = withOwned(taken, { model: listing.model.id, paid, ...at });
      write(isAgreed ? { ...next, deal: null } : next);
    },
    moved(model, at): void {
      const one = now().owned.find((each) => each.model === model);
      if (one !== undefined) write(withOwned(now(), { model, paid: one.paid, ...at }), true);
    },
    sold(model): number {
      const one = now().owned.find((each) => each.model === model);
      if (one === undefined) return 0;
      write(withoutOwned(now(), model));
      return usedModel(model) === null ? 0 : resaleOf(model, one.paid);
    },
    startOver(newSeed): void {
      write(emptyGarage(newSeed));
    },
    setDay(day): void {
      if (garage?.day === day) return;
      // The calendar went back: somebody has begun the story again, with nothing.
      if (garage === null || day < garage.day) {
        write(emptyGarage(seed, day));
        return;
      }
      const { deal } = garage;
      const isKept = deal !== null && day - deal.day <= KEPT_DAYS;
      write({ ...garage, day, deal: isKept ? deal : null });
    },
  };
}

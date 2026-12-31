/**
 * Where the second-hand vehicles, the traffic, the map and the phone meet. The layers that keep
 * them say what stands where, and the traffic draws them with its own and drives round them.
 */

import type { Car } from '../traffic/driving.js';
import type { TrafficShapes } from '../traffic/vehicle-shapes.js';
import type { MapPin } from '../ui/map-pins.js';
import type { MarketDesk } from './market-desk.js';
import type { Listing } from './market.js';

export interface MarketFleet {
  readonly cars: readonly Car[];
  /** The one the player is on or in, which cannot be in their way. */
  readonly driven: Car | null;
}

/** Whoever keeps some: the market, and the workshop that gives bicycles away. */
export type FleetOwner = 'market' | 'kitchen';

/** How many of each can be drawn at once, the nearest to the player. */
export const MOST_OF: Readonly<Record<FleetOwner, number>> = {
  market: 8,
  kitchen: 5,
};
export const MOST_MARKET_CARS = MOST_OF.market + MOST_OF.kitchen;

const NOTHING: MarketFleet = { cars: [], driven: null };
const fleets = new Map<FleetOwner, MarketFleet>();
let fleet = NOTHING;

/** The same object until something in it changes. */
export const marketFleet = (): MarketFleet => fleet;

/** @param now `null` when there are none any more. */
export function reportFleet(owner: FleetOwner, now: MarketFleet | null): void {
  if (now === null) fleets.delete(owner);
  else fleets.set(owner, now);
  const all = [...fleets.values()];
  fleet = {
    cars: all.flatMap(({ cars }) => cars),
    driven: all.find(({ driven }) => driven !== null)?.driven ?? null,
  };
}

const NO_PINS: readonly MapPin[] = [];
const pinsOf = new Map<FleetOwner, readonly MapPin[]>();
let pins = NO_PINS;

/** What is owned, on offer or found, for the map. The same array until it changes. */
export const marketPins = (): readonly MapPin[] => pins;

export function reportMarketPins(owner: FleetOwner, now: readonly MapPin[] | null): void {
  if (now === null) pinsOf.delete(owner);
  else pinsOf.set(owner, now);
  pins = pinsOf.size === 0 ? NO_PINS : [...pinsOf.values()].flat();
}

/** Something to drive, as a pin: the same one from the market and from the phone. */
export const drivePin = (
  id: string,
  name: string,
  note: string,
  { x, z }: { readonly x: number; readonly z: number },
): MapPin => ({ id, name, kind: 'spot', own: 'drive', note, x, z });

/** The way to an advert, once it is agreed. */
export const dealPin = (at: MarketDesk, listing: Listing): MapPin =>
  drivePin(
    `deal-${listing.key}`,
    listing.model.name,
    `${listing.seller.name}, $${String(at.priceOf(listing))}`,
    at.placeOf(listing.key, listing.corner),
  );

/** What one layer leaves here for another, `null` where there is none of it. */
export const told: {
  /** Buying and selling, for the phone. */
  desk: MarketDesk | null;
  /** The date on the story's card, "Monday 4 January, morning". */
  storyDate: string | null;
  /** The bodies the traffic is made of, for whoever wants to take a picture of one. */
  shapes: TrafficShapes | null;
} = { desk: null, storyDate: null, shapes: null };

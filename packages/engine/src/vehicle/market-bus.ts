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
export const MOST_OF: Readonly<Record<FleetOwner, number>> = Object.freeze({
  market: 8,
  kitchen: 5,
});
export const MOST_MARKET_CARS = MOST_OF.market + MOST_OF.kitchen;

const NOTHING: MarketFleet = Object.freeze({ cars: Object.freeze([]), driven: null });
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

const NO_PINS: readonly MapPin[] = Object.freeze([]);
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

let desk: MarketDesk | null = null;

/** Buying and selling, for the phone. `null` where there is no market. */
export const marketDesk = (): MarketDesk | null => desk;

export function reportMarketDesk(now: MarketDesk | null): void {
  desk = now;
}

let storyWhen: string | null = null;

/** The date on the story's card, "Monday 4 January, morning". `null` outside the story. */
export const storyDate = (): string | null => storyWhen;

export function reportStoryDate(when: string | null): void {
  storyWhen = when;
}

let shapes: TrafficShapes | null = null;

/** The bodies the traffic is made of, for whoever wants to take a picture of one. */
export const vehicleShapes = (): TrafficShapes | null => shapes;

export function reportVehicleShapes(now: TrafficShapes): void {
  shapes = now;
}

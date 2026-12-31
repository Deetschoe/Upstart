/**
 * Where the second-hand vehicles and the traffic meet. The layer that keeps them says what
 * stands where, and the traffic draws them with its own, drives round them and into them.
 */

import type { Car } from '../traffic/driving.js';
import type { TrafficShapes } from '../traffic/vehicle-shapes.js';

export interface MarketFleet {
  readonly cars: readonly Car[];
  /** The one the player is on or in, which cannot be in their way. */
  readonly driven: Car | null;
}

const NOTHING: MarketFleet = Object.freeze({ cars: Object.freeze([]), driven: null });

/** How many can be drawn at once: what is owned, on offer and lying about, near the player. */
export const MOST_MARKET_CARS = 12;

let fleet = NOTHING;

export const marketFleet = (): MarketFleet => fleet;

/** @param now `null` when there are none any more. The same object may be handed in rewritten. */
export function reportMarketFleet(now: MarketFleet | null): void {
  fleet = now ?? NOTHING;
}

let shapes: TrafficShapes | null = null;

/** The bodies the traffic is made of, for whoever wants to take a picture of one. */
export const vehicleShapes = (): TrafficShapes | null => shapes;

export function reportVehicleShapes(now: TrafficShapes): void {
  shapes = now;
}

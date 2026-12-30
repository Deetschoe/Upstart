/** Between the flow on the decks and the traffic of the town, which know nothing else of each other. */

import type { VehicleKind } from '../traffic/vehicles.js';

/** A car at the foot of a ramp. */
export interface Leaving {
  readonly kind: VehicleKind;
  readonly look: number;
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly mps: number;
}

let town: ((car: Leaving) => boolean) | null = null;

/** Said by the traffic once it has streets: takes a car over if there is room for it. */
export function reportTown(takes: ((car: Leaving) => boolean) | null): void {
  town = takes;
}

export const letOut = (car: Leaving): boolean => town?.(car) ?? false;

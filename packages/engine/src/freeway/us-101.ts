/**
 * Where the skyway becomes US-101. The cars on the decks (`./flow.ts`) and those in the cutting at
 * 18th Street (`../crossing/flow.ts`) are two flows on one road. They pass each other whoever comes
 * to the seam, in the same lane at the same speed, so that nobody sees that there is one.
 */

import type { VehicleKind } from '../traffic/vehicles.js';

/** The seam, in the cross sections of `../crossing/plan.ts`. */
export const SEAM_S = 8.28;
/** From the middle of the freeway to that of each half of it, where the deck begins. */
export const HALF_AT_M = 8.74;

/** Somebody who goes over from one to the other. */
export interface Passing {
  readonly kind: VehicleKind;
  readonly look: number;
  readonly mps: number;
  readonly spinRad: number;
  /** Metres from the middle of the whole freeway, on their own side of it. */
  readonly out: number;
}
/** Somebody just past the seam, whom those before it have to mind. */
export interface Beyond {
  readonly far: number;
  readonly out: number;
  readonly halfLongM: number;
  readonly halfWideM: number;
  readonly mps: number;
}
/** What each of the two offers the other. */
export interface Side {
  /** `false` if it has no car to spare for it. */
  take(one: Passing): boolean;
  /** Those who have just come over, nearest or not. */
  beyond(): readonly Beyond[];
}

let decks: Side | null = null;
let cutting: Side | null = null;
export function reportDecks(side: Side | null): void {
  decks = side;
}
export function reportCutting(side: Side | null): void {
  cutting = side;
}
export const theDecks = (): Side | null => decks;
export const theCutting = (): Side | null => cutting;

/** So far past the seam somebody still counts for those before it. */
export const BEYOND_M = 100;

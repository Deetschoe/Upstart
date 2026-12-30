/**
 * What the layers tell each other about the police.
 *
 * Traffic owns the streets, the people layer owns everybody on foot, and the police need both.
 * None of them should have to know the other two: they say here what they have, and whoever is
 * not there is `null`. With nobody listening a crime is only a sentence.
 */

import type { CharacterLook } from '../character/look.js';
import type { Walker } from '../people/walker.js';
import type { Car, Obstacle } from '../traffic/driving.js';
import type { LaneGraph } from '../traffic/lanes.js';
import type { MapPin } from '../ui/map-pins.js';
import type { Crime } from './rules.js';

/** What the traffic lends the police. */
export interface PoliceStreets {
  readonly graph: LaneGraph;
  /** The player is up on a freeway, and so is {@link graph}. */
  readonly isUp: boolean;
  /** Everybody else's cars. They are asked to make way. */
  readonly traffic: readonly Car[];
  /** Whatever stands or walks about near the player, this frame. */
  readonly obstacles: readonly Obstacle[];
  /** Whether something this size at a point could be on screen. */
  sees(x: number, y: number, z: number, radiusM: number): boolean;
  /** Not in a house, and not where the world knows there is no road. */
  isOpenRoad(x: number, z: number): boolean;
  /** Takes away every car that was not the player's to take. */
  confiscate(): void;
}

/** What the people layer lends them. */
export interface Officers {
  /** Puts an officer on the street, on duty. `null` before there are any people. */
  deploy(x: number, z: number, headingRad: number, look: CharacterLook): Walker | null;
  recall(who: Walker): void;
  /** Another world forgets everybody. Theirs is gone with the rest. */
  isThere(who: Walker): boolean;
}

/** They have the player, and this is what it costs. For whoever keeps the money and the days. */
export interface Arrest {
  readonly fineDollars: number;
}

const NO_CARS: readonly Car[] = Object.freeze([]);
const NO_PINS: readonly MapPin[] = Object.freeze([]);

let onCrime: ((crime: Crime) => void) | null = null;
let streets: PoliceStreets | null = null;
let officers: Officers | null = null;
let cars: readonly Car[] = NO_CARS;
let pins: readonly MapPin[] = NO_PINS;
let stars = 0;
let isHeld = false;
const onArrest = new Set<(arrest: Arrest) => void>();

/** Says that the player has done something. Who cares about it is not the teller's business. */
export function reportCrime(crime: Crime): void {
  onCrime?.(crime);
}

export function listenForCrimes(listener: ((crime: Crime) => void) | null): void {
  onCrime = listener;
}

export function reportPoliceStreets(to: PoliceStreets | null): void {
  streets = to;
}

export function policeStreets(): PoliceStreets | null {
  return streets;
}

export function reportOfficers(to: Officers | null): void {
  officers = to;
}

export function policeOfficers(): Officers | null {
  return officers;
}

/** The police cars, live. Empty for as long as nobody is wanted. */
export function policeCars(): readonly Car[] {
  return cars;
}

export function reportPoliceCars(list: readonly Car[] | null): void {
  cars = list ?? NO_CARS;
}

export function reportStars(count: number): void {
  stars = count;
}

/** `0` for somebody nobody is looking for. */
export function wantedStars(): number {
  return stars;
}

/** Where they are, for the map. The same array until one of them has moved. */
export function policePins(): readonly MapPin[] {
  return pins;
}

export function reportPolicePins(list: readonly MapPin[] | null): void {
  pins = list ?? NO_PINS;
}

/** From the hand on the shoulder until the slip of paper is put away. Nothing else is asked then. */
export function isInCustody(): boolean {
  return isHeld;
}

export function reportCustody(is: boolean): void {
  isHeld = is;
}

export function whenArrested(listener: (arrest: Arrest) => void): () => void {
  onArrest.add(listener);
  return () => {
    onArrest.delete(listener);
  };
}

export function reportArrest(arrest: Arrest): void {
  for (const listener of onArrest) listener(arrest);
}

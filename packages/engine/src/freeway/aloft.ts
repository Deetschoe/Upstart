/** Who is up on a deck. For the traffic of the streets below, which goes by `x` and `z` alone. */

import { lookoutAt } from './lookout.js';
import { BAY, decksAt, depthOf, placeOn } from './plan.js';

/** With so much air below them a car passes underneath, metres. */
const OVERHEAD_M = 3;
const ON_IT_M = 1.6;
/** Somebody on foot goes under a deck with this much room, and not where a ramp comes down. */
const HEADROOM_M = 2.4;

let carY: number | null = null;
let level: number | null = null;

/**
 * Asks for the ground as somebody at height `y` finds it, and not as the player does: a police car
 * up on a deck, a car that was left there, a friend's.
 */
export function atLevel<T>(y: number, ask: () => T): T {
  const before = level;
  level = y;
  try {
    return ask();
  } finally {
    level = before;
  }
}
/** The height that is being asked for, or `null` for the player's own. */
export const levelAsked = (): number | null => level;

interface Ground {
  groundAt(x: number, z: number): number;
  streetAt(x: number, z: number): number;
  wheelAt?(x: number, z: number): number;
}
/** The same host for what belongs to the street: people, birds, bins. None of it goes up with the player. */
export function onStreet<H extends Ground>(host: H): H {
  const below = Object.create(host) as H;
  const ground: Ground = {
    groundAt: (x, z) => atLevel(-Infinity, () => host.groundAt(x, z)),
    streetAt: (x, z) => atLevel(-Infinity, () => host.streetAt(x, z)),
    wheelAt: (x, z) => atLevel(-Infinity, () => (host.wheelAt ?? host.streetAt)(x, z)),
  };
  return Object.assign(below, ground);
}

/** Said by `layers/freeway-layer.ts`, which remembers where the player has left it. */
export function reportCarHeight(y: number | null): void {
  carY = y;
}
export const carHeight = (): number | null => carY;

/** What drives on the decks near the player, for whoever has to get past it. */
export interface DeckCar {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly mps: number;
  readonly isAway: boolean;
}
let onDecks: readonly DeckCar[] = [];
export function reportDeckCars(cars: readonly DeckCar[]): void {
  onDecks = cars;
}
export const deckCarsNow = (): readonly DeckCar[] => onDecks;

export function isAloft(x: number, y: number | null, z: number): boolean {
  if (y === null || y === -Infinity) return false;
  let is = false;
  decksAt(x, z, (at) => (is ||= Math.abs(at.y - y) < ON_IT_M && at.y - at.ground > OVERHEAD_M));
  return is;
}

/** Whether the loop on the island is here, which is the freeway still, but lies on the ground. */
export function isOnLoop(x: number, z: number): boolean {
  let is = false;
  decksAt(x, z, ({ road }) => (is ||= road === BAY.loop));
  return is;
}

/** Up on the freeway, or on the island at the end of it: no street of the city leads to whoever is there. */
export const isOffStreets = (x: number, y: number | null, z: number): boolean =>
  isAloft(x, y, z) || isOnLoop(x, z) || lookoutAt(x, z) !== null;

/** Whether a deck passes over a place high enough for the street to go on below it. */
export function isUnderDeck(x: number, z: number): boolean {
  let is = false;
  decksAt(x, z, (at) => (is ||= at.y - at.ground > OVERHEAD_M));
  return is;
}

/** Whether a ramp lies here, or a deck so low that nobody on foot gets under it. */
export function isRampAt(x: number, z: number): boolean {
  let is = false;
  decksAt(
    x,
    z,
    ({ road, s, y, ground }) => (is ||= y - depthOf(placeOn(road, s)) - ground < HEADROOM_M),
    0.5,
  );
  return is;
}

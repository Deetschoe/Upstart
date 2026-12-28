/**
 * Where everybody is, for the parts of the game that have to mind them.
 *
 * The party keeps its own guests, and this is how the people layer knows not to put Gus on the
 * pavement while he is dancing. Traffic reads {@link pedestrians} to brake for somebody,
 * and {@link passingCars} is how they know not to step out in front of it.
 */

import type { CharacterLook } from '../character/look.js';
import type { PersonId } from './cast-ids.js';

export interface Pedestrian {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
}

/** Somebody else's car, for the people about to cross in front of it. */
export type Passing = Pedestrian;

/** A car somebody has got out of, or that was taken off them. It stands where it was left. */
export interface LeftCar extends Pedestrian {
  readonly y: number;
  readonly spec: { readonly lengthM: number; readonly widthM: number };
}

/** A guest at the party who can be talked to. Rewritten in place as they dance. */
export interface PartyGoer {
  readonly id: PersonId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** What the people layer does about somebody with a grievance. See `fight.ts`. */
export interface Grievances {
  provoke(who: Pedestrian): boolean;
  eject(x: number, z: number, headingRad: number, look?: CharacterLook): Pedestrian | null;
}

let grievances: Grievances | null = null;
let walking: readonly Pedestrian[] = Object.freeze([]);
let standing: readonly Pedestrian[] = Object.freeze([]);
let passing: readonly Passing[] = Object.freeze([]);
let left: readonly LeftCar[] = Object.freeze([]);
let party: readonly PartyGoer[] = Object.freeze([]);

/** Everybody on foot near the player, live: the entries move, and the list changes. */
export function pedestrians(): readonly Pedestrian[] {
  return walking;
}

/** Those of them a punch could be meant for: on their feet, and in the same room. */
export function punchable(): readonly Pedestrian[] {
  return standing;
}

export function reportPunchable(list: readonly Pedestrian[]): void {
  standing = list;
}

export function reportGrievances(to: Grievances | null): void {
  grievances = to;
}

/**
 * Gives one of {@link pedestrians} a reason to come after the player. False when nobody comes:
 * they are timid and run, or the story or a shop needs them where they are.
 */
export function provoke(who: Pedestrian): boolean {
  return grievances?.provoke(who) ?? false;
}

/**
 * Stands a driver next to the car the player has just pulled them out of. They stagger, and then
 * most of them come after the player and the rest run. `look` is who sat at the
 * wheel, so that nobody turns into somebody else on the way out. `null` before there are any people.
 */
export function ejectDriver(
  x: number,
  z: number,
  headingRad: number,
  look?: CharacterLook,
): Pedestrian | null {
  return grievances?.eject(x, z, headingRad, look) ?? null;
}

export function reportPedestrians(list: readonly Pedestrian[]): void {
  walking = list;
}

/** The traffic near the player, live in the same way. */
export function passingCars(): readonly Passing[] {
  return passing;
}

export function reportCars(list: readonly Passing[]): void {
  passing = list;
}

/** The cars the player has taken or left about. Nobody can walk through one, driver included. */
export function leftCars(): readonly LeftCar[] {
  return left;
}

export function reportLeftCars(list: readonly LeftCar[]): void {
  left = list;
}

export function partyGoers(): readonly PartyGoer[] {
  return party;
}

export function reportPartyGoers(list: readonly PartyGoer[]): void {
  party = list;
}

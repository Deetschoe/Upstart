/**
 * How long a driver puts up with a vehicle left standing in the road, and what happens then.
 *
 * It goes in stages. They wait. They honk. They honk more and edge up to it. And after six to
 * twelve seconds, different for everybody, they drive into it: a run-up, a shove, back a metre
 * or two and again, until it is out of the way or they have had enough. Nothing here says a word.
 *
 * Only what the layer marks as {@link Blocking} can be pushed, and only a driver with a pulse
 * does it: a Waymore waits and goes round, and so does a bicycle.
 */

import type { Body } from './contact.js';
import { isLarge, type VehicleKind } from './vehicles.js';

/** A standing vehicle that can be pushed out of the way. One of these per vehicle, kept. */
export interface Blocking extends Body {
  speedMps: number;
  /** Whether there is somebody at the wheel. */
  isDriven: boolean;
  /** Which driver is at it, by id. One at a time. */
  by: number | null;
  /** How many have tried and given up since it was left here. */
  defeats: number;
  /** Moves and turns it, as far as walls and water allow. False if it stayed where it was. */
  push(dx: number, dz: number, turnRad: number): boolean;
  /** Metal on metal, at this speed. */
  hit(kind: VehicleKind, x: number, z: number, closingMps: number): void;
}

export interface Ram {
  readonly at: Blocking;
  stage: 'charge' | 'shove' | 'back' | 'rest';
  /** Road left in a shove or on the way back. */
  leftM: number;
  restS: number;
  hits: number;
  ageS: number;
  /** Pushing without it moving. */
  stuckS: number;
  /** How often that ended a shove. */
  stucks: number;
  /** Which side it is being worked over to. Positive is the driver's right. */
  way: 1 | -1;
}

export interface Temper {
  readonly patienceS: number;
  /** Would sooner find a way round, however long it takes. */
  readonly isCalm: boolean;
}

/** After this share of their patience they start to edge up. */
export const EDGING = 0.55;
/** Where they stop at first, and where they have crept to by the end. */
const WAIT_M = 4.6;
const CREEP_M = 1.4;
export const MOST_HITS = 9;
export const MOST_RAM_S = 50;
export const MOST_STUCKS = 3;
/** After this many drivers have failed, it stays where it is until somebody moves it. */
export const MOST_DEFEATS = 2;
/** Anything rolling faster than this is not standing in the way. */
export const STANDING_MPS = 0.8;
export const CHARGE_MPS = 2.9;
/** Nobody is pushed, and nothing is pushed on to anybody. */
export const PERSON_M = 0.9;

/** The same number between 0 and 1 for the same driver every time. */
export function quirk(id: number, about: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(about + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 0x100000000;
}

/** Asked for every car in every step, so these two make nothing. */
export const patienceOf = (id: number): number => 6 + quirk(id, 1) * 6;
export const isCalmOne = (id: number): boolean => quirk(id, 2) < 0.12;

export function temperOf(id: number): Temper {
  return { patienceS: patienceOf(id), isCalm: isCalmOne(id) };
}

export function canRam(car: { readonly kind: VehicleKind; readonly hurried: boolean }): boolean {
  const isLight = car.kind === 'cyclist' || car.kind === 'motorbike';
  return car.kind !== 'waymore' && !isLight && !car.hurried;
}

/** How far from the thing they stand, by now. */
export function standOffM(angerS: number, patienceS: number): number {
  const over = Math.min(1, Math.max(0, (angerS / patienceS - EDGING) / (1 - EDGING)));
  return WAIT_M + (CREEP_M - WAIT_M) * over;
}

/** Seconds between two honks. */
export function honkEveryS(angerS: number, patienceS: number, isRamming: boolean): number {
  if (isRamming) return 2.4;
  if (angerS < patienceS * 0.25) return Infinity;
  return angerS < patienceS * EDGING ? 3.4 : 1.5;
}

/** Buses and trucks do not notice it much. */
export const shoveMps = (kind: VehicleKind): number => (isLarge(kind) ? 1.7 : 1.15);

export function shoveM(kind: VehicleKind, id: number, hits: number): number {
  return (1.3 + quirk(id, 10 + hits) * 1.1) * (isLarge(kind) ? 1.7 : 1);
}

export const backM = (id: number, hits: number): number => 1.1 + quirk(id, 30 + hits) * 1.1;
export const restS = (id: number, hits: number): number => 0.25 + quirk(id, 50 + hits) * 0.6;

/**
 * How a body turns when pushed along `fx, fz` at a place away from its middle, in radians for
 * each metre. A shove at the tail swings the tail away.
 */
export function turnPerM(leverX: number, leverZ: number, fx: number, fz: number): number {
  return Math.min(1.4, Math.max(-1.4, leverZ * fx - leverX * fz)) * 0.24;
}

/**
 * Where the stations are, and which of their real ways down are open. Every station is laid out in
 * metres of its own: `z` runs along the platform, southbound, and `x` to the left of that. `y` is
 * nought on the floor of the hall under the street.
 *
 * Positions © OpenStreetMap contributors, ODbL.
 */

import { AIRPORT } from './line.js';
import { cosOf, min, PI, roundOf, sinOf } from './numbers.js'; // prettier-ignore

export type StationStyle =
  'mission' | 'civic' | 'powell' | 'montgomery' | 'embarcadero' | 'glen' | 'balboa' | 'airport';

/** In a wall of the hall: along `x` or `z`, whichever way that wall runs. */
export interface DoorIn {
  readonly side: 'x+' | 'x-' | 'z+' | 'z-';
  readonly from: number;
  readonly to: number;
}

export interface Entrance {
  readonly id: string;
  /** The street corner, for the sign over the way out. */
  readonly street: string;
  /** The middle of the top step. */
  readonly x: number;
  readonly z: number;
  /** The way down: 0 is along `z`, a quarter turn is along `x`. */
  readonly turn: number;
  /** Height of the pavement there, in the world. */
  readonly y: number;
  /** Which edge of the landing at the bottom leads on. */
  readonly via: 'end' | 'left' | 'right';
  readonly door: DoorIn;
  /** What stands over the steps in the street. */
  readonly over: 'plaza' | 'canopy' | 'rail';
}

export interface Station {
  readonly index: number;
  readonly name: string;
  /** As it is written on the walls. */
  readonly sign: string;
  readonly style: StationStyle;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly entrances: readonly Entrance[];
  /** A house over it in place of steps in the pavement: in and out by a door. */
  readonly house: {
    /** On the threshold, outside. */
    readonly x: number;
    readonly z: number;
    readonly y: number;
    /** Out of the door. */
    readonly headingRad: number;
    /** Metres paved before it, up to the pavement. The fences of the backyards ran across there. */
    readonly ahead: number;
    /** What the ground there rises by for every metre along the front, to the left coming out. */
    readonly lean: number;
  } | null;
}

/** From the floor of the hall to the lowest pavement over it. */
const DEEP_M = 6.8;
const QUARTER = PI / 2;
const MARKET = -PI / 4;
const MISSION = 0.0757;

const door = (side: DoorIn['side'], from: number, to: number): DoorIn => ({ side, from, to });

export const STATIONS: readonly Station[] = Object.freeze([
  {
    index: 0, name: 'Embarcadero', sign: 'EMBARCADERO', style: 'embarcadero',
    x: 1961.5, z: -1556.5, yaw: MARKET, house: null,
    entrances: [
      { id: 'a', street: 'Market & Main', x: -11.4, z: 8.5, turn: 0, y: 17.9, via: 'left', door: door('x-', 0, 0), over: 'canopy' },
      { id: 'b', street: 'Market & Drumm', x: -11.4, z: -28.5, turn: 0, y: 17.24, via: 'left', door: door('x-', 0, 0), over: 'canopy' },
    ],
  },
  {
    index: 1, name: 'Montgomery St', sign: 'MONTGOMERY', style: 'montgomery',
    x: 1605.1, z: -1200.7, yaw: MARKET, house: null,
    entrances: [
      { id: 'a', street: 'Market & Montgomery', x: -11.4, z: -30, turn: 0, y: 15.25, via: 'left', door: door('x-', 0, 0), over: 'canopy' },
      { id: 'b', street: 'Market & 2nd St', x: 11.4, z: 35.6, turn: PI, y: 20.7, via: 'left', door: door('x+', 0, 0), over: 'canopy' },
    ],
  },
  {
    index: 2, name: 'Powell St', sign: 'POWELL', style: 'powell',
    x: 985.3, z: -580.3, yaw: MARKET, house: null,
    entrances: [
      { id: 'a', street: 'Market & Powell', x: 11.4, z: -56, turn: 0, y: 24, via: 'end', door: door('z-', 2, 7.6), over: 'canopy' },
      { id: 'b', street: 'Hallidie Plaza', x: -20.3, z: 53.4, turn: PI, y: 22.1, via: 'end', door: door('z+', -7.6, -2), over: 'rail' },
    ],
  },
  {
    index: 3, name: 'Civic Center', sign: 'CIVIC CENTER', style: 'civic',
    x: 483.4, z: -79.4, yaw: MARKET, house: null,
    entrances: [
      { id: 'a', street: 'UN Plaza', x: -47.4, z: 23.9, turn: 2.504, y: 20.6, via: 'end', door: door('x-', 12.5, 18), over: 'rail' },
      { id: 'b', street: 'Market & 7th St', x: -18.4, z: -4.5, turn: PI, y: 19.19, via: 'right', door: door('x-', 0, 0), over: 'canopy' },
    ],
  },
  {
    index: 4, name: '16th St Mission', sign: '16TH ST MISSION', style: 'mission',
    x: -47.5, z: 1537, yaw: MISSION, house: null,
    entrances: [
      { id: 'a', street: '16th & Mission NE', x: 34, z: -18.2, turn: -QUARTER, y: 11.35, via: 'end', door: door('x+', -21, -15.4), over: 'plaza' },
      { id: 'b', street: '16th & Mission SW', x: -35.1, z: 32.4, turn: 2.349, y: 13.03, via: 'end', door: door('x-', 15, 22), over: 'plaza' },
    ],
  },
  {
    index: 5, name: '24th St Mission', sign: '24TH ST MISSION', style: 'mission',
    x: 61.5, z: 2968, yaw: MISSION, house: null,
    entrances: [
      { id: 'a', street: '24th & Mission NE', x: 34.7, z: -22, turn: -QUARTER, y: 23.31, via: 'end', door: door('x+', -24.8, -19.2), over: 'plaza' },
      { id: 'b', street: '24th & Mission SW', x: -34.7, z: 22, turn: QUARTER, y: 24.31, via: 'end', door: door('x-', 19.2, 24.8), over: 'plaza' },
    ],
  },
  {
    index: 6, name: 'Glen Park', sign: 'GLEN PARK', style: 'glen',
    x: -1294, z: 5085, yaw: -0.88, entrances: [],
    house: { x: -1304.5, z: 5072.5, y: 53.12, headingRad: -PI * 0.75, ahead: 9.5, lean: 0.118 },
  },
  {
    index: 7, name: 'Balboa Park', sign: 'BALBOA PARK', style: 'balboa',
    x: -2492, z: 6375, yaw: -0.35, entrances: [],
    house: { x: -2525, z: 6382, y: 20.07, headingRad: -QUARTER, ahead: 11, lean: 0.016 },
  },
  {
    index: AIRPORT, name: 'SFO Airport', sign: 'SAN FRANCISCO INTL AIRPORT', style: 'airport',
    x: 2530, z: 18200, yaw: 0, entrances: [],
    house: { x: 2553.5, z: 18230.6, y: 4.26, headingRad: PI, ahead: 0, lean: 0 },
  },
] satisfies readonly Station[]); // prettier-ignore

/** Height of the hall's floor, in the world. */
export const hallY = ({ entrances, house }: Station): number =>
  min(...entrances.map(({ y }) => y), house?.y ?? Infinity) - DEEP_M;

/** Where one goes to go down: for the map, and for whoever is shown the way. */
export function atStreet(station: Station): { readonly x: number; readonly z: number } {
  const [first] = station.entrances;
  if (station.house !== null || first === undefined) return station.house ?? station;
  const f = frameOf(station);
  // Before the top step, and not on it.
  const [x, z] = [first.x - 2.4 * sinOf(first.turn), first.z - 2.4 * cosOf(first.turn)];
  return { x: roundOf(worldX(f, x, z)), z: roundOf(worldZ(f, x, z)) };
}

export interface Turned {
  readonly x: number;
  readonly z: number;
  readonly sin: number;
  readonly cos: number;
}

export const frameOf = ({ x, z, yaw }: Pick<Station, 'x' | 'z' | 'yaw'>): Turned => ({
  x,
  z,
  sin: sinOf(yaw),
  cos: cosOf(yaw),
});
export const worldX = (f: Turned, x: number, z: number): number => f.x + x * f.cos + z * f.sin;
export const worldZ = (f: Turned, x: number, z: number): number => f.z - x * f.sin + z * f.cos;
export const localX = (f: Turned, x: number, z: number): number =>
  (x - f.x) * f.cos - (z - f.z) * f.sin;
export const localZ = (f: Turned, x: number, z: number): number =>
  (x - f.x) * f.sin + (z - f.z) * f.cos;

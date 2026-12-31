/**
 * The trains, worked out from the clock on the wall and nothing else. Whoever looks at the same
 * moment sees the same train at the same door, so friends can ride together without a word sent.
 *
 * Stations are numbered from the north: 0 is Embarcadero, 8 is the airport.
 */

import { max, min, roundOf } from './numbers.js'; // prettier-ignore

/** `south` goes to the airport, `north` to the tunnel under the bay. */
export type Way = 'south' | 'north';

export const EMBARCADERO = 0;
export const GLEN_PARK = 6;
export const BALBOA_PARK = 7;
export const AIRPORT = 8;
export const STATION_COUNT = 9;

/** From standing to standing one stop on, and how long the doors are at a platform. */
export const HOP_S = 18;
export const DWELL_S = 14;
/** Past Balboa Park it is a way, and some of it in the open. */
export const AIRPORT_HOP_S = 46;
export const HEADWAY_S = 48;
const NORTH_OFFSET_S = 24;

/** After it has stopped. */
export const DOORS_OPEN_S = 0.6;
export const DOORS_WIDE_S = 1.7;
export const CHIME_S = 11.2;
export const DOORS_CLOSE_S = 12.1;
export const DOORS_SHUT_S = 13.2;

/** Half of a hop: speeding up to here, and slowing down from here. Twelve tunnel lamps long. */
export const HALF_HOP_S = HOP_S / 2;
export const HALF_HOP_M = 144;
const PULL = (2 * HALF_HOP_M) / (HALF_HOP_S * HALF_HOP_S);
export const FULL_MPS = PULL * HALF_HOP_S;

const mod = (value: number, by: number): number => ((value % by) + by) % by;

export const hopS = (from: number, to: number): number =>
  max(from, to) === AIRPORT ? AIRPORT_HOP_S : HOP_S;

/** When the first train of a way stands at a station, after the clock's nought. */
export function firstAt(station: number, way: Way): number {
  if (way === 'south') {
    const inCity = min(station, BALBOA_PARK) * (HOP_S + DWELL_S);
    return inCity + (station === AIRPORT ? DWELL_S + AIRPORT_HOP_S : 0);
  }
  if (station === AIRPORT) return NORTH_OFFSET_S;
  return NORTH_OFFSET_S + DWELL_S + AIRPORT_HOP_S + (BALBOA_PARK - station) * (HOP_S + DWELL_S);
}

/** One end of the line, where everybody gets out. */
export const isLast = (station: number, way: Way): boolean =>
  station === (way === 'south' ? AIRPORT : EMBARCADERO);

export const nextStop = (station: number, way: Way): number | null =>
  isLast(station, way) ? null : station + (way === 'south' ? 1 : -1);

/** The train that matters at a platform: there, just gone, or else the next to come. */
export interface Call {
  /** Which train it is, counted since the clock's nought. The same all along the line. */
  readonly run: number;
  /** Seconds since it stopped. Below nought it is on its way. */
  readonly sinceS: number;
}

export function callAt(station: number, way: Way, nowS: number): Call {
  const at = nowS - firstAt(station, way);
  const past = mod(at, HEADWAY_S);
  const run = roundOf((at - past) / HEADWAY_S);
  return past < DWELL_S + HALF_HOP_S
    ? { run, sinceS: past }
    : { run: run + 1, sinceS: past - HEADWAY_S };
}

/**
 * How far along its way a train is from where it stops, below nought before it. `null` while it
 * is farther off than the tunnel is built.
 */
export function offsetAt(sinceS: number): number | null {
  if (sinceS < -HALF_HOP_S) return null;
  if (sinceS < 0) return -0.5 * PULL * sinceS * sinceS;
  const goneS = sinceS - DWELL_S;
  if (goneS <= 0) return 0;
  return goneS > HALF_HOP_S ? null : 0.5 * PULL * goneS * goneS;
}

export function speedAt(sinceS: number): number {
  if (sinceS < 0) return PULL * min(-sinceS, HALF_HOP_S);
  return PULL * min(max(0, sinceS - DWELL_S), HALF_HOP_S);
}

const smooth = (t: number): number => {
  const s = min(1, max(0, t));
  return s * s * (3 - 2 * s);
};

/** 0 shut, 1 wide open. */
export const doorsAt = (sinceS: number): number =>
  smooth((sinceS - DOORS_OPEN_S) / (DOORS_WIDE_S - DOORS_OPEN_S)) *
  (1 - smooth((sinceS - DOORS_CLOSE_S) / (DOORS_SHUT_S - DOORS_CLOSE_S)));

// -- Where they say they go ------------------------------------------------------------------------

export interface Route {
  readonly name: string;
  readonly hex: number;
}

const EAST: readonly Route[] = Object.freeze([
  { name: 'Antioch', hex: 0xf2c230 },
  { name: 'Berkeley/Richmond', hex: 0xd8393a },
  { name: 'Berryessa', hex: 0x4ca64c },
  { name: 'Dublin/Pleasanton', hex: 0x2a9fd8 },
]);
const SFO: readonly Route[] = Object.freeze([
  { name: 'SFO Airport', hex: 0xf2c230 },
  { name: 'SFO/Millbrae', hex: 0xd8393a },
]);

export function routeOf(way: Way, run: number): Route {
  const list = way === 'south' ? SFO : EAST;
  return list[mod(run, list.length)] ?? { name: 'BART', hex: 0xffffff };
}

export interface Arrival {
  readonly route: Route;
  /** Until it stops. Nought or less while it stands there. */
  readonly inS: number;
}

/** What the board over a platform says, the next first. */
export function arrivals(station: number, way: Way, nowS: number, count: number): Arrival[] {
  const call = callAt(station, way, nowS);
  // One that has shut its doors is nobody's train any more.
  const isGone = call.sinceS > DOORS_CLOSE_S;
  const [run, sinceS] = isGone ? [call.run + 1, call.sinceS - HEADWAY_S] : [call.run, call.sinceS];
  return Array.from({ length: count }, (_, n) => ({
    route: routeOf(way, run + n),
    inS: n * HEADWAY_S - sinceS,
  }));
}

/** What a rider hears and sees of where they are, from the clock and the train they are in. */
export interface Trip {
  /** The station the train stands at, or comes from. */
  readonly from: number;
  readonly to: number | null;
  /** Seconds since it stopped at `from`. */
  readonly sinceS: number;
}

export function tripOf(way: Way, run: number, nowS: number): Trip | null {
  const order = Array.from({ length: STATION_COUNT }, (_, n) =>
    way === 'south' ? n : AIRPORT - n,
  );
  let trip: Trip | null = null;
  for (const station of order) {
    const sinceS = nowS - firstAt(station, way) - run * HEADWAY_S;
    if (sinceS < 0) break;
    trip = { from: station, to: nextStop(station, way), sinceS };
  }
  return trip;
}

// -- Fares ----------------------------------------------------------------------------------------

/** What it takes to be let in at all. */
export const LEAST_FARE = 2;
/** For whoever cannot say where they got in. */
export const LOST_FARE = 6;

/** In whole dollars, like everything in this town. */
export function fareOf(from: number, to: number): number {
  if (from === to) return LEAST_FARE;
  const [low, high] = [min(from, to), max(from, to)];
  if (high === AIRPORT) return low <= 3 ? 11 : low <= 5 ? 10 : low === GLEN_PARK ? 9 : 8;
  return high - low <= 3 ? 2 : 3;
}

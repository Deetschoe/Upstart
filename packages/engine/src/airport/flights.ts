/**
 * Who flies where, for how much, and what the boards say about it. Rules only.
 *
 * The airlines are ours. The timetable is a function of the time of day in the game, so every
 * board in every terminal agrees without anybody keeping them in step.
 */

import { utcMsToClockMinutes } from '../gameplay/city-clock.js';

import type { TerminalId } from './site.js';

export type AirlineId = 'redwood' | 'larkspur' | 'farallon' | 'nanling' | 'tsubame' | 'straits';

export interface Airline {
  readonly id: AirlineId;
  readonly name: string;
  readonly code: string;
  /** The body colour of the brand, on tails, desks and tickets. */
  readonly main: number;
  readonly accent: number;
}

const airline = (id: AirlineId, name: string, code: string, main: number, accent: number): Airline =>
  Object.freeze({ id, name, code, main, accent }); // prettier-ignore

export const AIRLINES: Readonly<Record<AirlineId, Airline>> = Object.freeze({
  redwood: airline('redwood', 'Redwood Airlines', 'RW', 0x8c2f28, 0xe9b872),
  larkspur: airline('larkspur', 'Larkspur Air', 'LK', 0x5a4fb0, 0xf3c74f),
  farallon: airline('farallon', 'Farallon Airways', 'FA', 0x14456b, 0x6fc3d8),
  nanling: airline('nanling', 'Nanling Airlines', 'NL', 0xb32134, 0xf0c35a),
  tsubame: airline('tsubame', 'Tsubame Airways', 'TB', 0x1c2f63, 0xe85d6c),
  straits: airline('straits', 'Straits Airways', 'ST', 0x0f6b62, 0xf2a13b),
});

export type CityId =
  | 'losAngeles' | 'seattle' | 'austin' | 'newYork' | 'boston'
  | 'tokyo' | 'shenzhen' | 'singapore' | 'london'; // prettier-ignore

export interface City {
  readonly id: CityId;
  readonly name: string;
  readonly code: string;
  readonly international: boolean;
}

const city = (id: CityId, name: string, code: string, international = false): City =>
  Object.freeze({ id, name, code, international });

/** In the order they are offered. */
export const CITIES: readonly City[] = Object.freeze([
  city('seattle', 'Seattle', 'SEA'),
  city('losAngeles', 'Los Angeles', 'LAX'),
  city('newYork', 'New York', 'JFK'),
  city('boston', 'Boston', 'BOS'),
  city('tokyo', 'Tokyo', 'HND', true),
  city('shenzhen', 'Shenzhen', 'SZX', true),
  city('austin', 'Austin', 'AUS'),
  city('london', 'London', 'LHR', true),
  city('singapore', 'Singapore', 'SIN', true),
]);

/** A line on the board: a plane that keeps its hours at a gate, whoever may fly on it. */
export interface Service {
  /** `RW 118`. */
  readonly code: string;
  readonly airline: Airline;
  readonly to: { readonly name: string };
  readonly terminal: TerminalId;
  readonly gate: string;
  /** Minutes between one and the next, and the minute of the day the first one goes. */
  readonly everyMin: number;
  readonly firstMin: number;
}

/** One with a seat to sell. */
export interface Flight extends Service {
  readonly to: City;
  readonly dollars: number;
}

function flight(
  by: AirlineId,
  number: number,
  to: CityId,
  terminal: TerminalId,
  gate: string,
  dollars: number,
  everyMin: number,
  firstMin: number,
): Flight {
  const found = CITIES.find((one) => one.id === to);
  if (found === undefined) throw new Error(`Nobody flies to ${to}`);
  const from = AIRLINES[by];
  return Object.freeze({
    code: `${from.code} ${number}`,
    airline: from,
    to: found,
    terminal,
    gate,
    dollars,
    everyMin,
    firstMin,
  });
}

export const FLIGHTS: readonly Flight[] = Object.freeze([
  flight('redwood', 118, 'seattle', 't1', 'B1', 69, 160, 20),
  flight('redwood', 204, 'losAngeles', 't1', 'B3', 59, 120, 65),
  flight('redwood', 372, 'boston', 't1', 'C2', 159, 240, 110),
  flight('redwood', 410, 'newYork', 't1', 'C4', 169, 180, 150),
  flight('larkspur', 21, 'losAngeles', 't2', 'D1', 49, 120, 35),
  flight('larkspur', 46, 'seattle', 't2', 'D4', 59, 160, 75),
  flight('larkspur', 88, 'austin', 't2', 'D5', 89, 240, 135),
  flight('farallon', 510, 'newYork', 't3', 'E2', 189, 180, 25),
  flight('farallon', 533, 'boston', 't3', 'E4', 179, 240, 95),
  flight('farallon', 567, 'austin', 't3', 'F1', 99, 240, 55),
  flight('nanling', 996, 'shenzhen', 'intlA', 'A1', 690, 360, 130),
  flight('farallon', 2, 'london', 'intlA', 'A2', 520, 480, 240),
  flight('farallon', 7, 'tokyo', 'intlA', 'A4', 610, 360, 40),
  flight('tsubame', 11, 'tokyo', 'intlG', 'G1', 640, 360, 50),
  flight('straits', 35, 'singapore', 'intlG', 'G4', 780, 480, 170),
]);

/** `gate: [airline, number, where, everyMin, firstMin]`. */
const FULL: Readonly<
  Record<string, readonly [AirlineId, number, string, everyMin: number, firstMin: number]>
> = {
  B2: ['redwood', 131, 'San Diego', 60, 5],
  B4: ['redwood', 157, 'Portland', 80, 30],
  C1: ['redwood', 266, 'Las Vegas', 60, 45],
  C3: ['redwood', 281, 'Denver', 80, 70],
  D2: ['larkspur', 33, 'Burbank', 60, 10],
  D3: ['larkspur', 52, 'Phoenix', 80, 40],
  D6: ['larkspur', 74, 'Las Vegas', 60, 50],
  E1: ['farallon', 603, 'Chicago', 60, 15],
  E3: ['farallon', 618, 'Denver', 80, 60],
  F2: ['farallon', 644, 'Honolulu', 120, 80],
  F3: ['farallon', 659, 'Reno', 60, 35],
  F4: ['farallon', 672, 'Houston', 80, 20],
  A3: ['farallon', 27, 'Vancouver', 120, 100],
  A5: ['nanling', 988, 'Beijing', 240, 185],
  G2: ['straits', 41, 'Taipei', 240, 90],
  G3: ['tsubame', 15, 'Osaka', 240, 210],
  G5: ['farallon', 39, 'Mexico City', 120, 115],
};
const TERMINAL_OF: Readonly<Record<string, TerminalId>> = {
  A: 'intlA', B: 't1', C: 't1', D: 't2', E: 't3', F: 't3', G: 'intlG',
}; // prettier-ignore

/** Those with every seat sold, so that no gate stands idle and no plane is there for nothing. */
export const SOLD_OUT: readonly Service[] = Object.freeze(
  Object.entries(FULL).map(([gate, [by, number, name, everyMin, firstMin]]) =>
    Object.freeze({
      code: `${AIRLINES[by].code} ${number}`,
      airline: AIRLINES[by],
      to: { name },
      terminal: TERMINAL_OF[gate.charAt(0)] ?? 't2',
      gate,
      everyMin,
      firstMin,
    }),
  ),
);

/** Everything on the board. One to a gate. */
export const SERVICES: readonly Service[] = Object.freeze([...FLIGHTS, ...SOLD_OUT]);
const AT_GATE = new Map(SERVICES.map((one) => [one.gate, one] as const));
export const serviceAt = (gate: string): Service | null => AT_GATE.get(gate) ?? null;
export const servicesFrom = (terminal: TerminalId): readonly Service[] =>
  SERVICES.filter((one) => one.terminal === terminal);

/** What nobody pays for: a seat on the cheapest plane there is, if one is left. One always is. */
export const STANDBY: Flight = FLIGHTS.reduce((best, one) =>
  one.dollars < best.dollars ? one : best,
);

export const flightByCode = (code: string): Flight | null =>
  FLIGHTS.find((one) => one.code === code) ?? null;
export const flightsTo = (to: CityId): readonly Flight[] =>
  FLIGHTS.filter((one) => one.to.id === to).sort((a, b) => a.dollars - b.dollars);
export const flightsFrom = (terminal: TerminalId): readonly Flight[] =>
  FLIGHTS.filter((one) => one.terminal === terminal);
export const airlinesOf = (terminal: TerminalId): readonly Airline[] => [
  ...new Set(flightsFrom(terminal).map((one) => one.airline)),
];

const DAY = 1440;
/** Boarding begins, the last call goes out, and the door shuts: minutes before leaving. */
const BOARDING_MIN = 30;
const FINAL_MIN = 12;
/** Stays on the board for a while after it has gone. */
const GONE_MIN = 10;

export type FlightStatus = 'ON TIME' | 'BOARDING' | 'FINAL CALL' | 'DEPARTED';

export interface Departure {
  readonly flight: Service;
  /** The minute of the day it leaves. */
  readonly atMin: number;
  /** Minutes from now; below nothing once it has gone. */
  readonly inMin: number;
  readonly status: FlightStatus;
}

/**
 * The next time a flight goes.
 *
 * @param held The player has a seat on it. It waits for them, or a slow walker would be stranded.
 */
export function departureOf(one: Service, skyMs: number, held = false): Departure {
  const now = utcMsToClockMinutes(skyMs);
  const past = (((now - one.firstMin) % one.everyMin) + one.everyMin) % one.everyMin;
  const inMin = past < GONE_MIN ? -past : one.everyMin - past;
  const atMin = (((now + inMin) % DAY) + DAY) % DAY;
  const status = held
    ? 'BOARDING'
    : inMin <= 0
      ? 'DEPARTED'
      : inMin <= FINAL_MIN
        ? 'FINAL CALL'
        : inMin <= BOARDING_MIN
          ? 'BOARDING'
          : 'ON TIME';
  return { flight: one, atMin, inMin, status };
}

/** A board, soonest first. */
export function boardOf(
  flights: readonly Service[],
  skyMs: number,
  held: string | null,
): readonly Departure[] {
  return flights
    .map((one) => departureOf(one, skyMs, one.code === held))
    .sort((a, b) => a.inMin - b.inMin || a.flight.code.localeCompare(b.flight.code));
}

/** `7:05 PM`. */
export function clockOf(minute: number): string {
  const hour = Math.floor(minute / 60) % 24;
  const past = String(minute % 60).padStart(2, '0');
  return `${((hour + 11) % 12) + 1}:${past} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** The minute of the day with what has gone of it, which is what planes and trucks move by. */
export const minuteOf = (skyMs: number): number =>
  utcMsToClockMinutes(skyMs) + (((skyMs % 60_000) + 60_000) % 60_000) / 60_000;

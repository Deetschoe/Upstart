/**
 * Who sits where in a car that friends share: the messages, and the rules.
 *
 * The rules are here and not in the room because a player who is alone plays by them as well:
 * then the game answers its own questions with {@link askSeat}, and otherwise the room does,
 * one question after the other, so that no seat and above all no wheel is ever given twice.
 *
 * A car is known by a number the room gave it. Whoever is at the wheel says where it is, by the
 * same snapshots as ever; with nobody there, `at` is where the wheel was let go of and how fast,
 * and everybody lets it roll out from that by themselves.
 */

import { isFiniteNumber, isNonNegativeInteger, isRecord } from './internal/guards.js';
import type { PlayerId } from './net.js';
import { isFriendRide, type FriendRide, type FriendRideKind } from './room.js';

/** At the wheel, beside it, behind the driver, behind the passenger. */
export const MOST_SEATS = 4;
export const WHEEL = 0;

/** Two wheels take one, a cab takes two. */
export const SEATS_IN: Readonly<Record<FriendRideKind, number>> = Object.freeze({
  car: 4,
  bike: 1,
  sedan: 4,
  hatch: 4,
  pickup: 2,
  van: 4,
  truck: 2,
  bus: 4,
  cyclist: 1,
});

/** The driver's seat, as a snapshot of somebody in it would have it. */
export interface WheelPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
}

export interface SharedCar {
  readonly id: number;
  readonly ride: FriendRide;
  /** Somebody inside, or else whoever was the last to get out. It goes home with them. */
  readonly keeper: PlayerId;
  readonly seats: readonly (PlayerId | null)[];
  /** Where it was let go of. Old news while somebody drives. */
  readonly at: WheelPose | null;
}

export type SeatAsk =
  /** I sit in this one, which nobody else may know yet. `car` is its number, if it has one. */
  | {
      readonly do: 'bring';
      readonly ride: FriendRide;
      readonly at: WheelPose;
      readonly seat: number;
      readonly car?: number;
    }
  /** The best seat that is free: the wheel, then beside it, then behind. */
  | { readonly do: 'in'; readonly car: number }
  /** This seat, or the next free one after it. */
  | { readonly do: 'swap'; readonly to: number; readonly at?: WheelPose }
  | { readonly do: 'out'; readonly at?: WheelPose }
  /** What they left standing is not there any more: it was called to them, or went with them. */
  | { readonly do: 'gone' };

/** C → S. */
export type SeatMessage = { readonly type: 'seat' } & SeatAsk;

/** S → C, to everybody after every change and to whoever has just come: always all of it. */
export interface SeatsMessage {
  readonly type: 'seats';
  readonly cars: readonly SharedCar[];
  /** Only to the one who asked: whether they got it. Every question has one answer, in order. */
  readonly answer?: 'yes' | 'no';
}

/** The city is a fraction of this across. */
const FURTHEST_M = 200_000;
const FASTEST_MPS = 120;
const MOST_ID = 0x7fffffff;
const MOST_CARS = 16;

const isWithin = (value: unknown, most: number): value is number =>
  isFiniteNumber(value) && Math.abs(value) <= most;

const isCarId = (value: unknown): value is number =>
  isNonNegativeInteger(value) && value > 0 && value <= MOST_ID;

const isSeat = (value: unknown): value is number =>
  isNonNegativeInteger(value) && value < MOST_SEATS;

const isPlayer = (value: unknown): value is PlayerId =>
  isNonNegativeInteger(value) && value <= 0xffff;

export function isWheelPose(value: unknown): value is WheelPose {
  return (
    isRecord(value) &&
    isWithin(value['x'], FURTHEST_M) &&
    isWithin(value['y'], FURTHEST_M) &&
    isWithin(value['z'], FURTHEST_M) &&
    isWithin(value['headingRad'], 100) &&
    isWithin(value['speedMps'], FASTEST_MPS)
  );
}

export function isSeatMessage(value: unknown): value is SeatMessage {
  if (!isRecord(value) || value['type'] !== 'seat') return false;
  const { car, at } = value;
  if (at !== undefined && !isWheelPose(at)) return false;
  switch (value['do']) {
    case 'bring':
      return (
        isFriendRide(value['ride']) &&
        at !== undefined &&
        isSeat(value['seat']) &&
        (car === undefined || isCarId(car))
      );
    case 'in':
      return isCarId(car);
    case 'swap':
      return isSeat(value['to']);
    case 'out':
    case 'gone':
      return true;
    default:
      return false;
  }
}

export function isSharedCar(value: unknown): value is SharedCar {
  if (!isRecord(value)) return false;
  const { id, ride, keeper, seats, at } = value;
  return (
    isCarId(id) &&
    isFriendRide(ride) &&
    isPlayer(keeper) &&
    Array.isArray(seats) &&
    seats.length === SEATS_IN[ride.kind] &&
    seats.every((who) => who === null || isPlayer(who)) &&
    (at === null || isWheelPose(at))
  );
}

export function isSeatsMessage(value: unknown): value is SeatsMessage {
  if (!isRecord(value) || value['type'] !== 'seats') return false;
  const { cars, answer } = value;
  return (
    Array.isArray(cars) &&
    cars.length <= MOST_CARS &&
    cars.every(isSharedCar) &&
    (answer === undefined || answer === 'yes' || answer === 'no')
  );
}

/** The car somebody is in, and which seat of it. */
export function seatOf(
  cars: readonly SharedCar[],
  who: PlayerId,
): { readonly car: SharedCar; readonly seat: number } | null {
  for (const car of cars) {
    const seat = car.seats.indexOf(who);
    if (seat >= 0) return { car, seat };
  }
  return null;
}

/** From `first` on and around, or `null` with all of them taken. */
export function freeSeat(car: SharedCar, first: number): number | null {
  const { seats } = car;
  for (let step = 0; step < seats.length; step += 1) {
    const seat = (first + step) % seats.length;
    if (seats[seat] === null) return seat;
  }
  return null;
}

function without(car: SharedCar, who: PlayerId, at: WheelPose | undefined): SharedCar {
  const seat = car.seats.indexOf(who);
  if (seat < 0) return car;
  const seats = car.seats.map((other) => (other === who ? null : other));
  return {
    ...car,
    seats,
    at: seat === WHEEL && at !== undefined ? at : car.at,
    keeper: seats.find((other) => other !== null) ?? who,
  };
}

function sit(
  cars: readonly SharedCar[],
  who: PlayerId,
  id: number,
  seat: number,
  at?: WheelPose,
): readonly SharedCar[] {
  const next = cars.map((car): SharedCar => {
    const left = without(car, who, at);
    if (car.id !== id) return left;
    const seats = left.seats.map((other, index) => (index === seat ? who : other));
    return { ...left, seats, keeper: seats.find((other) => other !== null) ?? who };
  });
  // One car to a friend: what they left standing is given up for what they are in now.
  return next.filter((car) => car.keeper !== who || car.id === id);
}

/**
 * What becomes of the cars when somebody asks for something, or `null` when it cannot be had.
 *
 * @param newId A number no car has had before. Only called for a car nobody knew.
 * @param last Where the asker was last seen at a wheel, for when they do not say it themselves.
 */
export function askSeat(
  cars: readonly SharedCar[],
  who: PlayerId,
  ask: SeatAsk,
  newId: () => number,
  last?: WheelPose,
): readonly SharedCar[] | null {
  const mine = seatOf(cars, who);
  switch (ask.do) {
    case 'bring': {
      const known = cars.find(
        ({ id, ride }) =>
          id === ask.car && ride.kind === ask.ride.kind && ride.paint === ask.ride.paint,
      );
      if (known !== undefined) {
        if (known.seats[ask.seat] === who) return cars;
        // Somebody was quicker, and has the wheel. There may be room beside them.
        const seat = freeSeat(known, ask.seat);
        return seat === null ? null : sit(cars, who, known.id, seat, last);
      }
      const { ride, at } = ask;
      const seats = Array.from({ length: SEATS_IN[ride.kind] }, () => null);
      const car: SharedCar = { id: newId(), ride, keeper: who, seats, at };
      return sit([...cars, car], who, car.id, Math.min(ask.seat, seats.length - 1), last);
    }
    case 'in': {
      const car = cars.find(({ id }) => id === ask.car);
      if (car === undefined) return null;
      if (car.seats.includes(who)) return cars;
      const seat = freeSeat(car, WHEEL);
      return seat === null ? null : sit(cars, who, car.id, seat, last);
    }
    case 'swap': {
      if (mine === null) return null;
      // Beaten to the wheel by a moment, nobody wants to find themselves in the back instead.
      if (ask.to === WHEEL && mine.car.seats[WHEEL] !== null) return null;
      const seat = freeSeat(mine.car, ask.to % mine.car.seats.length);
      return seat === null ? null : sit(cars, who, mine.car.id, seat, ask.at ?? last);
    }
    case 'out':
      return mine === null ? cars : cars.map((car) => without(car, who, ask.at ?? last));
    case 'gone':
      return cars.filter((car) => car.keeper !== who || car.seats.some((other) => other !== null));
  }
}

/** Somebody has left the game: out of their seat, and nobody misses a car with nobody in it. */
export function withoutFriend(
  cars: readonly SharedCar[],
  who: PlayerId,
  last?: WheelPose,
): readonly SharedCar[] {
  const isIn = cars.some((car) => car.keeper === who || car.seats.includes(who));
  if (!isIn) return cars;
  return cars.map((car) => without(car, who, last)).filter((car) => car.keeper !== who);
}

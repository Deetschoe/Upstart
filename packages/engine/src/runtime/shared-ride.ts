/**
 * The player's side of a car shared with friends: getting in, changing seats, getting out.
 *
 * Every frame it holds what the player is doing against what the book of seats says, and asks for
 * whatever is missing. So nothing that takes somebody out of a car has to know about friends: an
 * arrest, a drowning, a train or a bed put the player on their feet, and a frame later their seat
 * is given back. The other way round the book has the last word, because only one place can say
 * who was first: in a room that is the room, and for somebody alone it is `askSeat` here.
 *
 * Leaving a seat is done at once and said afterwards. A wheel is only taken when it was given.
 */

import {
  WHEEL,
  askSeat,
  freeSeat,
  seatOf,
  type FriendRide,
  type PlayerId,
  type SeatAsk,
  type SeatsMessage,
  type SharedCar,
  type WheelPose,
} from '@upstart/shared';
import type { Object3D } from 'three';

import type { FriendBody, FriendRides } from '../net/friend-rides.js';
import { bodyAt, isCarKind } from '../vehicle/seats.js';

/** A room counts up from the clock, and is a long way from here. */
const LOCAL_IDS = 1_000_000_000;
/** Nobody answers any more. */
const PATIENCE_S = 3;
/** Into a car that is about to stop, and not onto one that drives by. */
const SLOW_MPS = 3;
/** From the bodywork to whoever reaches for the door. */
const REACH_M = 1.6;
/** Friends set out from one place, each with a car of their own there. The one with somebody in it is meant. */
const REACH_TO_FRIENDS_M = 3;
const REACH_UP_M = 2;
/** Gone further than this since they asked, they have changed their mind. */
const WALKED_OFF_M = 9;
/** The player's own car was put somewhere else, and not driven there. */
const MOVED_M = 8;
const STANDS_MPS = 0.05;

/** The car the player is at the wheel of. */
export interface DrivenCar {
  readonly ride: FriendRide;
  /** The same one for as long as it is the same car. */
  readonly body: object;
  readonly frame: Object3D;
  readonly at: WheelPose;
  /** It stays theirs with nobody in it: their own, or one from the street outside. */
  readonly isKept: boolean;
}

/** What only the runtime can do with a body. */
export interface SharedRideHost {
  readonly rides: Pick<FriendRides, 'setCars' | 'bodyOf'>;
  readonly mode: () => 'onFoot' | 'driving' | 'passenger';
  /** `null` on foot, on a bicycle and beside the driver. */
  readonly driven: () => DrivenCar | null;
  /** The player's own car. */
  readonly own: { readonly body: object; readonly frame: Object3D };
  /** Theirs to see and to get into, or a friend has it. */
  readonly showOwn: (isHere: boolean) => void;
  /** It is where the friend who has it took it. */
  readonly placeOwn: (frame: Object3D) => void;
  /** It is a friend's now, or nobody's: not theirs to move or draw, only to sit in if they do. */
  readonly letGo: (body: object) => void;
  /** To the wheel of a car as it is, at the speed it has. False if that cannot be. */
  readonly takeWheel: (car: SharedCar) => boolean;
  /** Beside the driver or behind, from the pavement or from the wheel. Nothing if they do. */
  readonly sitDown: () => void;
  readonly standUp: () => void;
}

export interface SeatsShown {
  /** By name, `null` for a free one. */
  readonly seats: readonly (string | null)[];
  readonly mine: number;
  /** The one the key goes to, `null` with all of them taken. */
  readonly next: number | null;
}

export interface SeatRoom {
  readonly me: PlayerId;
  readonly ask: (ask: SeatAsk) => void;
  readonly nameOf: (playerId: PlayerId) => string;
}

export interface SharedRide {
  /** Where questions go, and who is asking. `null` without a room. */
  setRoom(room: SeatRoom | null): void;
  hear(message: SeatsMessage): void;
  /** Once a frame, after the player has moved and before the camera has. */
  sync(
    player: { readonly x: number; readonly z: number; readonly alive: boolean },
    deltaS: number,
  ): void;
  /** A friend's car within reach that has a seat left. */
  near(player: { readonly x: number; readonly y: number; readonly z: number }): number | null;
  getIn(carId: number, player: { readonly x: number; readonly z: number }): void;
  /** False with no other seat to go to. */
  swap(): boolean;
  /** The player's own car was called and has come, whoever had it. */
  reclaim(): void;
  /** What the player sits in without driving it. */
  readonly seat: { readonly car: SharedCar; readonly seat: number } | null;
  readonly shown: SeatsShown | null;
}

export function createSharedRide(host: SharedRideHost): SharedRide {
  let cars: readonly SharedCar[] = [];
  let me: PlayerId = 0;
  let room: SeatRoom | null = null;
  /** The room has said something about seats: an older one never does. */
  let isRoomAsked = false;
  let waiting = 0;
  let waitedS = 0;
  let ids = LOCAL_IDS;
  let wasRefused = false;

  /** The car whose body on this screen is the player's to move. No number until it has one. */
  let hosted: (Pick<DrivenCar, 'body' | 'frame' | 'isKept'> & { id: number | null }) | null = null;
  /** The player's own car, with somebody else's hands on it. */
  let lentId: number | null = null;
  let last: { id: number | null; ride: FriendRide; at: WheelPose; seat: number } | null = null;
  let reaching: { readonly id: number; readonly x: number; readonly z: number } | null = null;
  /** The driver has got out since the player sat down, and somebody ought to. */
  let isWheelLeft = false;
  const ownAt = { x: 0, z: 0 };

  const isAnswering = (): boolean => room !== null && isRoomAsked;
  const mine = (): SharedRide['seat'] => seatOf(cars, me);

  function isHosting(car: SharedCar): boolean {
    if (car.id !== hosted?.id) return false;
    const { [WHEEL]: driver } = car.seats;
    if (driver !== null) return driver === me;
    // At the wheel of it, and only the book does not know (yet, or any more).
    if (host.driven()?.body === hosted.body) return !car.seats.includes(me);
    // What they got out of stays theirs while it stands about empty.
    const isEmpty = car.seats.every((who) => who === null);
    return hosted.isKept && isEmpty && car.keeper === me;
  }

  /** The book has changed: who draws and moves which car. */
  function open(next: readonly SharedCar[]): void {
    cars = next;
    const was = hosted;
    const at = mine();
    if (was !== null && at !== null && host.driven()?.body === was.body) was.id = at.car.id;
    const car = cars.find(({ id }) => id === was?.id);
    const isTheirs = car !== undefined && isHosting(car);
    // Given its new body before the old one goes, or it would blink.
    host.rides.setCars(cars, isTheirs && was !== null ? { id: car.id, frame: was.frame } : null);
    if (was === null || car === undefined || isTheirs) return;
    hosted = null;
    if (was.body === host.own.body) {
      lentId = car.id;
      host.showOwn(false);
    }
    host.letGo(was.body);
  }

  function say(question: SeatAsk, isAtOnce: boolean): void {
    wasRefused = false;
    if (isAnswering()) {
      waiting += 1;
      waitedS = 0;
      room?.ask(question);
      if (!isAtOnce) return;
    }
    const next = askSeat(cars, me, question, () => (ids += 1));
    wasRefused = next === null;
    if (next !== null) open(next);
  }

  function bring(ride: FriendRide, at: WheelPose, seat: number, id: number | null): void {
    const known = id === null || (isAnswering() && id >= LOCAL_IDS) ? {} : { car: id };
    say({ do: 'bring', ride, at, seat, ...known }, false);
  }

  function takeWheel(car: SharedCar): void {
    if (!host.takeWheel(car)) {
      say(host.mode() === 'passenger' ? { do: 'swap', to: 1 } : { do: 'out' }, true);
      return;
    }
    const driven = host.driven();
    if (driven === null) return;
    const { body, frame, isKept } = driven;
    hosted = { id: car.id, body, frame, isKept };
    if (body === host.own.body) lentId = null;
    open(cars);
  }

  function syncOwn(): void {
    const { frame, body } = host.own;
    const { x, z } = frame.position;
    const isParked = hosted?.body === body && host.driven() === null;
    if (isParked && Math.hypot(x - ownAt.x, z - ownAt.z) > MOVED_M) {
      const { id } = hosted ?? {};
      hosted = null;
      if (cars.some((car) => car.id === id)) say({ do: 'gone' }, true);
    }
    ownAt.x = x;
    ownAt.z = z;
    if (lentId === null) return;
    const lent = cars.find(({ id }) => id === lentId);
    if (lent === undefined) {
      lentId = null;
      host.showOwn(true);
      return;
    }
    const theirs = host.rides.bodyOf(lentId);
    if (theirs === null) return;
    host.placeOwn(theirs.frame);
    ownAt.x = frame.position.x;
    ownAt.z = frame.position.z;
    const isLeft = lent.keeper === me && lent.seats.every((who) => who === null);
    if (!isLeft || Math.abs(theirs.speedMps) > STANDS_MPS || host.driven() !== null) return;
    hosted = { id: lentId, body, frame, isKept: true };
    lentId = null;
    host.showOwn(true);
    open(cars);
  }

  return {
    setRoom(next): void {
      const at = mine();
      // Without the room there is nobody else, and what the player is in is all there is.
      const kept = at === null ? cars.filter(isHosting) : [at.car];
      const now = next?.me ?? me;
      const seats = (car: SharedCar): SharedCar['seats'] =>
        car.seats.map((who) => (who === me ? now : null));
      const left = kept.map((car) => ({
        ...car,
        seats: seats(car),
        keeper: now,
        at: at !== null && at.seat !== WHEEL ? (last?.at ?? car.at) : car.at,
      }));
      me = now;
      room = next;
      isRoomAsked = false;
      waiting = 0;
      reaching = null;
      open(left);
    },

    hear({ cars: heard, answer }): void {
      if (answer !== undefined) {
        waiting = Math.max(0, waiting - 1);
        wasRefused = answer === 'no';
        if (wasRefused) reaching = null;
      }
      isRoomAsked = true;
      // Older than the last thing the player did. The answer to that brings all of it again.
      if (waiting > 0) return;
      const before = mine();
      const at = seatOf(heard, me);
      if (at === null || at.car.id !== before?.car.id) isWheelLeft = false;
      else if (at.car.seats[WHEEL] !== null) isWheelLeft = false;
      else if (before.car.seats[WHEEL] !== null && before.seat !== WHEEL) isWheelLeft = true;
      open(heard);
    },

    sync(player, deltaS): void {
      waitedS += deltaS;
      if (waiting > 0 && waitedS > PATIENCE_S) waiting = 0;
      syncOwn();
      const driven = host.driven();
      const seat = mine();
      const mode = host.mode();
      if (driven !== null) {
        const { ride, at, body, frame, isKept } = driven;
        if (hosted?.body !== body) {
          hosted = { id: null, body, frame, isKept };
          if (body === host.own.body) lentId = null;
        }
        last = { id: hosted.id, ride, at, seat: WHEEL };
        if (waiting > 0) return;
        // No room in it any more. This one is another car then, that looks the same.
        if (wasRefused && seat === null) hosted.id = null;
        if (seat === null || seat.car.id !== hosted.id) bring(ride, at, WHEEL, hosted.id);
        else if (seat.seat !== WHEEL) host.sitDown();
        return;
      }
      if (mode === 'passenger') {
        const body = seat === null ? null : host.rides.bodyOf(seat.car.id);
        if (seat !== null && body !== null) {
          const { id, ride } = seat.car;
          last = { id, ride, at: wheelIn(ride, body), seat: seat.seat };
        }
        if (waiting > 0) return;
        if (seat?.seat === WHEEL) takeWheel(seat.car);
        else if (seat === null && (wasRefused || last === null)) host.standUp();
        else if (seat === null && last !== null) bring(last.ride, last.at, last.seat, last.id);
        return;
      }
      if (waiting > 0 || seat === null) return;
      const isReached =
        player.alive &&
        mode === 'onFoot' &&
        reaching?.id === seat.car.id &&
        Math.hypot(player.x - reaching.x, player.z - reaching.z) < WALKED_OFF_M;
      if (!isReached) {
        reaching = null;
        const at = seat.seat === WHEEL ? last?.at : undefined;
        say(at === undefined ? { do: 'out' } : { do: 'out', at }, true);
        return;
      }
      reaching = null;
      if (seat.seat === WHEEL) takeWheel(seat.car);
      else host.sitDown();
    },

    near({ x, y, z }): number | null {
      let nearest: number | null = null;
      let leastM = Infinity;
      for (const car of cars) {
        const body = isHosting(car) ? null : host.rides.bodyOf(car.id);
        if (body === null || !isCarKind(car.ride.kind) || freeSeat(car, WHEEL) === null) continue;
        const { position } = body.frame;
        if (Math.abs(body.speedMps) > SLOW_MPS || Math.abs(position.y - y) > REACH_UP_M) continue;
        const { headingRad, spec } = body.car;
        const sin = Math.sin(headingRad);
        const cos = Math.cos(headingRad);
        const [dx, dz] = [x - position.x, z - position.z];
        const offM = Math.hypot(
          Math.max(0, Math.abs(dx * cos - dz * sin) - spec.widthM / 2),
          Math.max(0, Math.abs(dx * sin + dz * cos) - spec.lengthM / 2),
        );
        const isTaken = car.seats.some((who) => who !== null);
        if (offM >= Math.min(leastM, isTaken ? REACH_TO_FRIENDS_M : REACH_M)) continue;
        leastM = offM;
        nearest = car.id;
      }
      return nearest;
    },

    getIn(carId, { x, z }): void {
      if (reaching !== null && waiting > 0) return;
      reaching = { id: carId, x, z };
      say({ do: 'in', car: carId }, false);
    },

    swap(): boolean {
      const at = mine();
      if (at === null || waiting > 0) return false;
      const to = nextSeat(at, isWheelLeft);
      if (to === null) return false;
      isWheelLeft = false;
      if (at.seat === WHEEL) {
        const driven = host.driven();
        if (driven === null) return false;
        say({ do: 'swap', to, at: driven.at }, true);
        host.sitDown();
        return true;
      }
      say({ do: 'swap', to }, to !== WHEEL);
      return true;
    },

    reclaim(): void {
      if (lentId === null) return;
      lentId = null;
      host.showOwn(true);
      say({ do: 'gone' }, true);
    },

    get seat() {
      return host.mode() === 'passenger' ? mine() : null;
    },

    get shown(): SeatsShown | null {
      const at = mine();
      if (at === null || at.car.seats.length < 2 || host.mode() === 'onFoot') return null;
      // Whoever drives about alone has no use for it.
      if (at.seat === WHEEL && at.car.seats.every((who) => who === null || who === me)) return null;
      return {
        seats: at.car.seats.map((who) => (who === null ? null : (room?.nameOf(who) ?? ''))),
        mine: at.seat,
        next: nextSeat(at, isWheelLeft),
      };
    },
  };
}

/** Where its driver would be, whom it may not have. */
function wheelIn({ kind }: FriendRide, { frame, car }: FriendBody): WheelPose {
  const { x, y, z } = frame.position;
  const { headingRad, speedMps } = car;
  if (!isCarKind(kind)) return { x, y, z, headingRad, speedMps };
  const seat = bodyAt(kind, WHEEL);
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  return {
    x: x + seat.x * cos + seat.z * sin,
    y: y + seat.y,
    z: z + seat.z * cos - seat.x * sin,
    headingRad,
    speedMps,
  };
}

/** Around the car, but to the wheel first when it was left. */
function nextSeat(
  { car, seat }: { readonly car: SharedCar; readonly seat: number },
  isWheelLeft: boolean,
): number | null {
  return freeSeat(car, isWheelLeft ? WHEEL : (seat + 1) % car.seats.length);
}

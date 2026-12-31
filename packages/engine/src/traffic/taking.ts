/**
 * Taking what other people drive: the door, the driver who comes out of it, and what becomes of
 * the car afterwards.
 *
 * A car stops being traffic the moment its driver is out on the road. From then on it is a thing
 * that stands where somebody left it, and only the player moves it. The robotaxis have nobody to
 * pull out and are not on offer.
 */

import type { Mixer } from '../audio/mixer.js';
import { ejectDriver } from '../people/presence.js';
import type { WorldFrame } from '../runtime/world-layer.js';
import type { LoanedPose, LoanedRide } from '../vehicle/loaned.js';
import { driverLook } from './driver-looks.js';
import type { Car, Drive } from './driving.js';
import { isTakeable, rideOf } from './handling.js';

/** From a front door, or from the saddle. */
const DOOR_REACH_M = 2.2;
const SADDLE_REACH_M = 1.9;
const OWN_IN_STORY_M = 2.6;
/** Quicker than this and there is no getting hold of the handle. */
const SLOW_MPS = 2.6;
/** From the hand on the door to the driver on the road, and then to sitting in it. */
const PULL_S = 0.35;
const SIT_S = 0.95;
/** A car still rolling is waited for this long. */
const LATEST_PULL_S = 0.8;
/** Walked off in the meantime. */
const GONE_M = 4.5;
/** Left standing about, of those nobody will miss. The oldest goes when it is out of sight. */
export const MOST_LEFT = 3;
/** Beside the door: far enough out not to be in it. */
const STEP_OUT_M = 0.75;
/** So that whoever comes out does not come out of the player. */
const ELBOW_M = 0.8;
const ALARM_S = 6;
/** One parked car in so many minds. */
const ALARMED = 3;

export interface TakingHooks {
  readonly mixer: Mixer;
  lend(ride: LoanedRide): boolean;
  mayLend(): boolean;
  /** Where the player's hands and shoulders are meant to feel it. */
  tug(): void;
  /** Somebody has just been pulled out of what they were driving. */
  robbed?(): void;
  /** The player has just driven off in what was somebody else's. */
  took?(): void;
}

export interface Taking {
  /** Everything that is no longer traffic: driven by the player, left by them, or parked. */
  readonly cars: readonly Car[];
  /** The one the player is sitting in, or that is still rolling after they hopped off. */
  readonly driven: Car | null;
  /** Halfway through a door. The button is spoken for. */
  readonly isBusy: boolean;
  /** The one the button would take. */
  readonly near: Car | null;
  /** What the button would do, or `null` out of reach. */
  readonly prompt: string | null;
  /** Adds one with nobody in it and its doors locked. */
  park(car: Car): void;
  /** Takes one away again, unless the player ever had it. */
  forget(car: Car): void;
  isLocked(car: Car): boolean;
  update(
    frame: WorldFrame,
    drive: Drive,
    mayTake: boolean,
    deltaS: number,
    sees: (x: number, y: number, z: number, radiusM: number) => boolean,
  ): void;
  interact(): boolean;
  /** Takes back everything the player ever drove off in. The one they still sit in stays. */
  confiscate(): void;
  /** Another world. Nothing of this comes along. */
  clear(): void;
}

interface Grab {
  readonly car: Car;
  atS: number;
  isOut: boolean;
  readonly isLocked: boolean;
  hasBroken: boolean;
}

/** The front doors, driver's first. A bicycle has the one place to get on. */
export function doorsOf(car: Car): readonly { readonly x: number; readonly z: number }[] {
  const { x, z, headingRad, spec, kind } = car;
  if (kind === 'cyclist') return [{ x, z }];
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  // Where the front seats are: behind the axle in a car, on top of it in anything larger.
  const along = spec.lengthM / 2 - spec.noseM - (spec.heightM > 2 ? 0.4 : 1.35);
  const out = spec.widthM / 2;
  return [out, -out].map((side) => ({
    x: x + sin * along + cos * side,
    z: z + cos * along - sin * side,
  }));
}

/**
 * Whether the button belongs to the player's own car or bicycle, with something else this far
 * off. In the story it always does within reach: a chapter may be waiting for just that.
 */
export function isOwnNearer(frame: WorldFrame, awayM: number): boolean {
  const { player, car, bike, story } = frame;
  return [car, bike].some((mine) => {
    if (mine === null || mine === undefined) return false;
    const mineM = Math.hypot(mine.x - player.x, mine.z - player.z);
    return mineM - 1 < awayM || (story !== null && mineM < OWN_IN_STORY_M);
  });
}

/** How deep one car has to be in another to have been put there. Bumpers only ever touch. */
const SUNK = 0.8;
/** Half of the player's own car, along and across. */
const OWN_HALF_M = Object.freeze({ long: 2.2, wide: 0.9 });

/** Whether a car stands in the very place the player's own has just been put. */
export function isInside(car: Car, own: WorldFrame['car']): boolean {
  if (own === null) return false;
  const [sin, cos] = [Math.sin(own.headingRad), Math.cos(own.headingRad)];
  const [dx, dz] = [car.x - own.x, car.z - own.z];
  const turn = car.headingRad - own.headingRad;
  const [square, askew] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const [long, wide] = [car.spec.lengthM / 2, car.spec.widthM / 2];
  return (
    Math.abs(dx * sin + dz * cos) < (OWN_HALF_M.long + long * square + wide * askew) * SUNK &&
    Math.abs(dx * cos - dz * sin) < (OWN_HALF_M.wide + wide * square + long * askew) * SUNK
  );
}

export function createTaking(hooks: TakingHooks): Taking {
  const { mixer } = hooks;
  const cars: Car[] = [];
  const locked = new Set<Car>();
  /** Left by the player, oldest first. */
  const left: Car[] = [];
  let driven: Car | null = null;
  let grab: Grab | null = null;
  let near: Car | null = null;
  let latest: { readonly frame: WorldFrame; readonly drive: Drive } | null = null;
  let alarm: {
    readonly loop: ReturnType<Mixer['cueLoop']>;
    readonly car: Car;
    leftS: number;
  } | null = null;

  function hush(): void {
    alarm?.loop.stop(0.05);
    alarm = null;
  }

  function drop(car: Car): void {
    const at = cars.indexOf(car);
    if (at >= 0) cars.splice(at, 1);
    const was = left.indexOf(car);
    if (was >= 0) left.splice(was, 1);
    locked.delete(car);
    if (alarm?.car === car) hush();
  }

  function awayFrom(car: Car, x: number, z: number): number {
    return doorsOf(car).reduce(
      (best, door) => Math.min(best, Math.hypot(door.x - x, door.z - z)),
      Infinity,
    );
  }

  function find(frame: WorldFrame, drive: Drive): Car | null {
    const { player } = frame;
    let found: Car | null = null;
    let best = Infinity;
    const look = (car: Car): void => {
      if (!isTakeable(car.kind) || car.speedMps > SLOW_MPS || car === driven) return;
      if (Math.hypot(car.x - player.x, car.z - player.z) > car.spec.lengthM) return;
      if (Math.abs(car.y - player.y) > 1.5) return;
      const awayM = awayFrom(car, player.x, player.z);
      if (awayM > (car.kind === 'cyclist' ? SADDLE_REACH_M : DOOR_REACH_M) || awayM >= best) return;
      best = awayM;
      found = car;
    };
    for (const car of drive.cars) look(car);
    for (const car of cars) look(car);
    return found === null || isOwnNearer(frame, best) ? null : found;
  }

  function pullOut(car: Car, drive: Drive, frame: WorldFrame): void {
    drive.remove(car);
    settle(car);
    cars.push(car);
    const { player } = frame;
    const sin = Math.sin(car.headingRad);
    const cos = Math.cos(car.headingRad);
    const door = doorsOf(car)[0] ?? car;
    const out = car.kind === 'cyclist' ? car.spec.widthM / 2 + STEP_OUT_M : STEP_OUT_M;
    // A cyclist goes over on the side away from whoever pushed.
    const isLeft = (player.x - car.x) * cos - (player.z - car.z) * sin > 0;
    const side = car.kind === 'cyclist' && isLeft ? -out : out;
    let x = door.x + cos * side;
    let z = door.z - sin * side;
    if (Math.hypot(x - player.x, z - player.z) < ELBOW_M) {
      x -= sin * ELBOW_M * 1.4;
      z -= cos * ELBOW_M * 1.4;
    }
    ejectDriver(x, z, Math.atan2(player.x - x, player.z - z), driverLook(car));
    if (car.kind === 'cyclist') mixer.cue('bikeMount', { at: car });
    else mixer.cue('carDoorOpen', { at: door });
    hooks.tug();
    hooks.robbed?.();
  }

  function sit(car: Car, isOpen: boolean): void {
    const ride = rideOf(car, {
      isOpen,
      follow: (pose) => {
        follow(car, pose);
      },
      giveBack: () => {
        settle(car);
        if (driven === car) driven = null;
        if (cars.includes(car) && !left.includes(car)) left.push(car);
      },
      forget: () => {
        drop(car);
        if (driven === car) driven = null;
      },
    });
    if (ride === null || !hooks.lend(ride)) return;
    // Whatever was still rolling has just been given back, so this has to come after.
    driven = car;
    const was = left.indexOf(car);
    if (was >= 0) left.splice(was, 1);
  }

  function carryOn(now: Grab, frame: WorldFrame, drive: Drive, deltaS: number): void {
    const { car } = now;
    const { player } = frame;
    now.atS += deltaS;
    const isGone =
      !player.alive ||
      player.mode !== 'onFoot' ||
      player.flying ||
      Math.hypot(car.x - player.x, car.z - player.z) > GONE_M + car.spec.lengthM / 2;
    if (isGone) {
      grab = null;
      return;
    }
    if (!now.isOut) {
      // They let you, for about as long as it takes to understand what is going on.
      car.pauseS = Math.max(car.pauseS, 1);
      const isStill = car.speedMps < 0.3 && car.loose === null;
      if (now.atS < PULL_S || (!isStill && now.atS < LATEST_PULL_S)) return;
      now.isOut = true;
      pullOut(car, drive, frame);
    }
    if (now.isLocked && !now.hasBroken && now.atS > PULL_S) {
      now.hasBroken = true;
      mixer.cue('lockBreak', { at: car });
      hooks.tug();
      locked.delete(car);
      if (car.id % ALARMED === 0) {
        hush();
        alarm = { loop: mixer.cueLoop('carAlarm', { fadeInS: 0.05 }), car, leftS: ALARM_S };
      }
    }
    if (now.atS < SIT_S) return;
    grab = null;
    sit(car, !now.isLocked);
    if (driven === car) hooks.took?.();
  }

  return {
    cars,

    get driven() {
      return driven;
    },

    get isBusy() {
      return grab !== null;
    },

    get near() {
      return near;
    },

    get prompt() {
      if (near === null || grab !== null) return null;
      const what = near.kind === 'cyclist' ? 'bike' : near.kind === 'waymore' ? 'car' : near.kind;
      const name = what === 'sedan' || what === 'hatch' ? 'car' : what;
      if (!cars.includes(near)) return `to take the ${name}`;
      if (locked.has(near)) return `to break into the ${name}`;
      return near.kind === 'cyclist' ? 'to get on' : 'to get in';
    },

    park(car): void {
      settle(car);
      cars.push(car);
      locked.add(car);
    },

    forget(car): void {
      if (locked.has(car) && grab?.car !== car) drop(car);
    },

    isLocked: (car) => locked.has(car),

    update(frame, drive, mayTake, deltaS, sees): void {
      latest = { frame, drive };
      if (alarm !== null) {
        alarm.leftS -= deltaS;
        alarm.car.hazardsS = alarm.leftS;
        if (alarm.leftS <= 0) hush();
      }
      if (grab !== null) carryOn(grab, frame, drive, deltaS);
      // Driving never does this: the story puts the player's own back where one was left standing.
      if (frame.player.mode === 'onFoot' && grab === null) {
        const sunk = cars.find((car) => car !== driven && isInside(car, frame.car));
        if (sunk !== undefined) drop(sunk);
      }
      for (const car of left) {
        if (left.length <= MOST_LEFT) break;
        const isSeen =
          Math.hypot(car.x - frame.player.x, car.z - frame.player.z) < 25 ||
          sees(car.x, car.y + 1, car.z, car.spec.lengthM / 2);
        if (isSeen || car === grab?.car) continue;
        drop(car);
        break;
      }
      near = mayTake && grab === null && hooks.mayLend() ? find(frame, drive) : null;
    },

    interact(): boolean {
      if (grab !== null) return true;
      if (near === null || latest === null) return false;
      const car = near;
      near = null;
      const isOut = cars.includes(car);
      if (isOut && !locked.has(car)) {
        sit(car, false);
        return true;
      }
      if (car.kind !== 'cyclist') mixer.cue(isOut ? 'lockHit' : 'carDoorPull', { at: car });
      grab = { car, atS: 0, isOut, isLocked: isOut, hasBroken: false };
      return true;
    },

    confiscate(): void {
      for (const car of [...left]) drop(car);
    },

    clear(): void {
      hush();
      cars.length = 0;
      left.length = 0;
      locked.clear();
      driven = null;
      grab = null;
      near = null;
      latest = null;
    },
  };
}

/** Standing, nobody's foot on anything. */
export function settle(car: Car): void {
  car.isTaken = true;
  car.speedMps = 0;
  car.accelMps2 = 0;
  car.steerRad *= 0.5;
  car.hazardsS = 0;
  car.pauseS = 0;
  car.loose = null;
  car.blockedBy = null;
  car.passingM = 0;
}

/** A car of the street, where whoever drives it has it. */
export function follow(car: Car, pose: LoanedPose): void {
  car.x = pose.x;
  car.y = pose.y;
  car.z = pose.z;
  car.headingRad = pose.headingRad;
  car.pitchRad = pose.pitchRad;
  car.bankRad = pose.bankRad;
  car.diveRad = pose.diveRad;
  car.rollRad = pose.leanRad;
  car.steerRad = pose.steerRad;
  car.spinRad = pose.spinRad;
  car.rearSpinRad = pose.drivenSpinRad;
  car.speedMps = Math.abs(pose.speedMps);
  car.accelMps2 = pose.accelMps2;
}

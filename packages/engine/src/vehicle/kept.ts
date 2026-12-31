/**
 * Vehicles that belong to somebody and stand where they were left. The traffic draws them; here
 * they are put on their wheels, got into and handed back.
 */

import { createCar, type Car } from '../traffic/driving.js';
import { rideOf } from '../traffic/handling.js';
import type { Lane } from '../traffic/lanes.js';
import { doorsOf, follow, isOwnNearer, settle } from '../traffic/taking.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { createStance } from './stance.js';
import type { UsedModel } from './used-models.js';

const NONE = new Float32Array(0);
/** They keep to no lane, and a car has to be on something. */
const NOWHERE: Lane = Object.freeze({
  kind: 'lane',
  id: -1,
  street: -1,
  from: -1,
  to: -1,
  speedMps: 0,
  kerbM: 0,
  passM: 0,
  index: 0,
  control: 'free',
  isHighway: false,
  phase: 0,
  xs: NONE,
  ys: NONE,
  zs: NONE,
  at: NONE,
  lengthM: 0,
  limits: NONE,
});

const DOOR_REACH_M = 2.2;
const SADDLE_REACH_M = 1.9;
const STEP_M = 1.5;
/** Far below the numbers friends' vehicles have. */
let nextId = -100_000;

export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** Brings one out of the garage, on nothing yet: see {@link standAt}. */
export function keptCar(model: UsedModel): Car {
  nextId -= 1;
  const car = createCar(nextId, model.kind, model.look, NOWHERE);
  car.isTaken = true;
  car.isVacant = true;
  return car;
}

/** Onto its four wheels, or its two. */
export function standAt(host: WorldHost, car: Car, at: Spot): void {
  const { wheelBaseM, trackM } = car.spec;
  settle(car);
  car.x = at.x;
  car.z = at.z;
  car.headingRad = at.headingRad;
  car.steerRad = 0;
  car.diveRad = 0;
  car.rollRad = 0;
  const stance = createStance(
    { halfBaseM: wheelBaseM / 2, halfTrackM: trackM },
    (x, z) => host.wheelAt?.(x, z) ?? host.streetAt(x, z),
  );
  stance.settle(car.x, car.z, car.headingRad, 1);
  car.y = stance.y;
  car.pitchRad = -stance.pitchRad;
  car.bankRad = stance.rollRad;
}

/** Whether something else already stands there. */
export function isTakenAt(host: WorldHost, x: number, z: number, radiusM: number): boolean {
  const near: Blocker[] = [];
  host.moversNear?.(x, z, radiusM + 3, near);
  return near.some(
    (one) =>
      x > one.minX - radiusM &&
      x < one.maxX + radiusM &&
      z > one.minZ - radiusM &&
      z < one.maxZ + radiusM,
  );
}

/** How far the player is from its door or saddle, `Infinity` where they could not get in. */
export function reachM(car: Car, player: WorldFrame['player']): number {
  if (Math.abs(car.y - player.y) > STEP_M) return Infinity;
  const mostM = car.kind === 'cyclist' ? SADDLE_REACH_M : DOOR_REACH_M;
  const awayM = doorsOf(car).reduce(
    (best, door) => Math.min(best, Math.hypot(door.x - player.x, door.z - player.z)),
    Infinity,
  );
  return awayM > mostM ? Infinity : awayM;
}

/** The nearest within reach that is not the player's ordinary car or bicycle's to give way to. */
export function nearest(
  frame: WorldFrame,
  cars: Iterable<Car>,
  driven: Car | null,
): { readonly car: Car; readonly awayM: number } | null {
  let best: { car: Car; awayM: number } | null = null;
  for (const car of cars) {
    if (car === driven || car.speedMps > 0.5) continue;
    const awayM = reachM(car, frame.player);
    if (awayM < (best?.awayM ?? Infinity)) best = { car, awayM };
  }
  return best === null || isOwnNearer(frame, best.awayM) ? null : best;
}

export interface Loss {
  /** It stands where the player left it. */
  back(): void;
  /** A friend has it, and it is on their account from here on. */
  gone(): void;
}

/** @returns Whether the player sits in it now. */
export function getIn(host: WorldHost, car: Car, loss: Loss): boolean {
  const ride = rideOf(car, {
    isOpen: false,
    follow: (pose) => {
      follow(car, pose);
    },
    giveBack: () => {
      settle(car);
      loss.back();
    },
    forget: () => {
      loss.gone();
    },
  });
  return ride !== null && host.lend?.(ride) === true;
}

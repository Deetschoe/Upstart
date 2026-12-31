/**
 * Driving something that belongs to somebody else, and is drawn by them.
 *
 * The player's own car is a mesh with physics bolted on. A van off the street is already being
 * drawn, in the same two draw calls as the rest of the traffic, so all it needs is the physics:
 * an empty shell takes the place of the mesh, and after every step its pose is handed back to
 * whoever does the drawing.
 */

import type { FriendRide } from '@upstart/shared';
import { Group } from 'three';

import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { createBike, type Bike } from './bike.js';
import type { CarPose } from './collision.js';
import type { BikeFit } from './rider-pose.js';
import type { Cabin } from './seat-fit.js';
import { createStance, type Stance } from './stance.js';
import { NEUTRAL_INPUT, type VehicleTuning } from './vehicle-math.js';
import { createVehicle, type Vehicle, type VehicleBody } from './vehicle.js';

/** Where a lent vehicle has got to. One object, rewritten: copy what is to be kept. */
export interface LoanedPose {
  x: number;
  y: number;
  z: number;
  headingRad: number;
  /** The road's slope, then what the springs add. As three has them, about x and about z. */
  pitchRad: number;
  bankRad: number;
  diveRad: number;
  leanRad: number;
  /** Positive to its left. */
  steerRad: number;
  /**
   * How far the wheels are round, and the driven ones, which can spin on the spot. What is
   * driven on a bicycle is the cranks.
   */
  spinRad: number;
  drivenSpinRad: number;
  speedMps: number;
  accelMps2: number;
}

/** Where somebody sits on a bicycle, and what is there for their hands and feet. */
export interface Saddle {
  readonly y: number;
  readonly z: number;
  readonly fit: BikeFit;
}

/** Something a layer has, and the player is to drive. */
export interface LoanedRide {
  readonly kind: 'car' | 'bike';
  readonly at: { readonly x: number; readonly z: number; readonly headingRad: number };
  readonly halfWidthM: number;
  readonly halfLengthM: number;
  readonly halfTrackM: number;
  readonly halfBaseM: number;
  /** From the middle, negative. */
  readonly rearAxleM: number;
  readonly wheelRadiusM: number;
  readonly tuning: VehicleTuning;
  /** One of the two: a seat to sit in, or a saddle to sit on. */
  readonly cabin: Cabin | null;
  readonly saddle: Saddle | null;
  /** Its door already stands open: the driver has just come out of it. */
  readonly isOpen: boolean;
  /** What it is and which paint it has, for a friend's game to draw the same. */
  readonly looks?: FriendRide;
  /** Of the one engine recording: lower for something larger. */
  readonly enginePitch: number;
  /** Every frame it moves, with somebody in it or without. */
  follow(pose: LoanedPose): void;
  /** It has rolled to a stop with nobody in it, and is the lender's again. */
  giveBack(): void;
  /** A friend has it from here on, and it is no longer the lender's either. */
  forget?(): void;
}

export interface Loan {
  readonly ride: LoanedRide;
  readonly car: Vehicle | null;
  readonly bike: Bike | null;
  /** Sets it on the road. After `settle`, before the driver is put in it. */
  settle(deltaS: number): void;
  /** Tells the lender where it is. */
  report(): void;
  readonly speedMps: number;
}

/** A foot trailing on the ground, once nobody is on the pedals. */
export const HOPPED_OFF_INPUT = Object.freeze({ ...NEUTRAL_INPUT, brake: 0.3 });

export function createLoan(
  budget: SceneBudget,
  materials: MaterialRegistry,
  ride: LoanedRide,
  heightAt: (x: number, z: number) => number,
  resolvePose: (pose: CarPose) => CarPose,
): Loan {
  const { at, tuning } = ride;
  const turned = { steerRad: 0, spinRad: 0, drivenSpinRad: 0 };
  const stance: Stance = createStance(
    { halfBaseM: ride.halfBaseM, halfTrackM: ride.halfTrackM },
    heightAt,
  );
  let car: Vehicle | null = null;
  let bike: Bike | null = null;
  const tilt = new Group();
  if (ride.kind === 'car') {
    const root = new Group();
    root.add(tilt);
    const body: VehicleBody = {
      root,
      tilt,
      wheelRadiusM: ride.wheelRadiusM,
      setWheelPose(steerRad, rollRad, drivenRollRad = rollRad): void {
        turned.steerRad = -steerRad;
        turned.spinRad = rollRad;
        turned.drivenSpinRad = drivenRollRad;
      },
      setLamps: () => undefined,
    };
    car = createVehicle(budget, materials, {
      body,
      tuning,
      startX: at.x,
      startZ: at.z,
      startHeadingRad: at.headingRad,
      resolvePose,
    });
  } else {
    bike = createBike(budget, materials.get('props-atlas'), null, {
      startX: at.x,
      startZ: at.z,
      startHeadingRad: at.headingRad,
      tuning,
      resolvePose,
    });
  }
  const pose: LoanedPose = {
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    pitchRad: 0,
    bankRad: 0,
    diveRad: 0,
    leanRad: 0,
    steerRad: 0,
    spinRad: 0,
    drivenSpinRad: 0,
    speedMps: 0,
    accelMps2: 0,
  };
  const stateOf = (): Vehicle['state'] => {
    const state = car?.state ?? bike?.state;
    if (state === undefined) throw new Error('a loan is a car or a bike');
    return state;
  };

  return {
    ride,
    car,
    bike,
    get speedMps(): number {
      return stateOf().speedMps;
    },
    settle(deltaS): void {
      const { x, z, headingRad } = stateOf();
      stance.settle(x, z, headingRad, deltaS);
      if (car !== null) {
        car.groundY = stance.y;
        car.slope(stance.pitchRad, stance.rollRad);
      }
      bike?.stand(stance.y, stance.pitchRad);
    },
    report(): void {
      const state = stateOf();
      const root = car?.root ?? bike?.root;
      const sprung = car === null ? bike?.frame : tilt;
      if (root === undefined || sprung === undefined) return;
      pose.x = state.x;
      pose.y = root.position.y;
      pose.z = state.z;
      pose.headingRad = state.headingRad;
      pose.pitchRad = root.rotation.x;
      pose.bankRad = root.rotation.z;
      pose.diveRad = sprung.rotation.x;
      pose.leanRad = sprung.rotation.z;
      pose.speedMps = state.speedMps;
      pose.accelMps2 = state.longitudinalAccelMps2;
      if (bike === null) {
        pose.steerRad = turned.steerRad;
        pose.spinRad = turned.spinRad;
        pose.drivenSpinRad = turned.drivenSpinRad;
      } else {
        pose.steerRad = -state.steerRad;
        pose.spinRad = bike.wheelRad;
        pose.drivenSpinRad = bike.crankRad;
      }
      ride.follow(pose);
    },
  };
}

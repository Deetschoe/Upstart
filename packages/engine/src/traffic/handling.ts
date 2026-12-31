/**
 * What somebody else's vehicle is like to drive: how heavy, how quick, and where one sits.
 *
 * All of it is told as a difference from the player's own car, which is the one that was tuned
 * by hand. A bus is not a simulation of a bus. It is that car with a long wheelbase and a bad
 * conscience.
 */

import { BIKE_TUNING } from '../vehicle/bike.js';
import type { LoanedRide, Saddle } from '../vehicle/loaned.js';
import type { Cabin } from '../vehicle/seat-fit.js';
import { usedModelOf, type UsedManner } from '../vehicle/used-models.js';
import { DEFAULT_VEHICLE_TUNING, type VehicleTuning } from '../vehicle/vehicle-math.js';
import type { Car } from './driving.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

/** What nobody can take: the robotaxi, the police, who would mind, and what never stops. */
const KEPT = Object.freeze(['waymore', 'police', 'tourbus', 'motorbike'] as const);
export type TakeableKind = Exclude<VehicleKind, (typeof KEPT)[number]>;

export const isTakeable = (kind: VehicleKind): kind is TakeableKind =>
  !(KEPT as readonly VehicleKind[]).includes(kind);

interface Manner {
  /** Next to the player's own car. */
  readonly mass: number;
  readonly engine: number;
  readonly topMps: number;
  /** How hard it corners, and how far it leans while it does. */
  readonly grip: number;
  readonly lean: number;
  readonly steerRad: number;
  readonly enginePitch: number;
}

const CAR_MANNERS: Readonly<Record<Exclude<TakeableKind, 'cyclist'>, Manner>> = Object.freeze({
  sedan: {
    mass: 1.05,
    engine: 0.86,
    topMps: 42,
    grip: 0.92,
    lean: 1.2,
    steerRad: 0.62,
    enginePitch: 1,
  },
  hatch: {
    mass: 0.82,
    engine: 0.7,
    topMps: 38,
    grip: 0.96,
    lean: 1.25,
    steerRad: 0.66,
    enginePitch: 1.12,
  },
  pickup: {
    mass: 1.45,
    engine: 1.1,
    topMps: 38,
    grip: 0.8,
    lean: 1.45,
    steerRad: 0.6,
    enginePitch: 0.82,
  },
  van: {
    mass: 1.6,
    engine: 0.95,
    topMps: 34,
    grip: 0.7,
    lean: 1.6,
    steerRad: 0.62,
    enginePitch: 0.86,
  },
  truck: {
    mass: 3.4,
    engine: 1.5,
    topMps: 27,
    grip: 0.52,
    lean: 1.5,
    steerRad: 0.66,
    enginePitch: 0.62,
  },
  bus: {
    mass: 6,
    engine: 2.2,
    topMps: 23,
    grip: 0.42,
    lean: 1.3,
    steerRad: 0.74,
    enginePitch: 0.56,
  },
});

function tuned(kind: Exclude<TakeableKind, 'cyclist'>): VehicleTuning {
  const { mass, engine, topMps, grip, lean, steerRad } = CAR_MANNERS[kind];
  const base = DEFAULT_VEHICLE_TUNING;
  return Object.freeze({
    ...base,
    massKg: base.massKg * mass,
    engineForceN: base.engineForceN * engine,
    // Brakes are made for the weight, mostly.
    brakeForceN: base.brakeForceN * mass ** 0.85,
    reverseForceN: base.reverseForceN * mass ** 0.8,
    handbrakeForceN: base.handbrakeForceN * mass,
    scrubForceN: base.scrubForceN * mass,
    rollingResistanceN: base.rollingResistanceN * mass,
    maxSpeedMps: topMps,
    wheelBaseM: VEHICLES[kind].wheelBaseM,
    maxSteerRad: steerRad,
    maxLateralAccelMps2: base.maxLateralAccelMps2 * grip,
    bodyRollRadPerMps2: base.bodyRollRadPerMps2 * lean,
  });
}

const CAR_TUNINGS: Readonly<Record<Exclude<TakeableKind, 'cyclist'>, VehicleTuning>> =
  Object.freeze({
    sedan: tuned('sedan'),
    hatch: tuned('hatch'),
    pickup: tuned('pickup'),
    van: tuned('van'),
    truck: tuned('truck'),
    bus: tuned('bus'),
  });

/**
 * The seats of `vehicle-shapes.ts`, from the driver's side of them. One object each for life: a
 * body is fitted to a cabin once, and knows it again by this.
 */
export const CABINS: Readonly<Record<Exclude<TakeableKind, 'cyclist'>, Cabin>> = Object.freeze({
  sedan: cabin({ frontZ: -0.31, beltY: 0.89, roofY: 1.42, hipY: 0.51, floorY: 0.29 }),
  hatch: cabin({ frontZ: -0.41, beltY: 0.92, roofY: 1.5, hipY: 0.56, floorY: 0.31 }),
  pickup: cabin({ frontZ: 0.32, beltY: 1.09, roofY: 1.8, hipY: 0.76, floorY: 0.5, legsM: 0.74 }),
  van: cabin({ frontZ: 1, beltY: 1.22, roofY: 2.2, hipY: 0.86, floorY: 0.5 }),
  truck: cabin({ frontZ: 2, beltY: 1.45, roofY: 2.3, hipY: 1.09, floorY: 0.7 }),
  bus: cabin({ frontZ: 4.2, beltY: 1.2, roofY: 2.5, hipY: 0.84, floorY: 0.45 }),
});

function cabin(at: {
  frontZ: number;
  beltY: number;
  roofY: number;
  hipY: number;
  floorY: number;
  /** From the seat to the pedals. Any longer in the pickup and there are shoes in its arches. */
  legsM?: number;
}): Cabin {
  const { frontZ, beltY, roofY, hipY, floorY, legsM = 0.94 } = at;
  return Object.freeze({
    seatX: 0.38,
    hipY,
    hipZ: frontZ + 0.09,
    roofY: roofY - 0.02,
    floorY,
    pedalsZ: frontZ + legsM,
    wheel: Object.freeze({ y: beltY + 0.1, z: frontZ + 0.46, radiusM: 0.17 }),
  });
}

/** The street's bicycles have drop bars where the city's rental bikes have a sofa. */
export const STREET_SADDLE: Saddle = Object.freeze({
  y: 0.5,
  z: -0.31,
  fit: Object.freeze({
    wrist: Object.freeze({ x: 0.2, y: 1.02, z: 0.33 }),
    crank: Object.freeze({ y: 0.32, z: 0.02, longM: 0.17 }),
    pedalX: 0.1,
  }),
});

/** What years, or somebody's son, have made of it. */
export function usedTuning(from: VehicleTuning, manner: UsedManner): VehicleTuning {
  const { mass = 1, engine = 1, top = 1, grip = 1, lean = 1, brakes = 1 } = manner;
  return Object.freeze({
    ...from,
    massKg: from.massKg * mass,
    engineForceN: from.engineForceN * engine,
    brakeForceN: from.brakeForceN * brakes,
    handbrakeForceN: from.handbrakeForceN * brakes,
    maxSpeedMps: from.maxSpeedMps * top,
    maxLateralAccelMps2: from.maxLateralAccelMps2 * grip,
    bodyRollRadPerMps2: from.bodyRollRadPerMps2 * lean,
  });
}

/** Everything the player needs to drive this one off. The caller says where the pose goes. */
export function rideOf(
  car: Car,
  hooks: Pick<LoanedRide, 'follow' | 'giveBack' | 'forget' | 'isOpen'>,
): LoanedRide | null {
  const { kind, spec } = car;
  if (!isTakeable(kind)) return null;
  const isBike = kind === 'cyclist';
  const used = usedModelOf(car.look);
  const own = isBike ? BIKE_TUNING : CAR_TUNINGS[kind];
  return {
    kind: isBike ? 'bike' : 'car',
    looks: Object.freeze({ kind, paint: car.look % 0x10000 }),
    at: { x: car.x, z: car.z, headingRad: car.headingRad },
    halfWidthM: spec.widthM / 2,
    halfLengthM: spec.lengthM / 2,
    halfTrackM: spec.trackM,
    halfBaseM: spec.wheelBaseM / 2,
    rearAxleM: spec.lengthM / 2 - spec.noseM - spec.wheelBaseM,
    wheelRadiusM: spec.wheelRadiusM,
    tuning: used === null ? own : usedTuning(own, used.manner),
    cabin: isBike ? null : CABINS[kind],
    saddle: isBike ? STREET_SADDLE : null,
    enginePitch: (isBike ? 1 : CAR_MANNERS[kind].enginePitch) * (used?.manner.pitch ?? 1),
    ...hooks,
  };
}

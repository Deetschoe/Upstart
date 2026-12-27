/**
 * The rideable bicycle: the same bicycle-model maths as the car (`stepVehicle` already
 * integrates wheelbase and steer geometry), with tuning that weighs 95 kg instead of
 * 1400, and a mesh that is one InstancedMesh-shaped prop geometry on a lean group.
 *
 * A bike exists only after a lock is punched (`gameplay/street-props.ts`), so unlike the
 * car it is constructed at jack time from the content library's city-bike geometry and
 * disposed when the runtime goes down.
 *
 * The one deliberate sign flip: a car's body rolls *out* of a corner (sprung mass), a
 * bike leans *into* it, so `bodyRollRadPerMps2` is negative.
 */

import { bikePartsOf, sliceOf } from './bike-parts.js';
import type { CarPose } from './collision.js';
import { nudged } from './nudge.js';
import { CITY_BIKE_FIT } from './rider-pose.js';
import { Group, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import type { SceneBudget } from '../render/scene-budget.js';
import {
  createVehicleState,
  NEUTRAL_INPUT,
  stepVehicle,
  type VehicleInput,
  type VehicleState,
  type VehicleTuning,
} from './vehicle-math.js';

export const BIKE_TUNING: VehicleTuning = Object.freeze({
  massKg: 95,
  engineForceN: 900,
  brakeForceN: 1600,
  reverseForceN: 250,
  maxSpeedMps: 9.5,
  maxReverseSpeedMps: 1.2,
  dragCoefficient: 5.5,
  rollingResistanceN: 25,
  wheelBaseM: 1.05,
  maxSteerRad: 0.8,
  minSteerRad: 0.25,
  steerFalloffSpeedMps: 7,
  steerRateRadPerS: 3.5,
  steerReturnRateRadPerS: 5,
  maxLateralAccelMps2: 7,
  bodyRollRadPerMps2: -0.045,
  bodyPitchRadPerMps2: 0.01,
  maxBodyRollRad: 0.35,
  maxBodyPitchRad: 0.06,
  // A bike has no handbrake worth modelling: skidding the rear wheel is just braking
  // harder, so the drift machinery is tuned to do almost nothing. The forces are small
  // against the 95 kg mass, the slip cap is a wobble rather than a slide, and recovery
  // is immediate — a bicycle does not hold a drift.
  handbrakeForceN: 250,
  scrubForceN: 400,
  handbrakeSlipFraction: 0.1,
  handbrakeYawGain: 0.6,
  slipRecoveryTauS: 0.12,
  slipHoldTauS: 0.3,
  maxSlipRad: 0.2,
});

/** How fast the cosmetic lean settles. Snappier than the car: a bike is not sprung. */
const LEAN_TAU_S = 0.06;
const WHEEL_RADIUS_M = 0.34;
/** Turns of the cranks to one of the wheels. It has one gear, and no freewheel. */
const CRANK_RATIO = 0.36;

export interface Bike {
  readonly root: Group;
  /** What leans into the corners, with the saddle, the bars and the pedals on it. */
  readonly frame: Object3D;
  readonly state: VehicleState;
  /** How far round its wheels have rolled, and its cranks with them. Never wrapped. */
  readonly wheelRad: number;
  readonly crankRad: number;
  update(input: VehicleInput, deltaS: number): void;
  /** The road under it: how high, and how steep. Positive is nose up. */
  stand(groundY: number, pitchRad: number): void;
  /** Shoved by something else, as far as `resolvePose` lets it. See `Vehicle.nudge`. */
  nudge(dx: number, dz: number, turnRad: number, joltRad: number): VehicleState;
  dispose(): void;
}

export interface BikeOptions {
  readonly startX: number;
  readonly startZ: number;
  readonly startHeadingRad: number;
  /** The city bicycle's, unless it is somebody else's. */
  readonly tuning?: VehicleTuning;
  /** Keeps the bike out of the walls. The same hook, and the same contract, as the car's. */
  readonly resolvePose?: (pose: CarPose) => CarPose;
}

export function createBike(
  budget: SceneBudget,
  material: Material,
  /** `null` for a bicycle somebody else is drawing. */
  geometry: BufferGeometry | null,
  options: BikeOptions,
): Bike {
  const root = new Group();
  const lean = new Group();
  const tuning = options.tuning ?? BIKE_TUNING;

  let state = createVehicleState(options.startX, options.startZ, options.startHeadingRad);
  let leanRad = 0;
  let wheelRad = 0;
  /** The pieces under the feet, and which side a pedal is on. */
  const turning: { readonly part: Mesh; readonly way: -1 | 0 | 1 }[] = [];
  // Which way it points first, then how steep the hill is that way.
  root.rotation.order = 'YXZ';
  root.position.set(state.x, 0, state.z);
  root.rotation.y = state.headingRad;

  const id = `bike:${String(options.startX.toFixed(1))},${String(options.startZ.toFixed(1))}`;
  if (geometry !== null) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    budget.addMergedStatic(id, mesh, 'jacked bicycle, one mesh');
    // The budget parents the mesh into the scene; re-home it under the lean group so the
    // whole assembly moves as one transform.
    lean.add(mesh);
    const parts = bikePartsOf(geometry);
    if (parts !== null) {
      const { count } = geometry.getAttribute('position');
      const pedal = (count - parts.pedals) / 2;
      mesh.geometry = sliceOf(geometry, 0, parts.cranks);
      for (const [name, from, size, way] of [
        ['cranks', parts.cranks, parts.pedals - parts.cranks, 0],
        ['right pedal', parts.pedals, pedal, -1],
        ['left pedal', parts.pedals + pedal, pedal, 1],
      ] as const) {
        const part = new Mesh(sliceOf(geometry, from, size), material);
        part.castShadow = false;
        budget.addMergedStatic(`${id}:${name}`, part, 'turns under the rider’s feet');
        lean.add(part);
        turning.push({ part, way });
      }
    }
  }
  root.add(lean);

  /** The cranks turn about their middle. The pedals go round with them and stay level. */
  function turnCranks(): void {
    const { y, z, longM } = CITY_BIKE_FIT.crank;
    const crankRad = wheelRad * CRANK_RATIO;
    const down = Math.sin(crankRad);
    const ahead = Math.cos(crankRad);
    for (const { part, way } of turning) {
      if (way === 0) {
        part.rotation.x = crankRad;
        part.position.set(0, y - y * ahead + z * down, z - y * down - z * ahead);
      } else part.position.set(0, -down * longM * way, (ahead - 1) * longM * way);
    }
  }

  return {
    root,
    frame: lean,
    get state(): VehicleState {
      return state;
    },
    get wheelRad(): number {
      return wheelRad;
    },
    get crankRad(): number {
      return wheelRad * CRANK_RATIO;
    },
    update(input: VehicleInput, deltaS: number): void {
      state = stepVehicle(state, input, tuning, deltaS);
      const resolved = options.resolvePose?.(state) ?? state;
      if (resolved !== (state as CarPose)) {
        const { x, z, headingRad, speedMps } = resolved;
        state = { ...state, x, z, headingRad, speedMps };
      }
      root.position.x = state.x;
      root.position.z = state.z;
      root.rotation.y = state.headingRad;
      const target = Math.max(
        -tuning.maxBodyRollRad,
        Math.min(tuning.maxBodyRollRad, state.lateralAccelMps2 * tuning.bodyRollRadPerMps2),
      );
      const blend = 1 - Math.exp(-deltaS / LEAN_TAU_S);
      leanRad += (target - leanRad) * blend;
      lean.rotation.set(0, 0, leanRad);
      wheelRad += (state.speedMps * deltaS) / WHEEL_RADIUS_M;
      turnCranks();
    },
    stand(groundY: number, pitchRad: number): void {
      root.position.y = groundY;
      root.rotation.x = -pitchRad;
    },
    nudge(dx: number, dz: number, turnRad: number, joltRad: number): VehicleState {
      state = nudged(state, dx, dz, turnRad, options.resolvePose);
      root.position.x = state.x;
      root.position.z = state.z;
      root.rotation.y = state.headingRad;
      leanRad += joltRad;
      return state;
    },
    dispose(): void {
      if (geometry !== null) {
        budget.remove(id);
        if (turning.length > 0) {
          for (const name of ['cranks', 'right pedal', 'left pedal']) {
            budget.remove(`${id}:${name}`);
          }
        }
      }
      // The buffers belong to the content library; only the transforms are ours.
      root.clear();
    },
  };
}

export { NEUTRAL_INPUT as BIKE_NEUTRAL_INPUT };

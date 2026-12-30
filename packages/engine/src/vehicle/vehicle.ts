/**
 * A drivable car: the pure dynamics from vehicle-math.ts, bolted to the geometry from
 * car-mesh.ts.
 *
 * Everything that decides how the car *feels* lives in `vehicle-math.ts`, where it is a
 * function of numbers and can be tested in Node with no GPU. This file is the adapter, and
 * it is deliberately dull: step the state, copy it onto a `Group`, spin the wheels. If a
 * rule about grip or braking ever appears below this line, it is in the wrong file.
 *
 * The one thing that is *only* here is cosmetic weight transfer. Body roll and pitch are
 * applied to `mesh.tilt` — the sprung mass, shell and glazing together — never to the root,
 * so they cannot leak back into the dynamics: the collision box, the camera target and the
 * next integration step all read a root whose only rotation is heading. A lean that fed back
 * into the physics is a lean that oscillates.
 */

import type { Group } from 'three';

import { damp, wrapAngle } from '../core/math.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { createCarMesh, type CarMesh } from './car-mesh.js';
import type { CarPose } from './collision.js';
import { nudged } from './nudge.js';
import {
  DEFAULT_VEHICLE_TUNING,
  WHEELSPIN_FULL_MPS,
  bodyTilt,
  createVehicleState,
  speedKph,
  stepVehicle,
  type VehicleInput,
  type VehicleState,
  type VehicleTuning,
} from './vehicle-math.js';

/**
 * Time constant for the body lean, seconds.
 *
 * `bodyTilt` is a function of *this step's* acceleration, which is a step function: enter a
 * corner and the target roll appears in one frame. Damping it over ~90 ms is long enough to
 * read as mass shifting and short enough that the lean still arrives with the corner rather
 * than after it.
 */
const TILT_TAU_S = 0.09;
/** The shell's tremble at full wheelspin, about two centimetres at the bumpers. */
const SHAKE_RAD = 0.006;

/**
 * Where the driver sits, in car-local metres.
 *
 * The `y` is **below the road surface**, which looks like a mistake and is not. Measured,
 * not assumed: the seated `driving` pose stands 1.424 m from root to crown, and the
 * glasshouse runs 0.70 m to 1.40 m with the roof panel above it. Mixamo authors `driving`
 * as if the seat surface were the character's root, so the root *is* the seat, and this
 * car's cabin is lower than the seat height a real one would use. −0.10 m puts the crown
 * at 1.32 m, inside the liner with clearance, and drops the feet below the road, where
 * the ground plane hides them — the underbody skirt in car-mesh.ts covers the shins.
 *
 * **Moving this constant moves the driver off the steering wheel.** The wheel in
 * car-mesh.ts is placed on the hand positions this pose produces at this offset, so a
 * change here needs the same measurement taken again.
 *
 * `+x` is the driver's left (see the frame note below), so a left-hand-drive seat is at
 * `+x`. Exported from here rather than restated by consumers because three places now do
 * this arithmetic — the local seat, the remote assembly deriving a car from its driver's
 * wire transform, and the passenger's ride — and they must agree to the millimetre or the
 * fist misses the glass.
 */
export const DRIVER_SEAT_OFFSET = Object.freeze({ x: 0.35, y: -0.1, z: -0.15 });

/** The passenger seat: the driver's, mirrored across the centreline. */
export const PASSENGER_SEAT_OFFSET = Object.freeze({
  x: -DRIVER_SEAT_OFFSET.x,
  y: DRIVER_SEAT_OFFSET.y,
  z: DRIVER_SEAT_OFFSET.z,
});

/** What a vehicle needs of whatever is drawn for it. */
export type VehicleBody = Pick<
  CarMesh,
  'root' | 'tilt' | 'wheelRadiusM' | 'setWheelPose' | 'setLamps'
>;

export interface VehicleOptions {
  /** Drawn by somebody else. Left out, it is the player's own car. */
  readonly body?: VehicleBody;
  readonly tuning?: VehicleTuning;
  readonly startX?: number;
  readonly startZ?: number;
  /** `0` faces `+z` (South), matching {@link VehicleState.headingRad}. */
  readonly startHeadingRad?: number;
  /**
   * Called with the freshly integrated pose, returning where the car may actually be.
   *
   * This is the seam collision goes through, and it is a hook rather than a call into
   * `collision.ts` because the obstacles are a property of the *world* — which tiles are
   * resident, right now — and this file has no business knowing about tile streaming. The
   * dynamics stay pure either way: `stepVehicle` computes where the car would go, and the
   * correction is applied to its output, never fed back into its rules.
   */
  readonly resolvePose?: (pose: CarPose) => CarPose;
}

export interface Vehicle {
  /** The car's transform. The caller adds this to the scene; `createVehicle` does not. */
  readonly root: Group;
  readonly state: VehicleState;
  /**
   * How the car handles. Settable, for the same reason {@link Vehicle.groundY} is: the answer
   * depends on something outside this file — currently how drunk the driver is — and a car
   * that could only be tuned at construction would need a second car to express that.
   *
   * Swapped rather than mutated, so a caller who kept a reference to the old tuning still has
   * the numbers it had. `stepVehicle` reads it fresh every step and holds nothing across one.
   */
  tuning: VehicleTuning;
  /** For the overlay, which reports what the player would read off a dashboard. */
  readonly speedKph: number;
  /**
   * The height of the road under the car, world metres. The caller owns it.
   *
   * The mesh is authored with its tyres on its own origin, so this *is* the car's `y`. It is
   * set from outside because finding the road is a question about the world — which tiles are
   * resident, or which heightfield is loaded — and this file has no business knowing that, for
   * the same reason `resolvePose` is a hook.
   *
   * It exists because the alternative did not work. This used to be a hard `0` inside
   * `applyPose`, with the runtime writing the probed height onto `root.position.y` once a
   * frame afterwards — and the next `update` silently threw it away again, *before* the
   * driving pose and the camera focus read it back. So the car was drawn on the road while
   * the driver and the camera sat at the frame origin: a metre underground in the Mission,
   * eighty in San Francisco, which is a camera under the terrain looking at the black
   * underside of the city. Owning the number here means there is one place it can come from
   * and nothing downstream can be reading a stale zero.
   */
  groundY: number;
  /**
   * How the road lies under the car: nose up and left side up are positive. Like the height, it
   * is the caller's to find out. The whole car takes it, wheels and all, and the lean and dive
   * of the body go on top.
   */
  slope(pitchRad: number, rollRad: number): void;
  update(input: VehicleInput, deltaS: number): void;
  /** Returns the car to its start pose, at rest, with the lean and the wheels zeroed. */
  reset(): void;
  /**
   * Puts the car somewhere else, at rest, as though it had been parked there.
   *
   * `reset` with an argument, and separate from it for the same reason `reset` has no
   * argument: the start pose is where the car belongs and this is where a player has asked
   * for it. Speed, lean and steer all go to zero — a car that arrives carrying the momentum
   * it had when it was summoned is a car that drives off without you. `speedMps` is for one that
   * was driving all along, and only goes on somewhere else.
   */
  park(x: number, z: number, headingRad: number, speedMps?: number): void;
  /**
   * Shoved by something else: moved and turned as far as `resolvePose` lets it, and rocked on
   * its springs by `joltRad`. Speed and steering are left as they were.
   */
  nudge(dx: number, dz: number, turnRad: number, joltRad: number): VehicleState;
  /** Head and tail lamps, which only glow after dark. On while somebody is driving. */
  setLamps(on: boolean): void;
  dispose(): void;
}

/**
 * Builds a car and declares its two meshes to the scene budget.
 *
 * `root` is left unparented on purpose: what the car is attached to — the scene, a tile
 * group, a replay rig — is the caller's decision, and `SceneBudget` has already accounted
 * for both meshes wherever they end up (see the note in car-mesh.ts).
 */
export function createVehicle(
  budget: SceneBudget,
  materials: MaterialRegistry,
  options: VehicleOptions = {},
): Vehicle {
  let tuning = options.tuning ?? DEFAULT_VEHICLE_TUNING;
  const startX = options.startX ?? 0;
  const startZ = options.startZ ?? 0;
  const startHeadingRad = options.startHeadingRad ?? 0;
  const resolvePose = options.resolvePose;

  const mesh: VehicleBody = options.body ?? createCarMesh(budget, materials);

  let state = createVehicleState(startX, startZ, startHeadingRad);
  let rollRad = 0;
  let pitchRad = 0;
  /**
   * Accumulated wheel rotation, wrapped into `(-PI, PI]` every step.
   *
   * Ten minutes of benchmark at 45 m/s is 27 km, which is 79,000 radians on a 0.34 m
   * tyre — about 12,600 revolutions. Nothing downstream cares which revolution it is, and
   * feeding an ever-growing argument to the `sin`/`cos` inside `setFromEuler` costs
   * precision for no reason. Same reasoning as the heading wrap in vehicle-math.ts.
   */
  let wheelRollRad = 0;
  /** The same for the driven pair, which part company with the front pair in a burnout. */
  let drivenRollRad = 0;
  let shakeS = 0;
  /** See {@link Vehicle.groundY}. Zero until a caller probes the world and says otherwise. */
  let groundY = 0;

  // Which way it points first, then how the hill lies that way.
  mesh.root.rotation.order = 'YXZ';

  const applyPose = (): void => {
    // There is still no suspension: the car is *placed* on the road rather than sprung on it,
    // and the mesh is authored with its tyres already touching its own origin.
    mesh.root.position.set(state.x, groundY, state.z);
    mesh.root.rotation.y = state.headingRad;
    // Pitch is negated; roll is not, and the asymmetry is the frame's doing.
    //
    // `bodyTilt` documents positive pitch as nosing up, but a positive rotation about +x
    // tips the +z nose *down* — hence the minus. Roll needs no minus: `bodyTilt` documents
    // positive roll as leaning right, and because the car faces South at heading 0, its
    // local +x points East, which is the driver's *left*. A positive rotation about +z
    // carries the roof toward -x, and -x is the driver's right. The two inversions cancel.
    //
    // The sanity check is that a right turn (steer > 0) gives a negative yaw rate, hence
    // negative lateral acceleration, hence negative roll — the body leaning *out* of the
    // corner, which is what a car does and a motorcycle does not.
    //
    // Set on `tilt`, which carries the glazing as well as the shell. Setting it on `body`
    // alone left the lamps and windows behind on every corner — see the note in car-mesh.ts.
    const shake = SHAKE_RAD * (state.wheelspinMps / WHEELSPIN_FULL_MPS);
    mesh.tilt.rotation.set(
      -pitchRad + shake * Math.sin(shakeS * 71),
      0,
      rollRad + shake * Math.sin(shakeS * 53),
    );
    mesh.setWheelPose(state.steerRad, wheelRollRad, drivenRollRad);
  };

  applyPose();

  return {
    root: mesh.root,
    setLamps: mesh.setLamps,

    get tuning(): VehicleTuning {
      return tuning;
    },

    set tuning(next: VehicleTuning) {
      tuning = next;
    },

    get state(): VehicleState {
      return state;
    },

    get speedKph(): number {
      return speedKph(state.speedMps);
    },

    get groundY(): number {
      return groundY;
    },

    set groundY(next: number) {
      groundY = next;
      // Written straight through as well as remembered, so the car is at the right height
      // whichever side of `update` the caller sets it from. The bug this replaces was
      // entirely an argument about that order.
      mesh.root.position.y = next;
    },

    slope(slopePitchRad: number, slopeRollRad: number): void {
      mesh.root.rotation.x = -slopePitchRad;
      mesh.root.rotation.z = slopeRollRad;
    },

    update(input: VehicleInput, deltaS: number): void {
      // A backgrounded tab resumes with a delta of many seconds, and the frame loop is
      // expected to clamp it. A zero or negative step is still a no-op rather than a
      // rewind: `stepVehicle` already refuses it, and the damping below would otherwise
      // run on a step the dynamics ignored.
      if (deltaS <= 0) {
        return;
      }

      state = stepVehicle(state, input, tuning, deltaS);

      if (resolvePose !== undefined) {
        const resolved = resolvePose(state);
        // Identity means the step was clear, which is nearly every step. Comparing the
        // object rather than its fields keeps the common case free.
        if (resolved !== (state as CarPose)) {
          // Only the fields collision owns are taken. Steer angle and both
          // accelerations still describe what the driver asked for and what the dynamics
          // did with it, and a resolver that could rewrite them would be able to fake a
          // corner the car never took — the body lean reads those.
          state = {
            ...state,
            x: resolved.x,
            z: resolved.z,
            headingRad: resolved.headingRad,
            speedMps: resolved.speedMps,
          };
        }
      }

      // Rolling without slipping: one wheel revolution per 2πr of travel. Sign follows
      // from the frame — positive speed is travel toward +z, and a positive rotation about
      // the wheel's own +x axis carries the top of the tyre that way.
      const turned = (state.speedMps / mesh.wheelRadiusM) * deltaS;
      wheelRollRad = wrapAngle(wheelRollRad + turned);
      drivenRollRad = wrapAngle(
        drivenRollRad + turned + (state.wheelspinMps / mesh.wheelRadiusM) * deltaS,
      );
      shakeS = (shakeS + deltaS) % 100;

      const target = bodyTilt(state.lateralAccelMps2, state.longitudinalAccelMps2, tuning);
      rollRad = damp(rollRad, target.rollRad, TILT_TAU_S, deltaS);
      pitchRad = damp(pitchRad, target.pitchRad, TILT_TAU_S, deltaS);

      applyPose();
    },

    reset(): void {
      state = createVehicleState(startX, startZ, startHeadingRad);
      rollRad = 0;
      pitchRad = 0;
      wheelRollRad = 0;
      drivenRollRad = 0;
      applyPose();
    },

    park(x: number, z: number, headingRad: number, speedMps = 0): void {
      state = { ...createVehicleState(x, z, headingRad), speedMps };
      rollRad = 0;
      pitchRad = 0;
      wheelRollRad = 0;
      drivenRollRad = 0;
      applyPose();
    },

    nudge(dx: number, dz: number, turnRad: number, joltRad: number): VehicleState {
      state = nudged(state, dx, dz, turnRad, resolvePose);
      rollRad += joltRad;
      applyPose();
      return state;
    },

    /**
     * Detaches the car from whatever it was parented to.
     *
     * Geometries and materials are not touched here: they belong to the `SceneBudget` and
     * the material registry that issued them, and both have their own `dispose`. Freeing a
     * material from here would pull it out from under every other car sharing it.
     */
    dispose(): void {
      mesh.root.removeFromParent();
    },
  };
}

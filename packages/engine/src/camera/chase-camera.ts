/**
 * Third-person chase camera for the vehicle.
 *
 * Distinct from `./follow-camera.ts`, which is a pointer-lock mouse-look arm for the
 * character. A car camera has the opposite job: the player is steering with the same
 * input that should aim the camera, so the camera has to aim itself and the mouse has to
 * stay out of it.
 *
 * Three behaviours make it read as a driving camera rather than a rigid boom:
 *
 * - **The arm lags the car's heading, it does not track it.** Snapping the camera to the
 *   car's yaw removes all sense of rotation — the world spins and the car sits still.
 *   Lagging by a damped angle means a hard turn swings the car across frame first and the
 *   camera catches up, which is what makes the turn legible.
 *
 * - **The arm lengthens and lowers with speed.** More of the road ahead when it matters,
 *   and a flatter angle so the horizon rises. This is the cheapest speed cue available and
 *   it costs nothing per frame.
 *
 * - **Reversing flips the arm's target to the front of the car**, because a reverse camera
 *   that stays behind is a camera pointed at nothing you need to see.
 *
 * All damping is `1 - e^(-dt/tau)`, so behaviour is identical at 30, 60 and 144 Hz. A
 * camera tuned with a naive per-frame lerp feels correct on exactly one machine.
 */

import { Vector3, type PerspectiveCamera } from 'three';
import { approachAlpha, damp, wrapAngle } from '../core/math.js';

export interface ChaseCameraOptions {
  readonly camera: PerspectiveCamera;
  /** Arm length at rest, metres. Defaults to 7.5. */
  readonly restDistanceM?: number;
  /** Extra arm length at top speed, metres. Defaults to 3.5. */
  readonly speedDistanceM?: number;
  /** Arm height above the car's origin at rest, metres. Defaults to 3.1. */
  readonly restHeightM?: number;
  /** Speed at which the speed-dependent terms reach full effect. Defaults to 40 m/s. */
  readonly referenceSpeedMps?: number;
}

/** The pose the camera is asked to frame. Supplied by the vehicle each frame. */
export interface ChaseTarget {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
}

export interface ChaseCamera {
  readonly camera: PerspectiveCamera;
  update(deltaS: number, target: ChaseTarget): void;
  /** Places the camera at its ideal pose immediately. Use after a teleport or reset. */
  snap(target: ChaseTarget): void;
}

/** Seconds for the arm's yaw to close ~63% of the gap to the car's heading. */
const YAW_TAU_S = 0.22;
/** Position damping. Tighter than yaw so the car does not drift within the frame. */
const POSITION_TAU_S = 0.09;
/** How much the arm drops at reference speed, metres. */
const SPEED_HEIGHT_DROP_M = 0.75;
/** The look-at point rides ahead of the car so the road, not the roof, is centred. */
const LOOK_AHEAD_M = 6;
const LOOK_HEIGHT_M = 1.4;
/** Below this speed the car is treated as stationary and the arm stops flipping about. */
const REVERSE_THRESHOLD_MPS = -0.8;

export function createChaseCamera(options: ChaseCameraOptions): ChaseCamera {
  const {
    camera,
    restDistanceM = 7.5,
    speedDistanceM = 3.5,
    restHeightM = 3.1,
    referenceSpeedMps = 40,
  } = options;

  let armYawRad = 0;
  let initialised = false;

  const desired = new Vector3();
  const smoothed = new Vector3();
  const focus = new Vector3();

  function idealPose(target: ChaseTarget, armYaw: number): void {
    const speedFraction = Math.min(1, Math.abs(target.speedMps) / referenceSpeedMps);
    const distance = restDistanceM + speedDistanceM * speedFraction;
    const height = restHeightM - SPEED_HEIGHT_DROP_M * speedFraction;

    // Forward for heading θ is (sin θ, cos θ) — see vehicle-math.ts. The arm sits at
    // minus that, i.e. behind the car.
    desired.set(
      target.x - Math.sin(armYaw) * distance,
      height,
      target.z - Math.cos(armYaw) * distance,
    );
    // Never below the street. The proving ground is flat, so a constant floor is honest;
    // a real city needs a ground query here.
    desired.y = Math.max(desired.y, 0.8);

    focus.set(
      target.x + Math.sin(target.headingRad) * LOOK_AHEAD_M,
      LOOK_HEIGHT_M,
      target.z + Math.cos(target.headingRad) * LOOK_AHEAD_M,
    );
  }

  /**
   * The heading the arm wants, which is the car's heading — reversed when the car is
   * genuinely travelling backwards rather than merely pointed that way.
   */
  function targetArmYaw(target: ChaseTarget): number {
    return target.speedMps < REVERSE_THRESHOLD_MPS
      ? wrapAngle(target.headingRad + Math.PI)
      : target.headingRad;
  }

  function snap(target: ChaseTarget): void {
    armYawRad = targetArmYaw(target);
    idealPose(target, armYawRad);
    smoothed.copy(desired);
    camera.position.copy(smoothed);
    camera.lookAt(focus);
    initialised = true;
  }

  function update(deltaS: number, target: ChaseTarget): void {
    if (!initialised) {
      snap(target);
      return;
    }

    // Damp the *shortest* angular difference. Damping the raw angles makes the camera
    // take the long way round every time the heading crosses ±π.
    const delta = wrapAngle(targetArmYaw(target) - armYawRad);
    armYawRad = wrapAngle(armYawRad + delta * approachAlpha(deltaS, YAW_TAU_S));

    idealPose(target, armYawRad);

    smoothed.set(
      damp(smoothed.x, desired.x, POSITION_TAU_S, deltaS),
      damp(smoothed.y, desired.y, POSITION_TAU_S, deltaS),
      damp(smoothed.z, desired.z, POSITION_TAU_S, deltaS),
    );

    camera.position.copy(smoothed);
    camera.lookAt(focus);
  }

  return { camera, update, snap };
}

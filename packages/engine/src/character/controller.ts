/**
 * Kinematic character controller.
 *
 * Kinematic, not physical: the character is moved directly rather than by integrating
 * forces. A life-sim wants a character that stops when you stop, and a rigidbody wants to
 * slide, tip and jitter. There is no world collision yet — the ground plane is y = 0.
 */

import { Euler, type Object3D, Quaternion, Vector3 } from 'three';

import type { MoveIntent } from '../input/keyboard.js';

export const WALK_SPEED_MPS = 1.5;
export const RUN_SPEED_MPS = 4.2;
export const SPRINT_SPEED_MPS = 6.4;

/** Metres per second squared. Reaching full speed in ~0.15 s reads as responsive without
 * looking instantaneous. */
const ACCELERATION = 28;
const DECELERATION = 34;

/** Radians per second. A full 180 takes ~0.2 s — fast enough that a tap reads as an
 * immediate change of direction rather than a drift. */
const TURN_RATE = 16;

/** Below this the character is effectively standing, so heading snaps instead of turning.
 * Arcing out of a standstill looks like indecision; arcing at speed looks like momentum. */
const SNAP_SPEED_MPS = 0.6;

const GRAVITY_MPS2 = -22;
const JUMP_SPEED_MPS = 6.2;

/** Stamina is spent while sprinting and recovers when not. Sprint is unavailable until
 * it has recovered past this, so it cannot be stutter-tapped for free speed. */
const STAMINA_MAX_S = 6;
const STAMINA_RECOVERY_PER_S = 0.6;
const SPRINT_REARM_S = 1.5;

export interface CharacterController {
  readonly object: Object3D;
  /** Horizontal ground speed, m/s. Drives animation rate. */
  readonly speedMps: number;
  /** Ground-plane heading in radians, matching the mesh's yaw. */
  readonly headingRad: number;
  readonly grounded: boolean;
  /** True on the frame the character leaves the ground. */
  readonly tookOff: boolean;
  /** True on the frame the character lands. */
  readonly landed: boolean;
  /** 0..1, for the HUD. */
  readonly stamina: number;
  readonly sprinting: boolean;
  update(deltaS: number, intent: MoveIntent, cameraYawRad: number): void;
  teleport(x: number, y: number, z: number): void;
}

export function createCharacterController(object: Object3D): CharacterController {
  // Heading and speed are tracked separately rather than as a velocity vector. Lerping
  // the components independently makes the *magnitude* dip whenever direction changes —
  // a hard turn passes through near-zero speed, which stalls the character mid-sprint and
  // flickers the animation across its speed thresholds. Steering a heading instead keeps
  // speed constant through a turn, so a sprint curves rather than stopping.
  let headingRad = 0;
  let speedMps = 0;
  let verticalMps = 0;
  let grounded = true;
  let tookOff = false;
  let landed = false;
  let staminaS = STAMINA_MAX_S;
  let sprintLocked = false;
  let sprinting = false;

  // Reused every frame. Allocating vectors in the update loop is how a game acquires a
  // sawtooth heap profile and a stutter every few seconds.
  const desired = new Vector3();
  const facing = new Euler(0, 0, 0, 'YXZ');
  const targetQuat = new Quaternion();

  return {
    object,

    get speedMps(): number {
      return speedMps;
    },

    get headingRad(): number {
      return headingRad;
    },

    get grounded(): boolean {
      return grounded;
    },

    get tookOff(): boolean {
      return tookOff;
    },

    get landed(): boolean {
      return landed;
    },

    get stamina(): number {
      return staminaS / STAMINA_MAX_S;
    },

    get sprinting(): boolean {
      return sprinting;
    },

    teleport(x: number, y: number, z: number): void {
      object.position.set(x, y, z);
      speedMps = 0;
      verticalMps = 0;
      grounded = y <= 0;
    },

    update(deltaS: number, intent: MoveIntent, cameraYawRad: number): void {
      const wantsMove = intent.x !== 0 || intent.z !== 0;

      // Camera-relative. Forward is the camera's heading projected onto the ground; the
      // character then turns to face wherever that points, which is why there is no
      // walk-backwards clip — pressing S simply aims the character at the camera.
      const sin = Math.sin(cameraYawRad);
      const cos = Math.cos(cameraYawRad);
      desired.set(intent.x * cos - intent.z * sin, 0, -intent.x * sin - intent.z * cos);

      const canSprint = intent.sprint && wantsMove && !sprintLocked && staminaS > 0;
      sprinting = canSprint;

      if (canSprint) {
        staminaS = Math.max(0, staminaS - deltaS);
        if (staminaS === 0) {
          // Lock until meaningfully recovered, so an exhausted sprint cannot be
          // re-triggered by mashing Shift.
          sprintLocked = true;
        }
      } else {
        staminaS = Math.min(STAMINA_MAX_S, staminaS + deltaS * STAMINA_RECOVERY_PER_S);
        if (sprintLocked && staminaS >= SPRINT_REARM_S) {
          sprintLocked = false;
        }
      }

      const targetSpeed = wantsMove ? (canSprint ? SPRINT_SPEED_MPS : RUN_SPEED_MPS) : 0;
      const rate = wantsMove ? ACCELERATION : DECELERATION;
      speedMps = approach(speedMps, targetSpeed, rate * deltaS);

      // Steer the heading toward the requested direction. Speed is untouched here, so a
      // turn at a sprint stays a sprint — the character curves around instead of stalling.
      if (wantsMove) {
        // The mesh faces +z in bind pose, so atan2(x, z) is the yaw that points it along
        // the desired direction.
        const targetHeading = Math.atan2(desired.x, desired.z);
        if (speedMps < SNAP_SPEED_MPS) {
          headingRad = targetHeading;
        } else {
          const delta = shortestAngle(headingRad, targetHeading);
          const step = TURN_RATE * deltaS;
          headingRad += Math.abs(delta) <= step ? delta : Math.sign(delta) * step;
        }
      }

      if (grounded && intent.edges.jump) {
        verticalMps = JUMP_SPEED_MPS;
        grounded = false;
        tookOff = true;
      } else {
        tookOff = false;
      }
      if (!grounded) {
        verticalMps += GRAVITY_MPS2 * deltaS;
      }

      // Travel along the heading, not along the raw input. This is what makes the turn an
      // arc rather than a sideways snap.
      object.position.x += Math.sin(headingRad) * speedMps * deltaS;
      object.position.z += Math.cos(headingRad) * speedMps * deltaS;
      object.position.y += verticalMps * deltaS;

      landed = false;
      if (object.position.y <= 0) {
        object.position.y = 0;
        verticalMps = 0;
        landed = !grounded;
        grounded = true;
      }

      facing.y = headingRad;
      targetQuat.setFromEuler(facing);
      object.quaternion.copy(targetQuat);
    },
  };
}

/** Signed shortest rotation from `from` to `to`, in (-PI, PI]. Without this a turn past
 * the ±PI seam spins the long way round. */
function shortestAngle(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let delta = (to - from) % twoPi;
  if (delta > Math.PI) {
    delta -= twoPi;
  } else if (delta < -Math.PI) {
    delta += twoPi;
  }
  return delta;
}

function approach(current: number, target: number, maxDelta: number): number {
  const difference = target - current;
  if (Math.abs(difference) <= maxDelta) {
    return target;
  }
  return current + Math.sign(difference) * maxDelta;
}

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

/** Radians per second. A full 180 takes ~0.3 s, which matches the turn clips. */
const TURN_RATE = 11;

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
  readonly grounded: boolean;
  /** 0..1, for the HUD. */
  readonly stamina: number;
  readonly sprinting: boolean;
  update(deltaS: number, intent: MoveIntent, cameraYawRad: number): void;
  teleport(x: number, y: number, z: number): void;
}

export function createCharacterController(object: Object3D): CharacterController {
  const velocity = new Vector3();
  let verticalMps = 0;
  let grounded = true;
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
      return Math.hypot(velocity.x, velocity.z);
    },

    get grounded(): boolean {
      return grounded;
    },

    get stamina(): number {
      return staminaS / STAMINA_MAX_S;
    },

    get sprinting(): boolean {
      return sprinting;
    },

    teleport(x: number, y: number, z: number): void {
      object.position.set(x, y, z);
      velocity.set(0, 0, 0);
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

      const targetX = desired.x * targetSpeed;
      const targetZ = desired.z * targetSpeed;
      const rate = wantsMove ? ACCELERATION : DECELERATION;
      velocity.x = approach(velocity.x, targetX, rate * deltaS);
      velocity.z = approach(velocity.z, targetZ, rate * deltaS);

      if (grounded && intent.edges.jump) {
        verticalMps = JUMP_SPEED_MPS;
        grounded = false;
      }
      if (!grounded) {
        verticalMps += GRAVITY_MPS2 * deltaS;
      }

      object.position.x += velocity.x * deltaS;
      object.position.z += velocity.z * deltaS;
      object.position.y += verticalMps * deltaS;

      if (object.position.y <= 0) {
        object.position.y = 0;
        verticalMps = 0;
        grounded = true;
      }

      // Turn to face travel. Driven by intent rather than by velocity so the character
      // starts turning on the first frame instead of after it has already drifted.
      if (wantsMove) {
        // The mesh faces +z in bind pose; atan2 of the desired heading gives the yaw
        // that points it there.
        facing.y = Math.atan2(desired.x, desired.z);
        targetQuat.setFromEuler(facing);
        object.quaternion.rotateTowards(targetQuat, TURN_RATE * deltaS);
      }
    },
  };
}

function approach(current: number, target: number, maxDelta: number): number {
  const difference = target - current;
  if (Math.abs(difference) <= maxDelta) {
    return target;
  }
  return current + Math.sign(difference) * maxDelta;
}

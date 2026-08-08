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

/**
 * Radians per second. A 90 takes ~0.17 s and a full 180 ~0.35 s.
 *
 * This was 16 for one revision and that was too fast: the turn completed inside four
 * frames, which does not read as turning at all — it reads as the character teleporting to
 * a new facing. A 180 in particular has to pick a side (`shortestAngle` resolves an exact
 * reversal clockwise), and at 16 rad/s that choice looked like a glitch to the right rather
 * than a spin. Slow enough to see, fast enough not to feel like steering a boat.
 */
const TURN_RATE = 9;

/** Below this the character is effectively standing, so heading snaps instead of turning.
 * Arcing out of a standstill looks like indecision; arcing at speed looks like momentum. */
const SNAP_SPEED_MPS = 0.6;

/**
 * Speed retained when running exactly backwards from the current heading, blending to full
 * speed as the heading comes into line.
 *
 * Without a cost, a turn is free: you hold full sprint through every direction change and
 * can zig-zag across the map at top speed, which is both too quick and weightless. With too
 * much cost you get the bug this replaced, where speed collapsed to near-zero mid-turn and
 * stalled the character. 0.7 is a cost you can feel that never drops the animator out of
 * its run band.
 */
const TURN_SPEED_FLOOR = 0.7;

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
  /**
   * Multiplier on walk, run and sprint speed. Defaults to 1.
   *
   * Being drunk is the case that needs it. The drunk clips are authored at 0.63 m/s walking
   * against a sober 1.84, so a drunk character running at the sober 4.2 m/s would play a
   * stagger at triple rate — which reads as comedy, not impairment. Slowing the *character*
   * rather than only the clip is also the honest reading of "being drunk is bad for you":
   * it costs you something, instead of being a filter over the same movement.
   */
  speedScale: number;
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
  let speedScale = 1;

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

    get speedScale(): number {
      return speedScale;
    },

    set speedScale(next: number) {
      // A zero or negative scale would leave the character unable to move with no visible
      // cause, so the floor is a slow shuffle rather than a standstill.
      speedScale = Math.max(0.1, next);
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

      // The mesh faces +z in bind pose, so atan2(x, z) is the yaw that points it along the
      // desired direction. Computed before the speed cap because the cap depends on it.
      const targetHeading = wantsMove ? Math.atan2(desired.x, desired.z) : headingRad;
      const headingError = shortestAngle(headingRad, targetHeading);

      // Turning costs speed, but only some of it. Scaling by cos(error) alone would take a
      // 180 down to zero and stall the character mid-sprint; lifting the floor to 0.7 keeps
      // the turn continuous while still making a hard change of direction cost something.
      const alignment = (Math.cos(headingError) + 1) / 2;
      const cap = TURN_SPEED_FLOOR + (1 - TURN_SPEED_FLOOR) * alignment;

      const full = (canSprint ? SPRINT_SPEED_MPS : RUN_SPEED_MPS) * speedScale;
      const targetSpeed = wantsMove ? full * cap : 0;
      const rate = wantsMove ? ACCELERATION : DECELERATION;
      speedMps = approach(speedMps, targetSpeed, rate * deltaS);

      // Steer the heading toward the requested direction. Speed is capped rather than
      // zeroed above, so a turn at a sprint stays a sprint — the character curves around
      // and slows a little instead of stopping dead.
      if (wantsMove) {
        if (speedMps < SNAP_SPEED_MPS) {
          headingRad = targetHeading;
        } else {
          const step = TURN_RATE * deltaS;
          headingRad +=
            Math.abs(headingError) <= step ? headingError : Math.sign(headingError) * step;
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

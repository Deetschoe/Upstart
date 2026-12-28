/**
 * Looking through the player's own eyes while the phone is out.
 *
 * The follow camera goes on working underneath and writes the picture afresh every frame. This is
 * laid over what it wrote, so nothing has to be put back: when the phone is gone, so is this, and
 * the arm is exactly where it would have been.
 */

import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';

import { clamp, lerp } from '../core/math.js';

/** From behind the back to the eyes, and the same back again. */
export const RAISE_S = 0.3;
/**
 * The city is drawn from half a metre on, which is most of a car's dashboard, and all of a wall
 * somebody leans against.
 */
const NEAR_M = 0.12;
/** The eyes are in front of the middle of the head, where the bone is. */
const EYE_AHEAD_M = 0.1;
/** And over it: from where the neck ends, a driver looks into the back of the bonnet. */
const EYE_UP_M = 0.2;
/** Nearer than this to a head, the picture would be the inside of it. */
const BODY_GONE_M = 1.1;
/** An arm's length. In a car the windscreen is nearer than that. */
export const SELFIE_REACH_M = 0.95;
export const SELFIE_REACH_SEATED_M = 0.62;
/** Closer than this a face is only a nose. */
const SELFIE_NEAREST_M = 0.4;
/** A nose that near would fill the picture, so the lens sees this much wider at the most. */
const SELFIE_WIDEST = 1.7;
/** Held a little high and to one side, as everybody does. */
const SELFIE_UP_M = 0.12;
const SELFIE_ASIDE_M = 0.16;
/** Falling faster than this is falling, and not coming down a kerb or a step. */
const FALL_MPS = 6;
/** Hovering to look at a message is fine. Reading at speed is how one meets a tower. */
const FLY_MPS = 9;
/** After a knock, until the phone would stay in the hand. */
const SHAKEN_S = 1.2;

export interface PhoneSafety {
  readonly alive: boolean;
  readonly verticalMps: number;
  readonly grounded: boolean;
  readonly flying: boolean;
  readonly speedMps: number;
  /** Seconds since something last hit them. */
  readonly sinceHurtS: number;
}

/** Whether a hand is free and the camera safe with it: not falling, not knocked down. */
export function mayHoldPhone(now: PhoneSafety): boolean {
  if (!now.alive || now.sinceHurtS < SHAKEN_S) return false;
  if (now.flying) return Math.hypot(now.speedMps, now.verticalMps) < FLY_MPS;
  return now.grounded || now.verticalMps > -FALL_MPS;
}

export interface PhoneViewFrame {
  readonly deltaS: number;
  /** The phone is up and wanted. False lets the view go back. */
  readonly isOut: boolean;
  /** Reduced motion: a cut instead of a move. */
  readonly isInstant: boolean;
  /** The lens on the front: looking back at whoever holds it. */
  readonly isSelfie: boolean;
  /** `1` as the eye sees it, `3` three times as near. */
  readonly zoom: number;
  /** Where the head sits on the neck, now. */
  readonly head: Vector3;
  /** Where they look, `0` along +z. */
  readonly headingRad: number;
  /** Up is positive. With the slope of the car they sit in, if they sit in one. */
  readonly tiltRad: number;
  /** How far away a selfie is taken from. */
  readonly reachM: number;
}

export interface PhoneView {
  /** `0` behind the back, `1` in the eyes. */
  readonly amount: number;
  /** Too near to the head, or in it: the body must not be drawn. */
  readonly hidesBody: boolean;
  /** Call right after the follow camera has written its picture. */
  apply(frame: PhoneViewFrame): void;
}

/** One step of the move, before it is eased. */
export function stepRaise(now: number, isOut: boolean, deltaS: number, isInstant: boolean): number {
  if (isInstant) return isOut ? 1 : 0;
  return clamp(now + ((isOut ? 1 : -1) * deltaS) / RAISE_S, 0, 1);
}

const eased = (t: number): number => t * t * (3 - 2 * t);
const wrapped = (angleRad: number): number => Math.atan2(Math.sin(angleRad), Math.cos(angleRad));

export function createPhoneView(
  camera: PerspectiveCamera,
  /** How much of a line is clear of walls, `0`-`1`. */
  clearance: (from: Vector3, to: Vector3) => number,
): PhoneView {
  const eye = new Vector3();
  const look = new Quaternion();
  const angles = new Euler(0, 0, 0, 'YXZ');
  const probe = new Vector3();
  let raised = 0;
  let nearBefore: number | null = null;
  let hidesBody = false;
  /** Against a wall the arm is shorter, and the lens makes up for it. */
  let wider = 1;

  /** Unless a new world has been put up in the meantime, with a near plane of its own. */
  function giveBackNear(): void {
    if (nearBefore !== null && camera.near === NEAR_M) {
      camera.near = nearBefore;
      camera.updateProjectionMatrix();
    }
    nearBefore = null;
  }

  function aimSelfie({ head, headingRad, reachM, tiltRad }: PhoneViewFrame): void {
    const aheadX = Math.sin(headingRad);
    const aheadZ = Math.cos(headingRad);
    probe.set(
      head.x + aheadX * reachM - aheadZ * SELFIE_ASIDE_M,
      head.y + SELFIE_UP_M - Math.sin(tiltRad) * reachM * 0.6,
      head.z + aheadZ * reachM + aheadX * SELFIE_ASIDE_M,
    );
    const clear = clearance(head, probe);
    const farM = Math.max(SELFIE_NEAREST_M, probe.distanceTo(head) * clear);
    wider = clamp(probe.distanceTo(head) / farM, 1, SELFIE_WIDEST);
    eye.copy(probe).sub(head).setLength(farM).add(head);
    const back = probe.copy(head).sub(eye).normalize();
    angles.set(Math.asin(back.y), wrapped(Math.atan2(back.x, back.z) + Math.PI), 0);
  }

  function aimEye({ head, headingRad, tiltRad }: PhoneViewFrame): void {
    probe.set(
      head.x + Math.sin(headingRad) * EYE_AHEAD_M,
      head.y + EYE_UP_M,
      head.z + Math.cos(headingRad) * EYE_AHEAD_M,
    );
    eye.copy(head).lerp(probe, clearance(head, probe));
    // The camera looks along its own -z, half a turn from what a heading of zero is.
    angles.set(tiltRad, headingRad + Math.PI, 0);
  }

  return {
    get amount() {
      return raised;
    },
    get hidesBody() {
      return hidesBody;
    },

    apply(frame): void {
      raised = stepRaise(raised, frame.isOut, frame.deltaS, frame.isInstant);
      if (raised === 0) {
        hidesBody = false;
        giveBackNear();
        return;
      }
      const isSelfie = frame.isSelfie && frame.isOut;
      wider = 1;
      if (isSelfie) aimSelfie(frame);
      else aimEye(frame);
      look.setFromEuler(angles);
      const amount = eased(raised);
      // A lens is turned round in one go. Half a turn past one's own ear is no picture.
      camera.position.lerp(eye, isSelfie ? 1 : amount);
      camera.quaternion.slerp(look, isSelfie ? 1 : amount);
      hidesBody = !isSelfie && camera.position.distanceTo(frame.head) < BODY_GONE_M;

      const halfRad = (camera.fov * Math.PI) / 360;
      const lens = Math.max(1, frame.zoom) / wider;
      const zoomedDeg = (Math.atan(Math.tan(halfRad) / lens) * 360) / Math.PI;
      const isNew = nearBefore === null;
      if (isNew) {
        nearBefore = camera.near;
        camera.near = Math.min(camera.near, NEAR_M);
      }
      if (isNew || lens !== 1) {
        camera.fov = lerp(camera.fov, zoomedDeg, amount);
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },
  };
}

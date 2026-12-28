/**
 * Pulling a face for one's own camera: one arm holds the phone out, the other does something daft.
 */

import { Quaternion, Vector3, type Object3D } from 'three';

import { boneOf, fold, sidesOf, turnBone, type Side } from '../vehicle/limbs.js';
import type { Expression } from './expression.js';

/** Metres from the middle of the head: to the left, up and ahead. */
type Spot = readonly [left: number, up: number, ahead: number];

interface Pose {
  readonly name: string;
  readonly face: Expression;
  /** The free hand, and which way its elbow points. */
  readonly hand: Spot;
  readonly elbow: Spot;
  /** The head, tipped to the left. */
  readonly leanRad: number;
}

const POSES: readonly Pose[] = Object.freeze([
  {
    name: 'Wave',
    face: 'happy',
    hand: [0.36, 0.06, 0.2],
    elbow: [0.6, -1, -0.1],
    leanRad: 0.14,
  },
  {
    name: 'Tough',
    face: 'angry',
    hand: [0.34, 0.1, 0.02],
    elbow: [1, -0.15, 0],
    leanRad: -0.1,
  },
  {
    name: 'No way',
    face: 'talking',
    hand: [0.15, -0.1, 0.16],
    elbow: [0.5, -1, 0.2],
    leanRad: 0.2,
  },
  {
    name: 'Silly',
    face: 'drunk',
    hand: [0.06, 0.26, 0.03],
    elbow: [1, 0.25, 0.1],
    leanRad: -0.3,
  },
]);

export const SELFIE_POSES: readonly string[] = Object.freeze(POSES.map(({ name }) => name));

/** The arm with the phone, just out of the bottom corner of its own picture. */
const HOLDS: Spot = [-0.24, -0.06, 0.62];
const HOLDS_ELBOW: Spot = [-0.7, -1, 0];

const poseAt = (index: number): Pose | undefined =>
  POSES[((index % POSES.length) + POSES.length) % POSES.length];

export function selfieFace(index: number): Expression {
  return poseAt(index)?.face ?? 'happy';
}

export interface SelfiePose {
  /** After everything else has posed the body for this frame. */
  hold(rider: Object3D, index: number): void;
  /**
   * Before anything else poses it for the next. Whatever sits them in a car has to find the arms
   * as it left them, or it would take this for the clip.
   */
  release(): void;
}

export function createSelfiePose(): SelfiePose {
  const held: { readonly bone: Object3D; readonly was: Quaternion }[] = [];
  let body: {
    readonly rider: Object3D;
    readonly head: Object3D;
    readonly sides: readonly Side[];
  } | null = null;
  const from = new Vector3();
  const goal = new Vector3();
  const pole = new Vector3();
  const ahead = new Vector3();
  const facing = new Quaternion();
  const tip = new Quaternion();

  function put(arm: Side['arm'], to: Spot, elbow: Spot): void {
    goal.set(...to).applyQuaternion(facing);
    pole.set(...elbow).applyQuaternion(facing);
    fold(arm, goal.add(from), pole);
  }

  return {
    hold(rider, index): void {
      if (body?.rider !== rider || rider.getObjectByName(body.head.name) !== body.head) {
        const head = boneOf(rider, 'Head');
        const sides = sidesOf(rider);
        body = head === undefined || sides === null ? null : { rider, head, sides };
      }
      const pose = poseAt(index);
      if (body === null || pose === undefined) return;
      const { head, sides } = body;
      held.length = 0;
      for (const bone of [head, ...sides.flatMap(({ arm }) => [arm.upper, arm.lower])]) {
        held.push({ bone, was: bone.quaternion.clone() });
      }
      rider.updateWorldMatrix(true, true);
      rider.getWorldQuaternion(facing);
      head.getWorldPosition(from);
      ahead.set(0, 0, 1).applyQuaternion(facing);
      turnBone(head, tip.setFromAxisAngle(ahead, -pose.leanRad));
      for (const { way, arm } of sides) {
        if (way === 1) put(arm, pose.hand, pose.elbow);
        else put(arm, HOLDS, HOLDS_ELBOW);
      }
    },

    release(): void {
      for (const { bone, was } of held) bone.quaternion.copy(was);
      held.length = 0;
    },
  };
}

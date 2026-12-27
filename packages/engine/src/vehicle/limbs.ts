/** Turning bones by the world they are in, for hands and feet that have to be somewhere. */

import { Quaternion, Vector3, type Object3D } from 'three';

import { LOADED_BONE_PREFIX } from '../character/rig.js';
import { clamp } from '../core/math.js';

export interface Limb {
  readonly upper: Object3D;
  readonly lower: Object3D;
  readonly end: Object3D;
}

/** An arm and a leg on one side. */
export interface Side {
  /** 1 on the left, which is +x. */
  readonly way: 1 | -1;
  readonly arm: Limb;
  readonly leg: Limb;
  readonly toes: Object3D;
}

/** A bone that gets turned after the clip has had it, and how the clip left it. */
export interface Touched {
  readonly bone: Object3D;
  readonly clip: Quaternion;
  readonly posed: Quaternion;
}

export function boneOf(rider: Object3D, name: string): Object3D | undefined {
  return rider.getObjectByName(`${LOADED_BONE_PREFIX}${name}`);
}

export function sidesOf(rider: Object3D): readonly Side[] | null {
  const limb = (...names: readonly [string, string, string]): Limb | null => {
    const [upper, lower, end] = names.map((name) => boneOf(rider, name));
    return upper === undefined || lower === undefined || end === undefined
      ? null
      : { upper, lower, end };
  };
  const sides: Side[] = [];
  for (const [name, way] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    const arm = limb(`${name}Arm`, `${name}ForeArm`, `${name}Hand`);
    const leg = limb(`${name}UpLeg`, `${name}Leg`, `${name}Foot`);
    const toes = boneOf(rider, `${name}ToeBase`);
    if (arm === null || leg === null || toes === undefined) return null;
    sides.push({ way, arm, leg, toes });
  }
  return sides;
}

export function touch(bone: Object3D): Touched {
  return { bone, clip: bone.quaternion.clone(), posed: new Quaternion(NaN, 0, 0, 1) };
}

/**
 * The mixer writes a bone only when the clip has moved it, so one that is still as it was left
 * here has to be put back, or the back would bend further every frame.
 */
export function rewind(touched: readonly Touched[]): void {
  for (const { bone, clip, posed } of touched) {
    if (bone.quaternion.equals(posed)) bone.quaternion.copy(clip);
    else clip.copy(bone.quaternion);
  }
}

export function giveBack(touched: readonly Touched[]): void {
  for (const { bone, clip, posed } of touched) {
    if (bone.quaternion.equals(posed)) bone.quaternion.copy(clip);
  }
}

export function keep(touched: readonly Touched[]): void {
  for (const { bone, posed } of touched) posed.copy(bone.quaternion);
}

const from = new Vector3();
const middle = new Vector3();
const end = new Vector3();
const reach = new Vector3();
const bend = new Vector3();
const parent = new Quaternion();
const turn = new Quaternion();

/** Turns a bone by a rotation given in the world. */
export function turnBone(bone: Object3D, by: Quaternion): void {
  if (bone.parent === null) return;
  bone.parent.getWorldQuaternion(parent);
  bone.quaternion.premultiply(parent).premultiply(by).premultiply(parent.invert());
  bone.updateMatrixWorld(true);
}

/** Turns `bone` until `tip`, somewhere further down it, lies the way of `wanted`. */
export function aim(bone: Object3D, tip: Object3D, wanted: Vector3): void {
  bone.getWorldPosition(from);
  tip.getWorldPosition(end).sub(from).normalize();
  turnBone(bone, turn.setFromUnitVectors(end, reach.copy(wanted).normalize()));
}

/** Folds a limb so that its end is at `goal`, with the joint on the side of `pole`. */
export function fold({ upper, lower, end: tip }: Limb, goal: Vector3, pole: Vector3): void {
  upper.getWorldPosition(from);
  lower.getWorldPosition(middle);
  tip.getWorldPosition(end);
  const above = from.distanceTo(middle);
  const below = middle.distanceTo(end);
  reach.copy(goal).sub(from);
  const farM = clamp(reach.length(), Math.abs(above - below) + 1e-3, above + below - 1e-3);
  reach.normalize();
  bend.copy(pole).addScaledVector(reach, -pole.dot(reach)).normalize();
  const along = (above * above + farM * farM - below * below) / (2 * farM);
  const aside = Math.sqrt(Math.max(0, above * above - along * along));
  middle.copy(reach).multiplyScalar(along).addScaledVector(bend, aside);
  aim(upper, lower, middle);
  lower.getWorldPosition(from);
  aim(lower, tip, middle.copy(goal).sub(from));
}

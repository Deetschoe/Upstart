/**
 * What somebody does with their arms on top of a clip that knows nothing about it.
 *
 * The pack has an idle, a walk and a seat, and no phone, no folded arms, no wave. Arms are aimed
 * instead: a direction for each upper arm and forearm in the person's own frame, blended with
 * wherever the clip has them. The same trick as `world/party-dance.ts`, with a weight.
 */

import { Quaternion, Vector3, type Object3D } from 'three';

import { BONE_PREFIX, LOADED_BONE_PREFIX } from '../character/rig.js';
import type { Limbs } from './extra-pose.js';

export type Gesture =
  | 'none'
  | 'phone'
  | 'arms-crossed'
  | 'hands-on-hips'
  | 'look-up'
  | 'paint'
  | 'lap'
  | 'carry'
  | 'photograph'
  | 'lead'
  | 'tow'
  | 'explain'
  | 'shrug'
  | 'wave'
  | 'furious'
  | 'shield'
  | 'cut';

/** Both arms, as directions: x to their left, y up, z ahead. A zero weight leaves the clip be. */
interface Arms {
  readonly left: number;
  readonly right: number;
  readonly leftUpper: Vector3;
  readonly leftFore: Vector3;
  readonly rightUpper: Vector3;
  readonly rightFore: Vector3;
}

type Triple = readonly [number, number, number];

const DOWN: Triple = [0, -1, 0];

/** One arm written down, the other mirrored from it unless it is given. */
function arms(
  rightUpper: Triple,
  rightFore: Triple,
  leftUpper: Triple | null = [-rightUpper[0], rightUpper[1], rightUpper[2]],
  leftFore: Triple | null = [-rightFore[0], rightFore[1], rightFore[2]],
): Arms {
  return {
    left: leftUpper === null ? 0 : 1,
    right: 1,
    rightUpper: new Vector3(...rightUpper).normalize(),
    rightFore: new Vector3(...rightFore).normalize(),
    leftUpper: new Vector3(...(leftUpper ?? DOWN)).normalize(),
    leftFore: new Vector3(...(leftFore ?? DOWN)).normalize(),
  };
}

const GESTURES: Readonly<Record<Exclude<Gesture, 'none'>, Arms>> = Object.freeze({
  phone: arms([-0.18, -0.92, 0.3], [0.3, 0.42, 0.86], null, null),
  'arms-crossed': arms(
    [-0.2, -0.88, 0.36],
    [0.86, 0.12, 0.42],
    [0.2, -0.9, 0.3],
    [-0.86, 0.02, 0.5],
  ),
  'hands-on-hips': arms([-0.66, -0.72, -0.2], [0.62, -0.62, 0.3]),
  'look-up': arms([-0.5, 0.15, 0.6], [0.62, 0.72, 0.1], null, null),
  paint: arms([-0.25, -0.05, 0.95], [0.1, 0.5, 0.86], null, null),
  lap: arms([-0.1, -0.86, 0.45], [0.22, -0.25, 0.94]),
  carry: arms([0.02, -0.95, 0.2], [0.62, 0.18, 0.72], [0.1, -0.95, 0.2], [-0.35, 0.22, 0.86]),
  photograph: arms([-0.32, -0.5, 0.8], [0.5, 0.82, 0.3]),
  lead: arms([-0.22, -0.95, 0.2], [-0.1, -0.5, 0.86], null, null),
  tow: arms([-0.2, -0.95, -0.14], [-0.08, -0.99, -0.05], null, null),
  explain: arms([-0.3, -0.9, 0.25], [-0.1, 0.32, 0.9]),
  shrug: arms([-0.5, -0.82, 0.2], [-0.72, 0.42, 0.52]),
  wave: arms([-0.72, 0.42, 0.2], [-0.12, 1, 0.12], null, null),
  furious: arms([-0.55, -0.2, 0.72], [-0.05, 0.95, 0.3]),
  shield: arms([-0.3, 0.25, 0.85], [0.35, 0.75, 0.5]),
  // One hand has the knife, the other what it is about to go through.
  cut: arms([-0.12, -0.9, 0.34], [0.2, -0.22, 0.95], [0.12, -0.9, 0.38], [-0.42, -0.34, 0.85]),
});

/** Sitting: thighs out in front and a little apart, shins straight down. */
const THIGH = Object.freeze(new Vector3(0.12, -0.1, 0.98));
const SHIN = Object.freeze(new Vector3(0, -1, 0.06));

/** Mixamo's arm and leg bones all lie along their own +y. */
const ALONG = Object.freeze(new Vector3(0, 1, 0));
const EASE = 9;

interface Limb {
  readonly bone: Object3D;
  /** What the clip had it at, and what this left it at. See `party-dance.ts`. */
  readonly clip: Quaternion;
  readonly left: Quaternion;
  readonly aim: Vector3;
  weight: number;
}

export interface Poser {
  /** Somebody at something that no clip has: the angles of the figure they stand in for. */
  limbs: Limbs | null;
  /** Into it at once, for a body that was put there this moment. */
  isSudden: boolean;
  gesture: Gesture;
  seated: boolean;
  /** 0..1: how much they have to say. Moves the hands of `explain`. */
  energy: number;
  /** After the animator, with the root standing and facing as it will be drawn. */
  apply(deltaS: number): void;
}

export function createPoser(root: Object3D, phase: number): Poser {
  const limb = (name: string): Limb | null => {
    const bone =
      root.getObjectByName(LOADED_BONE_PREFIX + name) ?? root.getObjectByName(BONE_PREFIX + name);
    if (bone === undefined) return null;
    return {
      bone,
      clip: new Quaternion(),
      left: new Quaternion(NaN, 0, 0, 0),
      aim: new Vector3(0, -1, 0),
      weight: 0,
    };
  };
  const leftUpper = limb('LeftArm');
  const leftFore = limb('LeftForeArm');
  const rightUpper = limb('RightArm');
  const rightFore = limb('RightForeArm');
  const legs = [
    { thigh: limb('LeftUpLeg'), shin: limb('LeftLeg'), side: 0 },
    // The same thigh, turned out the other way.
    { thigh: limb('RightUpLeg'), shin: limb('RightLeg'), side: -2 * THIGH.x },
  ];

  const facing = new Quaternion();
  const parent = new Quaternion();
  const swing = new Quaternion();
  const wanted = new Vector3();
  const now = new Vector3();
  const moved = new Vector3();
  let clock = phase * 10;
  /** Legs that were lent a pose are eased out of it, and need no chair. */
  let wasLent = false;

  const point = (
    one: Limb | null,
    to: Vector3 | null,
    share: number,
    x: number,
    y: number,
  ): void => {
    if (one === null) return;
    const { bone } = one;
    if (bone.quaternion.equals(one.left)) bone.quaternion.copy(one.clip);
    else one.clip.copy(bone.quaternion);
    if (to !== null) {
      moved.copy(to);
      moved.x += x;
      moved.y += y;
      // From nothing there is no old direction worth easing from.
      if (one.weight < 0.02) one.aim.copy(moved);
      else one.aim.lerp(moved, share);
    }
    one.weight += ((to === null ? 0 : 1) - one.weight) * share;
    if (one.weight > 0.004) {
      bone.parent?.updateWorldMatrix(true, false);
      if (bone.parent === null) parent.identity();
      else bone.parent.getWorldQuaternion(parent).invert();
      wanted.copy(one.aim).normalize().applyQuaternion(facing).applyQuaternion(parent);
      now.copy(ALONG).applyQuaternion(bone.quaternion);
      swing.setFromUnitVectors(now, wanted);
      parent.identity().slerp(swing, one.weight);
      bone.quaternion.premultiply(parent);
    }
    one.left.copy(bone.quaternion);
  };

  const poser: Poser = {
    limbs: null,
    isSudden: true,
    gesture: 'none',
    seated: false,
    energy: 0,
    apply(deltaS) {
      clock += deltaS;
      const { gesture, energy, limbs, isSudden } = poser;
      const pose = gesture === 'none' ? null : GESTURES[gesture];
      const share = isSudden ? 1 : 1 - Math.exp(-EASE * deltaS);
      poser.isSudden = false;
      root.updateWorldMatrix(true, false);
      root.getWorldQuaternion(facing);
      // Quicker than a gesture: they are moving all the time, and must not trail behind.
      const quick = isSudden ? 1 : 1 - Math.exp(-EASE * 2 * deltaS);
      if (isSudden) wasLent = false;
      if (limbs?.hasLegs === true) wasLent = true;
      if (wasLent) {
        // Down on the grass again, or up from it, in plain sight of whoever kept them from it.
        const has = limbs?.hasLegs === true;
        const [left, right] = legs;
        point(left!.thigh, has ? limbs.leftThigh : null, quick, 0, 0);
        point(left!.shin, has ? limbs.leftShin : null, quick, 0, 0);
        point(right!.thigh, has ? limbs.rightThigh : null, quick, 0, 0);
        point(right!.shin, has ? limbs.rightShin : null, quick, 0, 0);
      } else {
        // At once: nobody else is ever watched sitting down.
        for (const { thigh, shin, side } of legs) {
          point(thigh, poser.seated ? THIGH : null, 1, side, 0);
          point(shin, poser.seated ? SHIN : null, 1, 0, 0);
        }
      }
      let rx = 0;
      let ry = 0;
      let lx = 0;
      let ly = 0;
      if (gesture === 'explain') {
        // Two hands at two speeds, so it is talking and not conducting.
        rx = Math.sin(clock * 3.1) * 0.34 * energy;
        ry = (Math.sin(clock * 5.3) * 0.38 - 0.5 * (1 - energy)) * 1;
        lx = Math.sin(clock * 2.3 + 1) * 0.3 * energy;
        ly = Math.sin(clock * 4.1 + 2) * 0.32 * energy - 0.55 * (1 - energy);
      } else if (gesture === 'wave') {
        rx = Math.sin(clock * 11) * 0.42;
      } else if (gesture === 'furious') {
        ry = Math.sin(clock * 17) * 0.3;
        ly = Math.sin(clock * 17 + 1.2) * 0.3;
      } else if (gesture === 'paint') {
        rx = Math.sin(clock * 1.7) * 0.34;
        ry = Math.sin(clock * 2.6) * 0.3;
      } else if (gesture === 'cut') {
        // A few strokes, then a look at what came of them.
        const at = clock % 3.4;
        ry = at < 2.3 ? Math.abs(Math.sin(at * 6.8)) * 0.42 - 0.12 : 0.1;
        rx = at < 2.3 ? -at * 0.05 : 0.1;
        lx = at < 2.3 ? at * 0.03 : 0;
      } else if (gesture === 'phone') {
        ry = Math.max(0, Math.sin(clock * 6.5)) * 0.03;
      }
      if (pose === null && limbs?.hasArms === true) {
        point(leftUpper, limbs.leftUpper, quick, 0, 0);
        point(rightUpper, limbs.rightUpper, quick, 0, 0);
        point(leftFore, limbs.leftFore, quick, 0, 0);
        point(rightFore, limbs.rightFore, quick, 0, 0);
        return;
      }
      const left = pose !== null && pose.left > 0;
      point(leftUpper, left ? pose.leftUpper : null, share, lx * 0.3, ly * 0.12);
      point(rightUpper, pose?.rightUpper ?? null, share, rx * 0.3, ry * 0.12);
      point(leftFore, left ? pose.leftFore : null, share, lx, ly);
      point(rightFore, pose?.rightFore ?? null, share, rx, ry);
    },
  };
  return poser;
}

/**
 * Dancing, for a character whose clips have none.
 *
 * The packs hold walks, punches and a drunk's stagger, and nothing anybody would do at a party. So
 * a guest stands in an ordinary clip, which keeps the breathing and the weight in the legs, and the
 * arms and spine are aimed over it here, to a beat. Aimed rather than keyed, because a direction
 * reads the same on any skeleton while a bone's own axes are whatever the exporter left.
 *
 * Runs after the mixer, and allocates nothing once built.
 */

import { Quaternion, Vector3, type Object3D } from 'three';

import type { DanceMove } from '../gameplay/story-party.js';
import { BONE_PREFIX, LOADED_BONE_PREFIX } from '../character/rig.js';

const BEATS_PER_S = 112 / 60;

/** One moment of a dance, in the dancer's own frame: +x is their left, +z is ahead. */
export interface DancePose {
  readonly leftUpper: Vector3;
  readonly leftFore: Vector3;
  readonly rightUpper: Vector3;
  readonly rightFore: Vector3;
  /** Off the ground, in metres. */
  hopM: number;
  /** Radians: the whole body turning, the chest leaning, and the shoulders seesawing. */
  twist: number;
  lean: number;
  shrug: number;
}

export function createDancePose(): DancePose {
  return {
    leftUpper: new Vector3(),
    leftFore: new Vector3(),
    rightUpper: new Vector3(),
    rightFore: new Vector3(),
    hopM: 0,
    twist: 0,
    lean: 0,
    shrug: 0,
  };
}

/** Writes the pose for a time in beats. `cheer`, 0 to 1, takes over from the move. */
export function dancePose(move: DanceMove, beats: number, cheer: number, out: DancePose): void {
  // Two beats to a sway: left on one, right on the next.
  const sway = Math.sin(beats * Math.PI);
  const beat = Math.abs(sway);
  const { leftUpper, leftFore, rightUpper, rightFore } = out;
  out.hopM = beat * 0.02;
  out.twist = sway * 0.14;
  out.lean = sway * 0.07;
  out.shrug = 0;
  switch (move) {
    case 'wave':
      leftUpper.set(0.6 + sway * 0.25, 0.75, 0.25);
      leftFore.set(0.05 + sway * 0.55, 1, 0.2);
      rightUpper.set(-0.6 + sway * 0.25, 0.75, 0.25);
      rightFore.set(-0.05 + sway * 0.55, 1, 0.2);
      out.lean = sway * 0.11;
      break;
    case 'pump':
      rightUpper.set(-0.6, 0.1 + beat * 0.6, 0.4);
      rightFore.set(0.05, 1, 0.25);
      leftUpper.set(0.5, -1, 0.05);
      leftFore.set(-0.15, -0.1 + beat * 0.3, 1);
      out.hopM = beat * 0.035;
      break;
    case 'groove':
      leftUpper.set(0.55, -1, 0.1 + sway * 0.45);
      leftFore.set(-0.35, 0.3 + sway * 0.5, 1);
      rightUpper.set(-0.55, -1, 0.1 - sway * 0.45);
      rightFore.set(0.35, 0.3 - sway * 0.5, 1);
      out.twist = sway * 0.26;
      break;
    case 'clap': {
      // Hands meet on the beat and part faster than they came together.
      const apart = beat ** 0.6;
      leftUpper.set(0.35 + apart * 0.2, -0.35, 0.8);
      leftFore.set(-0.75 + apart * 0.65, 0.75, 0.6);
      rightUpper.set(-0.35 - apart * 0.2, -0.35, 0.8);
      rightFore.set(0.75 - apart * 0.65, 0.75, 0.6);
      break;
    }
    case 'shoulders':
      // "It is mostly in the shoulders."
      leftUpper.set(0.4, -1, 0.1);
      leftFore.set(-0.25, 0.05 + sway * 0.12, 1);
      rightUpper.set(-0.4, -1, 0.1);
      rightFore.set(0.25, 0.05 - sway * 0.12, 1);
      out.shrug = sway * 0.32;
      out.twist = sway * 0.05;
      out.hopM = 0;
      break;
  }
  if (cheer > 0) {
    leftUpper.lerp(CHEER_LEFT_UPPER, cheer);
    leftFore.lerp(CHEER_LEFT_FORE, cheer);
    rightUpper.lerp(CHEER_RIGHT_UPPER, cheer);
    rightFore.lerp(CHEER_RIGHT_FORE, cheer);
    out.hopM += (Math.abs(Math.sin(beats * Math.PI)) * 0.24 - out.hopM) * cheer;
    out.shrug *= 1 - cheer;
  }
}

const CHEER_LEFT_UPPER = new Vector3(0.5, 1, 0.1);
const CHEER_LEFT_FORE = new Vector3(0.3, 1, 0.1);
const CHEER_RIGHT_UPPER = new Vector3(-0.5, 1, 0.1);
const CHEER_RIGHT_FORE = new Vector3(-0.3, 1, 0.1);

/** Mixamo's arm bones all lie along their own +y. */
const ALONG = Object.freeze(new Vector3(0, 1, 0));
const AHEAD = Object.freeze(new Vector3(0, 0, 1));

export interface Dancer {
  /** Moves the song on and works out {@link pose}, which the root's own hop and twist come from. */
  advance(deltaS: number, cheer: number): void;
  /** Poses the bones. After the animator, with the root standing and facing as it will be drawn. */
  apply(): void;
  readonly pose: DancePose;
}

/**
 * A bone that is changed on top of its clip. The mixer only writes a bone when the clip's own value
 * moves, so whatever was added last frame has to be taken off again before adding this one's.
 */
interface Posed {
  readonly bone: Object3D;
  readonly clip: Quaternion;
  readonly left: Quaternion;
}

export function createDancer(root: Object3D, move: DanceMove, offBeat: number): Dancer {
  const find = (name: string): Posed | null => {
    const bone =
      root.getObjectByName(LOADED_BONE_PREFIX + name) ?? root.getObjectByName(BONE_PREFIX + name);
    return bone === undefined
      ? null
      : { bone, clip: new Quaternion(), left: new Quaternion(0, 0, 0, 0) };
  };
  const spine = find('Spine1');
  const shoulders = [find('LeftShoulder'), find('RightShoulder')] as const;
  const upper = [find('LeftArm'), find('RightArm')] as const;
  const fore = [find('LeftForeArm'), find('RightForeArm')] as const;

  const pose = createDancePose();
  let beats = offBeat;

  const facing = new Quaternion();
  const parent = new Quaternion();
  const swing = new Quaternion();
  const wanted = new Vector3();
  const now = new Vector3();

  /** Undoes last frame, and leaves `parent` as the way from the world into the bone's own frame. */
  const begin = (posed: Posed): void => {
    const { bone } = posed;
    if (bone.quaternion.equals(posed.left)) bone.quaternion.copy(posed.clip);
    else posed.clip.copy(bone.quaternion);
    bone.parent?.updateWorldMatrix(true, false);
    if (bone.parent === null) parent.identity();
    else bone.parent.getWorldQuaternion(parent).invert();
  };

  const aim = (posed: Posed | null, direction: Vector3): void => {
    if (posed === null) return;
    begin(posed);
    wanted.copy(direction).normalize().applyQuaternion(facing).applyQuaternion(parent);
    now.copy(ALONG).applyQuaternion(posed.bone.quaternion);
    // The shortest swing from the clip's own pose, so the sleeve is not wrung on the way.
    posed.bone.quaternion.premultiply(swing.setFromUnitVectors(now, wanted));
    posed.left.copy(posed.bone.quaternion);
  };

  const roll = (posed: Posed | null, angle: number): void => {
    if (posed === null) return;
    begin(posed);
    wanted.copy(AHEAD).applyQuaternion(facing).applyQuaternion(parent);
    posed.bone.quaternion.premultiply(swing.setFromAxisAngle(wanted, angle));
    posed.left.copy(posed.bone.quaternion);
  };

  return {
    pose,
    advance(deltaS, cheer) {
      beats += deltaS * BEATS_PER_S;
      dancePose(move, beats, cheer, pose);
    },
    apply() {
      root.updateWorldMatrix(true, false);
      root.getWorldQuaternion(facing);
      roll(spine, pose.lean);
      roll(shoulders[0], pose.shrug);
      roll(shoulders[1], pose.shrug);
      aim(upper[0], pose.leftUpper);
      aim(upper[1], pose.rightUpper);
      aim(fore[0], pose.leftFore);
      aim(fore[1], pose.rightFore);
    },
  };
}

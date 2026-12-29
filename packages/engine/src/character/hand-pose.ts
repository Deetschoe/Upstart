/**
 * Hands put where something is: on a pair of chopsticks and under the board they pick from. The
 * clips know nothing of either, so the arms are folded to them after everything else has posed.
 */

import { Quaternion, Vector3, type Object3D } from 'three';

import { fold, sidesOf, type Side } from '../vehicle/limbs.js';

export type HandSpot = readonly [x: number, y: number, z: number];

/** In world metres. A hand that is `null` stays where the clip has it. */
export interface HandsAt {
  readonly left: HandSpot | null;
  readonly right: HandSpot | null;
}

export interface HandPose {
  /** After everything else has posed the body for this frame. */
  hold(rider: Object3D, hands: HandsAt): void;
  /** Before anything else poses it for the next, which has to find the arms as it left them. */
  release(): void;
}

export function createHandPose(): HandPose {
  const held: { readonly bone: Object3D; readonly was: Quaternion }[] = [];
  let body: { readonly rider: Object3D; readonly sides: readonly Side[] } | null = null;
  const goal = new Vector3();
  const pole = new Vector3();
  const facing = new Quaternion();

  return {
    hold(rider, hands): void {
      // A change of clothes brings new bones under the same body.
      const upper = body?.sides[0]?.arm.upper;
      if (body?.rider !== rider || rider.getObjectByName(upper?.name ?? '') !== upper) {
        const sides = sidesOf(rider);
        body = sides === null ? null : { rider, sides };
      }
      if (body === null) return;
      rider.updateWorldMatrix(true, true);
      rider.getWorldQuaternion(facing);
      for (const { way, arm } of body.sides) {
        const at = way === 1 ? hands.left : hands.right;
        if (at === null) continue;
        for (const bone of [arm.upper, arm.lower]) {
          held.push({ bone, was: bone.quaternion.clone() });
        }
        // Elbows down and a little out, as at any table.
        fold(arm, goal.set(...at), pole.set(way * 0.55, -1, -0.2).applyQuaternion(facing));
      }
    },

    release(): void {
      for (const { bone, was } of held) bone.quaternion.copy(was);
      held.length = 0;
    },
  };
}

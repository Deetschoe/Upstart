/**
 * Hands on the bars and feet on the pedals.
 *
 * The rider wears the `driving` clip, which was made for a car: hands on a wheel in front of the
 * chest and feet stretched out to the floor. On a bike both end up in the air. So once the clip
 * has had its turn the back is bent forward, and each arm and leg is folded to reach the bike.
 */

import { Quaternion, Vector3, type Object3D } from 'three';

import {
  aim,
  boneOf,
  fold,
  giveBack,
  keep,
  rewind,
  sidesOf,
  touch,
  turnBone,
  type Side,
  type Touched,
} from './limbs.js';

/** What a rider holds on to, for the left. The right is the same mirrored. */
export interface BikeFit {
  readonly wrist: { readonly x: number; readonly y: number; readonly z: number };
  /** The middle of the cranks, how long one is, and how far out its pedal. */
  readonly crank: { readonly y: number; readonly z: number; readonly longM: number };
  readonly pedalX: number;
}

/** The city bike of `stream/block-props.ts`. */
export const CITY_BIKE_FIT: BikeFit = Object.freeze({
  wrist: Object.freeze({ x: 0.23, y: 1.07, z: 0.09 }),
  crank: Object.freeze({ y: 0.32, z: -0.02, longM: 0.15 }),
  pedalX: 0.12,
});

/** The ankle from the pedal: above it, and behind, since the ball of the foot does the pushing. */
const ANKLE_UP_M = 0.11;
const ANKLE_BACK_M = 0.1;
const BEND_RAD = 0.36;
/** Toes a little down. */
const TOES = Object.freeze(new Vector3(0, -0.25, 1));
const KNEES = Object.freeze(new Vector3(0.12, 0.6, 1));
const ELBOWS = Object.freeze(new Vector3(0.7, -0.6, -0.5));

interface Body {
  readonly hips: Object3D;
  readonly spine: Object3D;
  readonly sides: readonly Side[];
  /** Everything that gets turned. */
  readonly touched: readonly Touched[];
}

export interface RiderPose {
  /**
   * Call after the clip has been applied, with the body already in the saddle. At 0 the cranks
   * stand level with the left one in front, and forwards it goes down from there.
   */
  hold(rider: Object3D, bike: Object3D, crankRad?: number, fit?: BikeFit): void;
  /** Off the bike. Gives the bones back the way the clip had them. */
  release(): void;
}

function findBody(rider: Object3D): Body | null {
  const hips = boneOf(rider, 'Hips');
  const spine = boneOf(rider, 'Spine');
  const sides = sidesOf(rider);
  if (hips === undefined || spine === undefined || sides === null) return null;
  const turned = [
    spine,
    ...sides.flatMap(({ arm, leg }) => [arm.upper, arm.lower, leg.upper, leg.lower, leg.end]),
  ];
  return { hips, spine, sides, touched: turned.map(touch) };
}

export function createRiderPose(): RiderPose {
  let body: Body | null = null;
  const goal = new Vector3();
  const pole = new Vector3();
  const facing = new Quaternion();
  const turn = new Quaternion();

  function release(): void {
    if (body !== null) giveBack(body.touched);
    body = null;
  }

  return {
    hold(rider, bike, crankRad = 0, fit = CITY_BIKE_FIT): void {
      if (body === null || rider.getObjectByName(body.hips.name) !== body.hips) {
        release();
        body = findBody(rider);
        if (body === null) return;
      }
      rewind(body.touched);
      bike.updateWorldMatrix(true, false);
      rider.updateWorldMatrix(true, true);
      bike.getWorldQuaternion(facing);

      turnBone(
        body.spine,
        turn.setFromAxisAngle(pole.set(1, 0, 0).applyQuaternion(facing), BEND_RAD),
      );
      const { wrist, crank, pedalX } = fit;
      const downM = Math.sin(crankRad) * crank.longM;
      const aheadM = Math.cos(crankRad) * crank.longM;
      for (const { way, arm, leg, toes } of body.sides) {
        goal.set(wrist.x * way, wrist.y, wrist.z);
        bike.localToWorld(goal);
        pole
          .copy(ELBOWS)
          .setX(ELBOWS.x * way)
          .applyQuaternion(facing);
        fold(arm, goal, pole);
        goal.set(
          pedalX * way,
          crank.y - downM * way + ANKLE_UP_M,
          crank.z + aheadM * way - ANKLE_BACK_M,
        );
        bike.localToWorld(goal);
        pole
          .copy(KNEES)
          .setX(KNEES.x * way)
          .applyQuaternion(facing);
        fold(leg, goal, pole);
        aim(leg.end, toes, pole.copy(TOES).applyQuaternion(facing));
      }
      keep(body.touched);
    },
    release,
  };
}

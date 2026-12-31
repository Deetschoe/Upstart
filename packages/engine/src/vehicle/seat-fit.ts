/**
 * Getting anybody into any car.
 *
 * The `driving` clip was made for one body, and the car was built round it. The character
 * creator makes them a tenth taller, gives them a head half as big again and puts a cowboy hat on
 * top, and then the hat drives along above the roof. So the clip is only where this starts from:
 * the hips go on the seat, the feet to the pedals and the hands to the wheel, and whoever is still
 * too tall slides down and leans back until they fit, which is what tall people do.
 *
 * How far is worked out once for each body in each car, by trying. After that it is a few turned
 * bones a frame.
 */

import { Matrix4, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';

import { clamp, lerp } from '../core/math.js';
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

/** The room there is round one seat. On the road, from the middle of the car; +x is its left. */
export interface Cabin {
  /** Middle of the seat, and where the hips of somebody who fits are. */
  readonly seatX: number;
  readonly hipY: number;
  readonly hipZ: number;
  /** The underside of the roof. */
  readonly roofY: number;
  /** Where the ball of a foot rests, and how far forward it may. */
  readonly floorY: number;
  readonly pedalsZ: number;
  /** The steering wheel. `null` for somebody who is only along for the ride. */
  readonly wheel: { readonly y: number; readonly z: number; readonly radiusM: number } | null;
  /** Nothing can be seen through its windows, so nobody has to be drawn behind them. */
  readonly isOpaque?: boolean;
}

/** How high the clip holds the hips over the feet of the body it is played on. */
export const SEAT_HIP_Y_M = 0.62;

/** The player's own car. The one in the garage, so to speak: see `car-mesh.ts`. */
export const OWN_CABIN: Cabin = Object.freeze({
  seatX: 0.35,
  hipY: 0.5,
  hipZ: -0.32,
  roofY: 1.35,
  floorY: 0.24,
  pedalsZ: 0.62,
  wheel: Object.freeze({ y: 0.78, z: 0.21, radiusM: 0.2 }),
});

/** Air over the hat. */
const CLEAR_M = 0.03;
/** Somebody small sits up, so that they can see over the wheel. */
const LOW_M = 0.2;
const PERCH_M = 0.07;
/** As far as anybody slides down in a seat, and as far as they lean back in it. */
const SLUMP_M = 0.09;
const SLIDE_M = 0.14;
const RECLINE_RAD = 0.8;
/** The head stays upright, or they would be driving by the sky. */
const NOD = 0.86;
/** Hips no lower than this over the floor, whoever they are. */
const LOWEST_M = 0.1;
const TRIES = 9;
/** Of a leg, stretched. */
const LEG_REACH = 0.93;
const FEET_APART_M = 0.11;
/** From the middle of the hand to the wrist, on the near side of the rim. */
const GRIP_BACK_M = 0.085;
const GRIP_DOWN_M = 0.03;
/** How far down a thigh a hand lies, and the wrist over the bone in it. */
const ON_THIGH = 0.72;
const PALM_M = 0.11;
const HEAD_WEIGHT = 0.4;

interface Body {
  readonly hips: Object3D;
  readonly spine: Object3D;
  readonly neck: Object3D;
  readonly head: Object3D;
  readonly meshes: readonly SkinnedMesh[];
  readonly sides: readonly Side[];
  readonly touched: readonly Touched[];
  readonly hipsClip: Vector3;
  readonly hipsPosed: Vector3;
}

export interface SeatPose {
  /** Call after the clip has been applied, with the body's root at the seat. */
  hold(rider: Object3D, car: Object3D, cabin: Cabin): void;
  /** Out of the car. Gives the bones back the way the clip had them. */
  release(): void;
}

/**
 * The outermost points of a head, with its hair and its hat, in the space of the head bone. A
 * few dozen of them are enough to know how high it is whichever way it is tipped.
 */
export function headPoints(meshes: readonly SkinnedMesh[], head: Object3D): Vector3[] {
  const points: Vector3[] = [];
  const at = new Vector3();
  const toHead = new Matrix4();
  for (const part of meshes) {
    const bone = part.skeleton.bones.findIndex((one) => one === head);
    const inverse = part.skeleton.boneInverses[bone];
    const { position, skinIndex, skinWeight } = part.geometry.attributes;
    if (inverse === undefined || !position || !skinIndex || !skinWeight) continue;
    toHead.multiplyMatrices(inverse, part.bindMatrix);
    const count = Math.min(position.count, part.geometry.drawRange.count);
    const best = REACHES.map(() => ({ far: -Infinity, at: new Vector3() }));
    for (let i = 0; i < count; i += 1) {
      let weight = 0;
      for (let k = 0; k < 4; k += 1) {
        if (skinIndex.getComponent(i, k) === bone) weight += skinWeight.getComponent(i, k);
      }
      if (weight < HEAD_WEIGHT) continue;
      at.fromBufferAttribute(position, i).applyMatrix4(toHead);
      REACHES.forEach((way, k) => {
        const one = best[k];
        const far = way.dot(at);
        if (one === undefined || far <= one.far) return;
        one.far = far;
        one.at.copy(at);
      });
    }
    for (const one of best) if (one.far > -Infinity) points.push(one.at);
  }
  return points;
}

/** Up, and leaning off it every way. */
const REACHES: readonly Vector3[] = [0, 0.25, 0.5, 0.8].flatMap((lean) =>
  (lean === 0 ? [0] : [0, 1, 2, 3, 4, 5, 6, 7]).map((i) =>
    new Vector3(
      Math.sin(lean) * Math.cos((i * Math.PI) / 4),
      Math.cos(lean),
      Math.sin(lean) * Math.sin((i * Math.PI) / 4),
    ).normalize(),
  ),
);

export function createSeatPose(): SeatPose {
  let body: Body | null = null;
  let points: Vector3[] = [];
  /** What the fit was worked out for: this shape of person, this tall, in this car. */
  let fitted: { cabin: Cabin; shape: string; slack: number; dropM: number } | null = null;

  const facing = new Quaternion();
  const turn = new Quaternion();
  const across = new Vector3();
  const goal = new Vector3();
  const pole = new Vector3();
  const at = new Vector3();
  const from = new Vector3();
  const toCar = new Matrix4();

  function findBody(rider: Object3D): Body | null {
    const hips = boneOf(rider, 'Hips');
    const spine = boneOf(rider, 'Spine');
    const neck = boneOf(rider, 'Neck');
    const head = boneOf(rider, 'Head');
    const sides = sidesOf(rider);
    if (!hips || !spine || !neck || !head || sides === null) return null;
    const meshes: SkinnedMesh[] = [];
    rider.traverse((part) => {
      if (part instanceof SkinnedMesh) meshes.push(part);
    });
    const turned = [
      spine,
      neck,
      ...sides.flatMap(({ arm, leg }) => [arm.upper, arm.lower, leg.upper, leg.lower, leg.end]),
    ];
    return {
      hips,
      spine,
      neck,
      head,
      meshes,
      sides,
      touched: turned.map(touch),
      hipsClip: hips.position.clone(),
      hipsPosed: new Vector3(NaN, 0, 0),
    };
  }

  function release(): void {
    if (body === null) return;
    giveBack(body.touched);
    if (body.hips.position.equals(body.hipsPosed)) body.hips.position.copy(body.hipsClip);
    body = null;
  }

  function putHips(one: Body, car: Object3D, x: number, y: number, z: number): void {
    const { hips } = one;
    if (hips.parent === null) return;
    goal.set(x, y, z);
    hips.parent.worldToLocal(car.localToWorld(goal));
    hips.position.copy(goal);
    hips.updateWorldMatrix(false, true);
  }

  /** Head and body only. `slack` is 0 for sitting up and 1 for lying back as far as one goes. */
  function lean(one: Body, car: Object3D, cabin: Cabin, slack: number, dropM: number): void {
    const lowest = cabin.floorY + LOWEST_M;
    putHips(
      one,
      car,
      cabin.seatX,
      Math.max(lowest, cabin.hipY - SLUMP_M * slack - dropM),
      cabin.hipZ + SLIDE_M * slack,
    );
    if (slack <= 0) return;
    across.set(1, 0, 0).applyQuaternion(facing);
    turnBone(one.spine, turn.setFromAxisAngle(across, -RECLINE_RAD * slack));
    turnBone(one.neck, turn.setFromAxisAngle(across, RECLINE_RAD * NOD * slack));
  }

  function crownY(one: Body): number {
    let top = -Infinity;
    for (const point of points) {
      at.copy(point).applyMatrix4(one.head.matrixWorld).applyMatrix4(toCar);
      top = Math.max(top, at.y);
    }
    return top;
  }

  function fit(one: Body, car: Object3D, cabin: Cabin): { slack: number; dropM: number } {
    const most = cabin.roofY - CLEAR_M;
    const crownAt = (slack: number, dropM: number): number => {
      rewindForTry(one);
      lean(one, car, cabin, slack, dropM);
      return crownY(one);
    };
    const upright = crownAt(0, 0);
    if (upright <= most) {
      return { slack: 0, dropM: -clamp(cabin.roofY - LOW_M - upright, 0, PERCH_M) };
    }
    if (crownAt(1, 0) > most) return { slack: 1, dropM: crownAt(1, 0) - most };
    let low = 0;
    let high = 1;
    for (let i = 0; i < TRIES; i += 1) {
      const middle = (low + high) / 2;
      if (crownAt(middle, 0) > most) low = middle;
      else high = middle;
    }
    return { slack: high, dropM: 0 };
  }

  /** Between two tries the pose is one of ours, so it goes back without being compared. */
  function rewindForTry(one: Body): void {
    for (const { bone, clip } of one.touched) bone.quaternion.copy(clip);
    one.hips.position.copy(one.hipsClip);
    one.hips.updateWorldMatrix(false, true);
  }

  return {
    hold(rider, car, cabin): void {
      if (body === null || rider.getObjectByName(body.hips.name) !== body.hips) {
        release();
        body = findBody(rider);
        fitted = null;
        if (body === null) return;
      }
      const one = body;
      rewind(one.touched);
      if (one.hips.position.equals(one.hipsPosed)) one.hips.position.copy(one.hipsClip);
      else one.hipsClip.copy(one.hips.position);
      car.updateWorldMatrix(true, false);
      rider.updateWorldMatrix(true, true);
      car.getWorldQuaternion(facing);
      toCar.copy(car.matrixWorld).invert();

      const shape = shapeOf(rider, one.meshes);
      if (fitted?.cabin !== cabin || fitted.shape !== shape) {
        if (fitted?.shape !== shape) points = headPoints(one.meshes, one.head);
        fitted = { cabin, shape, ...fit(one, car, cabin) };
        rewindForTry(one);
      }
      const { slack, dropM } = fitted;
      lean(one, car, cabin, slack, dropM);

      for (const { way, arm, leg, toes } of one.sides) {
        leg.upper.getWorldPosition(from);
        leg.lower.getWorldPosition(at);
        leg.end.getWorldPosition(goal);
        const longM = from.distanceTo(at) + at.distanceTo(goal);
        from.applyMatrix4(toCar);
        const ankleY = cabin.floorY + 0.1;
        const fallM = from.y - ankleY;
        const reachM = Math.sqrt(Math.max(0.04, (longM * LEG_REACH) ** 2 - fallM * fallM));
        goal.set(
          cabin.seatX + FEET_APART_M * way,
          ankleY,
          Math.min(cabin.pedalsZ, from.z + reachM),
        );
        car.localToWorld(goal);
        // Knees up, and a little apart to clear the wheel.
        pole.set(0.25 * way, 1, 0.2).applyQuaternion(facing);
        fold(leg, goal, pole);
        aim(leg.end, toes, at.set(0, -0.12, 1).applyQuaternion(facing));

        if (cabin.wheel === null) {
          // Nothing to hold on to, so the hands lie on the knees.
          leg.upper.getWorldPosition(from);
          leg.lower.getWorldPosition(goal);
          goal.lerpVectors(from, goal, ON_THIGH);
          goal.y += PALM_M;
          pole.set(0.5 * way, -1, -0.6).applyQuaternion(facing);
          fold(arm, goal, pole);
          continue;
        }
        const { y, z, radiusM } = cabin.wheel;
        goal.set(cabin.seatX + radiusM * way, y - GRIP_DOWN_M, z - GRIP_BACK_M);
        car.localToWorld(goal);
        // Elbows down rather than out: the door is next to one and somebody else to the other.
        pole.set(lerp(0.22, 0.12, slack) * way, -1, -0.25).applyQuaternion(facing);
        fold(arm, goal, pole);
      }
      keep(one.touched);
      one.hipsPosed.copy(one.hips.position);
    },
    release,
  };
}

/** Changes whenever the character creator has built the body again. */
function shapeOf(rider: Object3D, meshes: readonly SkinnedMesh[]): string {
  let shape = rider.scale.y.toFixed(4);
  for (const { geometry } of meshes) {
    const { position } = geometry.attributes;
    const version = position !== undefined && 'version' in position ? position.version : 0;
    shape += `,${String(geometry.id)}:${String(position?.count ?? 0)}:${String(version)}`;
  }
  return shape;
}

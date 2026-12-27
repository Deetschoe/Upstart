import { Group, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { LOADED_BONE_PREFIX } from '../character/rig.js';
import { createRiderPose } from './rider-pose.js';

/** The bones that matter, sitting upright with the legs and arms straight out in front. */
function sitter(): { rider: Group; at: (name: string) => Vector3; bone: (n: string) => Object3D } {
  const rider = new Group();
  const bones = new Map<string, Object3D>();
  const add = (name: string, parent: Object3D, x: number, y: number, z: number): Object3D => {
    const bone = new Object3D();
    bone.name = `${LOADED_BONE_PREFIX}${name}`;
    bone.position.set(x, y, z);
    parent.add(bone);
    bones.set(name, bone);
    return bone;
  };
  const hips = add('Hips', rider, 0, 0.5, 0.08);
  const spine = add('Spine', hips, 0, 0.1, 0);
  for (const [side, way] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    const arm = add(`${side}Arm`, spine, 0.17 * way, 0.4, 0);
    add(`${side}Hand`, add(`${side}ForeArm`, arm, 0, 0, 0.28), 0, 0, 0.27);
    const leg = add(`${side}UpLeg`, hips, 0.09 * way, -0.05, 0);
    const foot = add(`${side}Foot`, add(`${side}Leg`, leg, 0, 0, 0.42), 0, -0.42, 0);
    add(`${side}ToeBase`, foot, 0, -0.05, 0.14);
  }
  const bone = (name: string): Object3D => {
    const found = bones.get(name);
    if (found === undefined) throw new Error(name);
    return found;
  };
  return { rider, bone, at: (name) => bone(name).getWorldPosition(new Vector3()) };
}

/** On a hill, in a bend, somewhere in the world. */
function mount(rider: Object3D): Group {
  const bike = new Group();
  bike.rotation.set(-0.2, 2.1, 0.3, 'YXZ');
  bike.position.set(40, 12, -9);
  bike.updateMatrixWorld(true);
  rider.quaternion.copy(bike.quaternion);
  rider.position.copy(bike.localToWorld(new Vector3(0, 0.5, -0.35)));
  rider.updateMatrixWorld(true);
  return bike;
}

describe('riding the bike', () => {
  it('has both hands on the bars and both feet over the pedals', () => {
    const { rider, at } = sitter();
    const bike = mount(rider);
    createRiderPose().hold(rider, bike);
    for (const [side, way] of [
      ['Left', 1],
      ['Right', -1],
    ] as const) {
      const hand = bike.worldToLocal(at(`${side}Hand`));
      expect(hand.distanceTo(new Vector3(0.23 * way, 1.04, 0.17))).toBeLessThan(0.13);
      const foot = bike.worldToLocal(at(`${side}Foot`));
      expect(foot.x).toBeCloseTo(0.12 * way);
      expect(foot.y).toBeCloseTo(0.43);
      expect(foot.z).toBeCloseTo(-0.12 + 0.15 * way);
      const knee = bike.worldToLocal(at(`${side}Leg`));
      expect(knee.z).toBeGreaterThan(foot.z);
      const toes = bike.worldToLocal(at(`${side}ToeBase`));
      expect(toes.z).toBeGreaterThan(foot.z + 0.1);
    }
  });

  it('stays put when the clip does not move, and gives it back at the end', () => {
    const { rider, bone } = sitter();
    const bike = mount(rider);
    const before = bone('Spine').quaternion.clone();
    const pose = createRiderPose();
    pose.hold(rider, bike);
    const first = bone('Spine').quaternion.clone();
    expect(first.angleTo(before)).toBeCloseTo(0.36);
    for (let i = 0; i < 100; i += 1) pose.hold(rider, bike);
    expect(bone('Spine').quaternion.angleTo(first)).toBeLessThan(1e-3);
    pose.release();
    expect(bone('Spine').quaternion.angleTo(before)).toBeLessThan(1e-3);
    expect(bone('LeftLeg').quaternion.angleTo(new Quaternion())).toBeLessThan(1e-3);
  });

  it('leaves a body without these bones alone', () => {
    expect(() => {
      createRiderPose().hold(new Group(), new Group());
    }).not.toThrow();
  });
});

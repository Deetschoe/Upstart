import { Bone, Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { LOADED_BONE_PREFIX } from './rig.js';
import { createSelfiePose, SELFIE_POSES, selfieFace } from './selfie-pose.js';

const bone = (name: string, x: number, y: number): Bone => {
  const made = new Bone();
  made.name = `${LOADED_BONE_PREFIX}${name}`;
  made.position.set(x, y, 0);
  return made;
};

/** Arms hanging down, as the game's rigs name them. */
function person(): Group {
  const rider = new Group();
  const hips = bone('Hips', 0, 1);
  const chest = bone('Chest', 0, 0.4);
  const head = bone('Head', 0, 0.25);
  hips.add(chest);
  chest.add(head);
  for (const [side, way] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    const upper = bone(`${side}Arm`, 0.18 * way, 0.05);
    const lower = bone(`${side}ForeArm`, 0.02 * way, -0.28);
    lower.add(bone(`${side}Hand`, 0, -0.26));
    upper.add(lower);
    chest.add(upper);
    const thigh = bone(`${side}UpLeg`, 0.1 * way, 0);
    const shin = bone(`${side}Leg`, 0, -0.45);
    const foot = bone(`${side}Foot`, 0, -0.45);
    foot.add(bone(`${side}ToeBase`, 0, -0.05));
    shin.add(foot);
    thigh.add(shin);
    hips.add(thigh);
  }
  rider.add(hips);
  return rider;
}

const where = (rider: Group, name: string): Vector3 => {
  const at = rider.getObjectByName(`${LOADED_BONE_PREFIX}${name}`);
  if (at === undefined) throw new Error(`no ${name}`);
  rider.updateWorldMatrix(true, true);
  return at.getWorldPosition(new Vector3());
};

describe('a pose for one own camera', () => {
  it('lifts the free hand to the head and holds the other one out, then lets both go', () => {
    const pose = createSelfiePose();
    SELFIE_POSES.forEach((_, i) => {
      const rider = person();
      const before = ['LeftHand', 'RightHand'].map((name) => where(rider, name));
      pose.hold(rider, i);
      const head = where(rider, 'Head');
      expect(where(rider, 'LeftHand').distanceTo(head)).toBeLessThan(0.55);
      expect(where(rider, 'RightHand').z).toBeGreaterThan(0.3);
      pose.release();
      ['LeftHand', 'RightHand'].forEach((name, side) => {
        expect(where(rider, name).distanceTo(before[side] ?? head)).toBeLessThan(1e-6);
      });
    });
  });

  it('goes round and round', () => {
    expect(selfieFace(SELFIE_POSES.length)).toBe(selfieFace(0));
    expect(selfieFace(-1)).toBe(selfieFace(SELFIE_POSES.length - 1));
  });

  it('leaves alone a body it has no arms for', () => {
    const pose = createSelfiePose();
    expect(() => {
      pose.hold(new Group(), 0);
      pose.release();
    }).not.toThrow();
  });
});

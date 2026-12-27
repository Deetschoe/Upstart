import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { AnimationMixer, Vector3, type AnimationClip, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';

import { canonicalClipName } from './clips.js';
import { liftSeatedFeet } from './seated-pose.js';

/** The shipped clip: the turn is about this skeleton's own hinge axis, which a fixture cannot prove. */
const MODEL = fileURLToPath(
  new URL('../../../../public/models/character-male.glb', import.meta.url),
);

function heights(
  root: Object3D,
  clip: AnimationClip,
  bones: readonly string[],
): readonly Vector3[] {
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  mixer.update(0.5);
  root.updateMatrixWorld(true);
  const found = bones.map((bone) => {
    let spot: Vector3 | null = null;
    root.traverse((node) => {
      if (node.name.endsWith(bone)) spot ??= node.getWorldPosition(new Vector3());
    });
    if (spot === null) throw new Error(`no ${bone}`);
    return spot;
  });
  mixer.stopAllAction();
  mixer.uncacheClip(clip);
  return found;
}

describe('liftSeatedFeet', () => {
  it('raises both feet of the driving clip and leaves the hands on the wheel', async () => {
    const file = readFileSync(MODEL);
    const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const { scene, animations } = await new GLTFLoader().parseAsync(buffer, '');
    const clip = animations.find(({ name }) => canonicalClipName(name) === 'driving');
    if (clip === undefined) throw new Error('no driving clip');
    const bones = ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand'] as const;
    const before = heights(scene, clip, bones);
    liftSeatedFeet(clip);
    const after = heights(scene, clip, bones);
    const moved = after.map((spot, index) => spot.clone().sub(before[index] ?? spot));
    expect(moved[0]?.y).toBeGreaterThan(0.11);
    expect(moved[1]?.y).toBeGreaterThan(0.04);
    expect(moved[2]?.length()).toBeLessThan(1e-6);
    expect(moved[3]?.length()).toBeLessThan(1e-6);
  });
});

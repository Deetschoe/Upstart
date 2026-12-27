import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { AnimationMixer, Group, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';

import { canonicalClipName } from '../character/clips.js';
import { dressCharacter } from '../character/dresser.js';
import type { LoadedCharacter } from '../character/loader.js';
import { DEFAULT_LOOK, type CharacterLook } from '../character/look.js';
import { liftSeatedFeet } from '../character/seated-pose.js';
import { CABINS } from '../traffic/handling.js';
import { createSeatPose, OWN_CABIN, SEAT_HIP_Y_M, type Cabin } from './seat-fit.js';

const MODEL = fileURLToPath(
  new URL('../../../../public/models/character-male.glb', import.meta.url),
);

/** The far ends of what the creator lets anybody be. */
const LOOKS: Readonly<Record<string, Partial<CharacterLook>>> = {
  'tall with an afro': { height: 1, headSize: 1, build: 1, hair: 'afro' },
  'tall with a mohawk': { height: 1, headSize: 1, build: 0, hair: 'mohawk' },
  'tall in a bucket hat': { height: 1, headSize: 0, build: 1, hair: 'long', hat: 'bucket' },
  'small and wide': { height: 0, headSize: 0, build: 1, hair: 'buzz' },
  'small with a big head': { height: 0, headSize: 1, build: 0, hair: 'curly', hat: 'beanie' },
};

const SEATS: Readonly<Record<string, Cabin>> = {
  own: OWN_CABIN,
  sedan: CABINS.sedan,
  hatch: CABINS.hatch,
  pickup: CABINS.pickup,
};

/** What the drawn parts of somebody reach to, sitting down. */
function reach(root: Group): { topM: number; lowM: number; sideM: number } {
  const at = new Vector3();
  const seen = { topM: -Infinity, lowM: Infinity, sideM: -Infinity };
  root.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || !mesh.visible) return;
    const { position } = mesh.geometry.attributes;
    const count = Math.min(position?.count ?? 0, mesh.geometry.drawRange.count);
    for (let i = 0; i < count; i += 1) {
      mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld);
      seen.topM = Math.max(seen.topM, at.y);
      seen.lowM = Math.min(seen.lowM, at.y);
      seen.sideM = Math.max(seen.sideM, at.x);
    }
  });
  return seen;
}

describe('a body in a seat', async () => {
  const file = readFileSync(MODEL);
  const { scene, animations } = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  );
  const character: LoadedCharacter = {
    root: scene,
    clips: new Map(),
    rig: {} as LoadedCharacter['rig'],
    heightM: 1.8,
    unrecognised: [],
  };
  const dressed = dressCharacter(character, DEFAULT_LOOK, () => null);
  const clip = animations.find(({ name }) => canonicalClipName(name) === 'driving');
  if (clip === undefined) throw new Error('no driving clip');
  liftSeatedFeet(clip);
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const car = new Group();
  const slot = new Group();
  slot.add(scene);
  car.add(slot);

  for (const [name, cabin] of Object.entries(SEATS)) {
    it.each(Object.keys(LOOKS))(`fits the ${name} car, %s`, (who) => {
      const pose = createSeatPose();
      slot.position.set(cabin.seatX, cabin.hipY - SEAT_HIP_Y_M, cabin.hipZ);
      dressed.apply({ ...DEFAULT_LOOK, ...LOOKS[who] });
      mixer.setTime(0.5);
      car.updateMatrixWorld(true);
      pose.hold(scene, car, cabin);
      car.updateMatrixWorld(true);
      const { topM, lowM, sideM } = reach(slot);
      expect(topM).toBeLessThan(cabin.roofY + 0.04);
      expect(lowM).toBeGreaterThan(cabin.floorY - 0.13);
      expect(sideM).toBeLessThan(cabin.seatX + 0.38);
      pose.release();
    });
  }
});

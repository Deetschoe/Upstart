/**
 * Measures the speed a locomotion clip was authored at, so `AUTHORED_SPEED_MPS` in
 * `animator.ts` holds numbers rather than guesses.
 *
 * ## Why this exists
 *
 * Playback rate is actual speed over authored speed. Get the authored speed wrong and the
 * feet slide by exactly the difference, which is the single most visible animation defect
 * there is — and it is invisible in code review, because a wrong constant looks like a
 * right one. `running` was once assumed to be 4.2 m/s. It is 3.09.
 *
 * ## Method
 *
 * The clips animate in place, so root translation is zero and says nothing. Speed comes
 * from stride instead. Relative to the hips, a foot swings forward to contact and travels
 * back through stance to toe-off; that excursion is one step, a cycle is two steps, so
 *
 *     speed = 2 * excursion / duration
 *
 * The excursion is taken at the **toe base**, not the ankle. The toe is what is actually in
 * contact with the ground, and the foot pivots between heel strike and toe-off, so the ankle
 * undershoots the real stride by 15-20%. Both feet are measured and the larger is used,
 * because an asymmetric clip should be rated by its longer stride.
 *
 * Consistency of method matters more than the choice of method: rating one clip from the toe
 * and another from the ankle makes the two disagree about the same gait.
 *
 * ## Running it
 *
 *     node packages/engine/src/character/measure-stride.mjs public/models/character-male.glb
 *     node packages/engine/src/character/measure-stride.mjs public/models/clips-drunk.glb drunkWalk
 *
 * With no clip names it measures every clip in the file. It lives here, inside the package,
 * so that `three` resolves — the workspace root cannot see it.
 */

// Imported rather than taken from the global scope: this file sits inside `src/`, where the
// lint configuration assumes browser code, and a Node program has no business relying on
// which globals that happens to allow.
import console from 'node:console';
import { readFileSync } from 'node:fs';
import process from 'node:process';

import { AnimationMixer, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Sampled per cycle. Well past the authored key density, so the extremes are not missed. */
const SAMPLES = 120;

const CONTACT_BONES = ['mixamorigLeftToeBase', 'mixamorigRightToeBase'];
const HIPS_BONE = 'mixamorigHips';

const [file, ...only] = process.argv.slice(2);
if (file === undefined) {
  console.error('usage: measure-stride.mjs <file.glb> [clipName ...]');
  process.exit(1);
}

const bytes = readFileSync(file);
const gltf = await new Promise((resolve, reject) => {
  new GLTFLoader().parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
    resolve,
    reject,
  );
});

const root = gltf.scene;
const bones = new Map();
root.traverse((node) => bones.set(node.name, node));

const hips = bones.get(HIPS_BONE);
if (hips === undefined) {
  // The GLB is loaded, so the names have already been through `sanitizeNodeName` — the
  // authored `mixamorig:Hips` arrives as `mixamorigHips`. A miss here means a different rig.
  console.error(`${file}: no ${HIPS_BONE}. Is this a mixamorig skeleton?`);
  process.exit(1);
}

const hipsPosition = new Vector3();
const contactPosition = new Vector3();

for (const clip of gltf.animations) {
  if (only.length > 0 && !only.includes(clip.name)) {
    continue;
  }

  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();

  let stepM = 0;
  for (const boneName of CONTACT_BONES) {
    const bone = bones.get(boneName);
    if (bone === undefined) {
      continue;
    }
    let min = Infinity;
    let max = -Infinity;
    for (let sample = 0; sample <= SAMPLES; sample += 1) {
      mixer.setTime((sample * clip.duration) / SAMPLES);
      root.updateMatrixWorld(true);
      hipsPosition.setFromMatrixPosition(hips.matrixWorld);
      contactPosition.setFromMatrixPosition(bone.matrixWorld);
      // The mesh faces +z in bind pose, so +z is forward and the excursion is along it.
      const forward = contactPosition.z - hipsPosition.z;
      min = Math.min(min, forward);
      max = Math.max(max, forward);
    }
    stepM = Math.max(stepM, max - min);
  }

  mixer.stopAllAction();
  const speedMps = (2 * stepM) / clip.duration;
  console.log(
    `${clip.name.padEnd(26)} ${clip.duration.toFixed(2)}s  step ${stepM.toFixed(3)} m  ->  ${speedMps.toFixed(2)} m/s`,
  );
}

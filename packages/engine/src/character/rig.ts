/**
 * Rig validation.
 *
 * An `AnimationClip` binds to bones by name. When a name does not match, Three.js logs
 * nothing and the clip simply has no effect — the character stands in bind pose while the
 * mixer reports it is playing. That failure is expensive to diagnose and cheap to catch,
 * so every character is checked at load.
 */

import type { Object3D } from 'three';

/** The prefix as authored, and as it appears in the GLB's node names. */
export const BONE_PREFIX = 'mixamorig:';

/**
 * What the prefix becomes once Three.js has loaded it.
 *
 * `PropertyBinding.sanitizeNodeName` strips `.:/[]` because those are reserved in the
 * binding path syntax, so `mixamorig:Hips` arrives as `mixamorigHips`. This is benign:
 * the loader applies the identical transform to animation track names, so clips still
 * bind. It is only a problem if you assert on the authored spelling, which is exactly the
 * mistake this constant exists to prevent.
 */
export const LOADED_BONE_PREFIX = 'mixamorig';

/**
 * The genuinely broken spelling. Some FBX exporters sanitise the colon to an underscore
 * at export time; because `_` is not reserved, Three.js leaves it alone, so the bone stays
 * `mixamorig_Hips` while the clip's tracks may not — and the clip silently does nothing.
 */
const BROKEN_BONE_PREFIX = 'mixamorig_';

/**
 * A spine-to-extremities spot check rather than all 41 bones. If these are present and
 * correctly prefixed, the export came through the converter intact; listing every finger
 * would only make the check brittle against a legitimate decimation pass.
 */
export const CORE_BONES = Object.freeze([
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
] as const);

export interface RigReport {
  readonly boneCount: number;
  readonly missing: readonly string[];
  /** Bones found under `mixamorig_` instead of `mixamorig:`. */
  readonly sanitised: readonly string[];
}

export function inspectRig(root: Object3D): RigReport {
  const names = new Set<string>();
  let boneCount = 0;
  root.traverse((node) => {
    if (node.type === 'Bone') {
      boneCount += 1;
      names.add(node.name);
    }
  });

  const missing: string[] = [];
  const sanitised: string[] = [];
  for (const bone of CORE_BONES) {
    // Accept both the authored spelling and the loader's stripped form. Which one turns
    // up depends only on whether the caller passed a raw glTF node tree or a loaded scene.
    if (names.has(`${LOADED_BONE_PREFIX}${bone}`) || names.has(`${BONE_PREFIX}${bone}`)) {
      continue;
    }
    if (names.has(`${BROKEN_BONE_PREFIX}${bone}`)) {
      sanitised.push(bone);
    } else {
      missing.push(bone);
    }
  }

  return { boneCount, missing, sanitised };
}

/** Throws with a message that names the actual problem. */
export function assertRig(root: Object3D, label: string): RigReport {
  const report = inspectRig(root);

  if (report.boneCount === 0) {
    throw new Error(`${label}: no bones found. The mesh is not skinned.`);
  }
  if (report.sanitised.length > 0) {
    throw new Error(
      `${label}: bones use "${BROKEN_BONE_PREFIX}" instead of "${BONE_PREFIX}" ` +
        `(${report.sanitised.join(', ')}). Clips will bind to nothing. Re-run the converter.`,
    );
  }
  if (report.missing.length > 0) {
    throw new Error(`${label}: missing core bones: ${report.missing.join(', ')}.`);
  }

  return report;
}

/**
 * The skeleton as the shapes need it: where each joint was when the body was bound, and which
 * bones move a point near it.
 */

import { Matrix4, SkinnedMesh, Vector3, type Object3D, type Skeleton } from 'three';

import { smooth, type Influences } from './mesh-builder.js';
import { BONE_PREFIX, CORE_BONES, LOADED_BONE_PREFIX } from './rig.js';

export type Side = 'Left' | 'Right';
export const SIDES: readonly Side[] = Object.freeze(['Left', 'Right'] as const);
/** The character's own left is +x: they face +z. */
export const signOf = (side: Side): number => (side === 'Left' ? 1 : -1);

export interface Limb {
  readonly side: Side;
  /** Joints from the root of the limb outwards, in bind pose. */
  readonly joints: readonly Vector3[];
  /** Distance along the limb at which each joint sits. */
  readonly distances: readonly number[];
  /** Point `t` metres along, continuing straight past either end. */
  at(t: number, out: Vector3): void;
  skin(t: number, out: Influences): void;
}

export interface BodyRig {
  readonly skeleton: Skeleton;
  /** A mesh that already wears it, to bind new ones the same way. */
  readonly source: SkinnedMesh;
  readonly head: Object3D;
  /** The spine is not quite on x = 0. Everything symmetrical is symmetrical about this. */
  readonly centreX: number;
  bone(name: string): number;
  joint(name: string): Vector3;
  /** Weights for something wrapped round the trunk or neck, by height alone. */
  trunk(y: number, out: Influences): void;
  readonly arms: Readonly<Record<Side, Limb>>;
  readonly legs: Readonly<Record<Side, Limb>>;
}

/** The same bone under either spelling; see `rig.ts` for why there are two. */
function shortName(name: string): string {
  return name.startsWith(BONE_PREFIX)
    ? name.slice(BONE_PREFIX.length)
    : name.startsWith(LOADED_BONE_PREFIX)
      ? name.slice(LOADED_BONE_PREFIX.length)
      : name;
}

/** How far either side of a joint its two bones share a point, in metres. */
const ELBOW_BLEND_M = 0.045;
const WRIST_BLEND_M = 0.022;
const KNEE_BLEND_M = 0.06;

function limb(
  side: Side,
  joints: readonly Vector3[],
  skin: (t: number, distances: readonly number[], out: Influences) => void,
): Limb {
  const distances = [0];
  for (let index = 1; index < joints.length; index += 1) {
    const from = joints[index - 1];
    const to = joints[index];
    if (from === undefined || to === undefined) continue;
    distances.push((distances[index - 1] ?? 0) + from.distanceTo(to));
  }
  return {
    side,
    joints,
    distances,
    at(t, out) {
      let index = 0;
      while (index < joints.length - 2 && t > (distances[index + 1] ?? 0)) index += 1;
      const from = joints[index];
      const to = joints[index + 1];
      if (from === undefined || to === undefined) return;
      const start = distances[index] ?? 0;
      const length = (distances[index + 1] ?? 0) - start;
      out.lerpVectors(from, to, (t - start) / length);
    },
    skin: (t, out) => {
      skin(t, distances, out);
    },
  };
}

/**
 * Reads the rig, or `null` when this is not a body the shapes below were drawn for — a test
 * fixture, or a character from another pack, which then simply keeps the mesh it came with.
 */
export function readBodyRig(root: Object3D): BodyRig | null {
  let source: SkinnedMesh | null = null;
  root.traverse((node) => {
    if (source === null && node instanceof SkinnedMesh) source = node;
  });
  // The assignment happens inside a callback, which narrowing cannot see.
  const found = source as SkinnedMesh | null;
  if (found === null) return null;

  const { skeleton } = found;
  const indices = new Map<string, number>();
  skeleton.bones.forEach((bone, index) => indices.set(shortName(bone.name), index));
  const needed = [...CORE_BONES, 'LeftShoulder', 'RightShoulder', 'LeftToeBase', 'RightToeBase'];
  if (needed.some((name) => !indices.has(name))) return null;

  const joints = new Map<string, Vector3>();
  const matrix = new Matrix4();
  for (const [name, index] of indices) {
    const inverse = skeleton.boneInverses[index];
    if (inverse === undefined) return null;
    joints.set(name, new Vector3().setFromMatrixPosition(matrix.copy(inverse).invert()));
  }

  const bone = (name: string): number => indices.get(name) ?? 0;
  const joint = (name: string): Vector3 => joints.get(name) ?? new Vector3();
  const head = skeleton.bones[bone('Head')];
  if (head === undefined) return null;

  // Halfway between a joint and the next is where one bone has the skin to itself. Anything
  // sharper creases the shirt across the stomach every time the character breathes.
  const trunkBones = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map(bone);
  const trunkHeights = [0.9, 1.045, 1.178, 1.32, 1.46, 1.535];

  const arm = (side: Side): Limb =>
    limb(
      side,
      [
        joint(`${side}Arm`),
        joint(`${side}ForeArm`),
        joint(`${side}Hand`),
        joint(indices.has(`${side}HandIndex1`) ? `${side}HandIndex1` : `${side}Hand`),
      ],
      (t, distances, out) => {
        const attached = smooth(-0.07, 0.06, t);
        const bent = smooth(-ELBOW_BLEND_M, ELBOW_BLEND_M, t - (distances[1] ?? 0));
        const turned = smooth(-WRIST_BLEND_M, WRIST_BLEND_M, t - (distances[2] ?? 0));
        out.add(bone(`${side}Shoulder`), 0.6 * (1 - attached));
        out.add(bone(`${side}Arm`), (0.4 + 0.6 * attached) * (1 - bent));
        out.add(bone(`${side}ForeArm`), bent * (1 - turned));
        out.add(bone(`${side}Hand`), turned);
      },
    );
  const leg = (side: Side): Limb =>
    limb(
      side,
      [joint(`${side}UpLeg`), joint(`${side}Leg`), joint(`${side}Foot`)],
      (t, distances, out) => {
        const attached = smooth(-0.09, 0.03, t);
        const bent = smooth(-KNEE_BLEND_M, KNEE_BLEND_M, t - (distances[1] ?? 0));
        out.add(bone('Hips'), 0.5 * (1 - attached));
        out.add(bone(`${side}UpLeg`), (0.5 + 0.5 * attached) * (1 - bent));
        out.add(bone(`${side}Leg`), bent);
      },
    );

  return {
    skeleton,
    source: found,
    head,
    centreX: joint('Hips').x,
    bone,
    joint,
    trunk(y, out) {
      let index = 0;
      while (index < trunkHeights.length - 2 && y > (trunkHeights[index + 1] ?? 0)) index += 1;
      const from = trunkHeights[index] ?? 0;
      const to = trunkHeights[index + 1] ?? 1;
      const t = Math.min(1, Math.max(0, (y - from) / (to - from)));
      out.add(trunkBones[index] ?? 0, 1 - t);
      out.add(trunkBones[index + 1] ?? 0, t);
    },
    arms: { Left: arm('Left'), Right: arm('Right') },
    legs: { Left: leg('Left'), Right: leg('Right') },
  };
}

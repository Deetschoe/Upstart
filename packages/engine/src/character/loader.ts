/**
 * Character loading: one GLB carrying one skeleton, one skinned mesh, and every clip.
 *
 * Kept to a single file per character on purpose. The clips share a skeleton, so a
 * per-clip file would repeat the skeleton definition dozens of times and spend the
 * time-to-first-drive budget on round trips.
 */

import {
  type AnimationClip,
  Box3,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Vector3,
  type Group,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { canonicalClipName, REQUIRED_CLIPS, type ClipName } from './clips.js';
import { assertRig, type RigReport } from './rig.js';
import { liftSeatedFeet } from './seated-pose.js';

/** Standing height the converter normalises every character to. */
export const CHARACTER_HEIGHT_M = 1.8;

/** Tolerance on the height check. Wide enough for build variation, narrow enough to
 * catch a unit mistake, which is always off by 100x or by ~2x. */
const HEIGHT_TOLERANCE_M = 0.35;

export interface LoadedCharacter {
  /** Add this to the scene. Already at the correct metres-true scale. */
  readonly root: Group;
  readonly clips: ReadonlyMap<ClipName, AnimationClip>;
  readonly rig: RigReport;
  readonly heightM: number;
  /** Exported clip names the runtime has no vocabulary for. Diagnostic only. */
  readonly unrecognised: readonly string[];
}

export interface LoadCharacterOptions {
  readonly url: string;
  /** Used in error messages. Defaults to the URL. */
  readonly label?: string;
}

function measureHeight(root: Object3D): number {
  const box = new Box3().setFromObject(root);
  if (box.isEmpty()) {
    return 0;
  }
  return box.getSize(new Vector3()).y;
}

/**
 * glTF always imports as `MeshStandardMaterial` — a full metalness/roughness PBR model.
 * GrandFun's look is flat stylised colour and PBR is explicitly out (CLAUDE.md §4), so
 * base colour and skinning are kept and the rest is dropped. Lambert shades from the one
 * budgeted light at a fraction of the cost and, next to unlit streets, looks better.
 *
 * Returns the materials it replaced so the caller can dispose them.
 */
function flattenMaterials(root: Object3D): Material[] {
  const replaced: Material[] = [];

  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const source = node.material;
    const convert = (material: Material): Material => {
      if (!(material instanceof MeshStandardMaterial)) {
        return material;
      }
      // No `skinning` flag: Three.js detects a SkinnedMesh from the geometry since r125.
      const flat = new MeshLambertMaterial({
        name: material.name,
        color: material.color,
        map: material.map,
        transparent: material.transparent,
        opacity: material.opacity,
        side: material.side,
      });
      replaced.push(material);
      return flat;
    };

    node.material = Array.isArray(source) ? source.map(convert) : convert(source);
  });

  return replaced;
}

function collectClips(clips: readonly AnimationClip[]): {
  named: Map<ClipName, AnimationClip>;
  unrecognised: string[];
} {
  const named = new Map<ClipName, AnimationClip>();
  const unrecognised: string[] = [];

  for (const clip of clips) {
    const canonical = canonicalClipName(clip.name);
    if (canonical === null) {
      unrecognised.push(clip.name);
      continue;
    }
    // First wins. An alias must not displace the real clip when both are exported.
    if (!named.has(canonical)) {
      if (canonical === 'driving') liftSeatedFeet(clip);
      named.set(canonical, clip);
    }
  }

  return { named, unrecognised };
}

export async function loadCharacter(options: LoadCharacterOptions): Promise<LoadedCharacter> {
  const label = options.label ?? options.url;
  const loader = new GLTFLoader();

  const gltf = await loader.loadAsync(options.url);
  const root = gltf.scene;

  const rig = assertRig(root, label);
  const { named, unrecognised } = collectClips(gltf.animations);

  const missing = REQUIRED_CLIPS.filter((name) => !named.has(name));
  if (missing.length > 0) {
    throw new Error(
      `${label}: missing required clips: ${missing.join(', ')}. ` +
        `Exported: ${gltf.animations.map((clip) => clip.name).join(', ')}`,
    );
  }

  const heightM = measureHeight(root);
  if (Math.abs(heightM - CHARACTER_HEIGHT_M) > HEIGHT_TOLERANCE_M) {
    throw new Error(
      `${label}: measured ${heightM.toFixed(2)} m, expected ~${CHARACTER_HEIGHT_M} m. ` +
        `Re-run the converter — the runtime frame is metres and nothing downstream rescales.`,
    );
  }

  for (const material of flattenMaterials(root)) {
    material.dispose();
  }

  // Exactly one realtime shadow caster is budgeted, and the player is it.
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.castShadow = true;
      node.receiveShadow = false;
    }
  });

  return { root, clips: named, rig, heightM, unrecognised };
}

/**
 * Loads a GLB for its clips alone, discarding whatever mesh came along for the ride.
 *
 * The drunk set is the case this exists for: it is a separate download because most sessions
 * never take a drink, and it carries no rig of its own worth keeping — the clips bind to the
 * character already in the scene, by bone name, because every pack is retargeted onto the
 * same skeleton.
 *
 * Deliberately does none of {@link loadCharacter}'s checks. There is no skeleton to assert
 * on and no height to measure, and a clip-only file that fails those checks is not broken.
 */
export async function loadClipSet(
  options: LoadCharacterOptions,
): Promise<ReadonlyMap<ClipName, AnimationClip>> {
  const gltf = await new GLTFLoader().loadAsync(options.url);
  const { named } = collectClips(gltf.animations);
  return named;
}

/** Kept even when the other body has a smoother one, so that she walks and runs like herself. */
const OWN_GAIT: ReadonlySet<ClipName> = new Set(['loopedInPlaceWalking', 'loopedInPlaceRunning']);

/**
 * What one body can do that another cannot. Val's file has no clip for sitting, flying or
 * standing guard; both bodies have the same skeleton, so Marco's fit her.
 */
export function clipsToBorrow(
  own: ReadonlyMap<ClipName, AnimationClip>,
  other: ReadonlyMap<ClipName, AnimationClip>,
): ReadonlyMap<ClipName, AnimationClip> {
  return new Map([...other].filter(([name]) => !own.has(name) && !OWN_GAIT.has(name)));
}

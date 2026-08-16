/**
 * Dressing a character: which GLB an `AvatarId` means, and how tints land on materials.
 *
 * A tint slot addresses the n-th unique material encountered in traversal order — the
 * order is fixed by the exporter and identical across the two shipped characters, which
 * is what makes a five-slot tint array a stable contract (see `AVATAR_TINT_SLOTS` in
 * `@grandfun/shared`). Tinting **clones** before it colours: the loaded materials are
 * shared by every `SkeletonUtils.clone` of the character, and writing a colour onto a
 * shared material would repaint every player wearing that base at once.
 */

import { Color, Mesh } from 'three';
import type { Material, MeshLambertMaterial, Object3D } from 'three';

import type { AvatarAppearance, AvatarId } from '@grandfun/shared';

/**
 * The id → asset mapping. Relative to the origin, same as `DEFAULT_CHARACTER_URL` in
 * `runtime.ts`; the shared contract deliberately does not know how assets are hosted.
 */
export const AVATAR_CHARACTER_URLS: Readonly<Record<AvatarId, string>> = Object.freeze({
  male: '/models/character-male.glb',
  female: '/models/character-female.glb',
});

/** Display names for the picker. The id is a contract; the label is prose and can change. */
export const AVATAR_DISPLAY_NAMES: Readonly<Record<AvatarId, string>> = Object.freeze({
  male: 'Marco',
  female: 'Val',
});

/**
 * The unique materials under `root`, in traversal order — the order tint slots address.
 * Multi-material meshes contribute in array order, and a material seen twice counts once.
 */
export function collectMaterialSlots(root: Object3D): Material[] {
  const slots: Material[] = [];
  const seen = new Set<Material>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const source = node.material;
    for (const material of Array.isArray(source) ? source : [source]) {
      if (seen.has(material)) continue;
      seen.add(material);
      slots.push(material);
    }
  });
  return slots;
}

function hasColor(material: Material): material is MeshLambertMaterial {
  return 'color' in material && (material as MeshLambertMaterial).color instanceof Color;
}

/**
 * Recolour `root` in place according to `appearance.tints`.
 *
 * Every unique material is cloned first — tinted or not — so the result shares nothing
 * with the source materials and other clones of the same character are untouched. Returns
 * the clones so the caller can dispose them when the avatar goes away; an appearance with
 * no tints at all is the caller's cue not to call this and spend nothing.
 */
export function applyAppearance(root: Object3D, appearance: AvatarAppearance): Material[] {
  const slots = collectMaterialSlots(root);
  const clones = new Map<Material, Material>();

  slots.forEach((material, index) => {
    const clone = material.clone();
    const tint = appearance.tints[index] ?? null;
    if (tint !== null && hasColor(clone)) {
      clone.color.set(tint);
    }
    clones.set(material, clone);
  });

  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const source = node.material;
    if (Array.isArray(source)) {
      node.material = source.map((material) => clones.get(material) ?? material);
    } else {
      node.material = clones.get(source) ?? source;
    }
  });

  return [...clones.values()];
}

/** True when every slot keeps the authored colour, i.e. the default look for that base. */
export function isUntinted(appearance: AvatarAppearance): boolean {
  return appearance.tints.every((tint) => tint === null);
}

/** A stable cache key: two players with identical appearances can share one material set. */
export function appearanceKey(appearance: AvatarAppearance): string {
  return `${appearance.avatarId}:${appearance.tints.map((tint) => tint ?? '-').join(',')}`;
}

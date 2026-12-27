/**
 * A material budget for the editor, deliberately outside the game's twenty.
 *
 * `createMaterialRegistry` in UpstartEngine is capped at 20 keys and throws at 21, because
 * 20 shader programs is what ENGINE.md budgets for the *shipped* game. Editing is not
 * shipping: dropping an imported FBX in, cloning a slot to 60% opacity and reassigning a
 * texture all mint materials that exist only while somebody has the editor open, and none
 * of them may consume one of those twenty keys. So they live here instead, with their own
 * cap, their own counters and their own row in the F3 overlay — visible, bounded, and
 * never confused with the number that has to hold at ship.
 *
 * ## Deduplication is the whole point
 *
 * Set two buildings to 50% of the same base material and they get *one* material and sort
 * into one batch. Without that, an afternoon of clicking leaks a program per click and the
 * draw-call budget goes with it. Materials are therefore keyed by
 * `(base material, quantised opacity, map)` and reference-counted.
 *
 * Opacity is quantised to 8 bits because the framebuffer stores 8-bit alpha: two opacities
 * that round to the same byte are literally the same image, so giving them separate
 * programs buys nothing. It also bounds the variants per base material at 256 rather than
 * at "however many pixels wide the slider was".
 *
 * ## Releasing does not dispose immediately
 *
 * A released material stays cached with a zero reference count, and is only disposed when
 * the cap is reached or the registry is. That is what makes undo cheap: undoing an opacity
 * edit re-resolves the same key, hits the cache and recompiles nothing. Heap growth stays
 * flat because the cache is capped, not because it is eagerly emptied.
 */

import { MAX_UNIQUE_MATERIALS } from '@upstart/engine';
import type { Material, Object3D, Texture } from 'three';
import { SRGBColorSpace, TextureLoader } from 'three';
import type { MaterialSlotId } from './material-slots.js';
import {
  applyMapToMaterial,
  applyOpacityToMaterial,
  baseColorMapOf,
  enumerateMaterialSlots,
  clampOpacity,
  rememberAuthoredBlendState,
  resolveMaterialSlot,
  syncMeshShadowForTransparency,
  textureSizePx,
  assignSlotMaterial,
} from './material-slots.js';

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

/**
 * Editor-owned materials, on top of the game's twenty.
 *
 * 64 is chosen against the draw-call budget rather than against taste. Every distinct
 * material is a pipeline state change, and ENGINE.md budgets 150 draw calls for the whole
 * frame; 64 editor materials is the point at which editor-owned objects alone could
 * account for over 40% of that. It is also comfortably more than a session needs — a
 * building has single-digit slots and you edit a handful of buildings at a time — so
 * hitting it means something is minting materials in a loop, which is exactly what the
 * cap exists to surface.
 */
export const MAX_EDITOR_MATERIALS = 64;

/**
 * Editor-owned textures.
 *
 * `BUDGETS.textures` in UpstartEngine is 64 for the whole frame. Half of that is the most
 * the editor may claim while still leaving the city its own atlases.
 */
export const MAX_EDITOR_TEXTURES = 32;

/**
 * The 1K ceiling from CLAUDE.md, in pixels, enforced rather than trusted.
 *
 * A 4K texture somebody exported from Substance is 16× the memory of the 1K the look
 * actually needs, and it is the single easiest way to blow the memory budget with a
 * drag-and-drop.
 */
export const MAX_EDITOR_TEXTURE_SIZE_PX = 1024;

/**
 * 96 MiB of texture memory.
 *
 * A 1024×1024 RGBA texture is 4 MiB, and a full mip chain adds a third, so 32 of them at
 * the ceiling is ~179 MiB — more than the editor should take out of a 1.2 GB budget that
 * also has to hold the city. 96 MiB is the real limit; the count cap is the coarse one.
 */
export const MAX_EDITOR_TEXTURE_BYTES = 96 * 1024 * 1024;

/** Thrown when an editor budget is exceeded and eviction could not recover enough. */
export class EditorMaterialBudgetError extends Error {
  readonly budget: 'materials' | 'textures' | 'textureBytes';

  constructor(budget: 'materials' | 'textures' | 'textureBytes', message: string) {
    super(message);
    this.name = 'EditorMaterialBudgetError';
    this.budget = budget;
  }
}

/** Thrown when a texture is rejected before it is ever handed to the GPU. */
export class EditorTextureRejectedError extends Error {
  readonly url: string;

  constructor(url: string, message: string) {
    super(message);
    this.name = 'EditorTextureRejectedError';
    this.url = url;
  }
}

// ---------------------------------------------------------------------------
// Public shapes
// ---------------------------------------------------------------------------

/**
 * What an editor material is, relative to the material it derives from.
 *
 * `map` distinguishes three cases on purpose: absent keeps whatever the base had, `null`
 * clears the base-colour map, and a texture replaces it. Two of those are edits and one is
 * "don't touch that", and collapsing them would make it impossible to change opacity
 * without also asserting something about the texture.
 */
export interface EditorMaterialSpec {
  readonly opacity: number;
  readonly map?: Texture | null;
}

/**
 * Shaped for the F3 overlay. Everything here is a count the overlay can put against a
 * limit, which is the only shape `formatAgainstBudget` accepts.
 */
export interface EditorMaterialStats {
  /** Materials held, live and cooling. */
  readonly materials: number;
  /** Materials with at least one live reference, i.e. actually assigned to a mesh. */
  readonly materialsInUse: number;
  readonly maxMaterials: number;
  readonly textures: number;
  readonly maxTextures: number;
  readonly textureBytes: number;
  readonly maxTextureBytes: number;
}

/**
 * How a texture URL becomes a `Texture`. Injectable so the tests stay headless: the
 * default implementation needs an image decoder and therefore a browser.
 */
export type EditorTextureLoader = (url: string) => Promise<Texture>;

export interface EditorMaterialRegistryOptions {
  readonly loadTexture?: EditorTextureLoader;
}

export interface EditorMaterialRegistry {
  /**
   * The shared material for `base` under `spec`, reference count incremented.
   *
   * `base` must be the *original* material, not another editor material — pass
   * {@link EditorMaterialRegistry.baseOf} if you only hold the current one, or the chain
   * of clones grows one link per edit.
   */
  resolve(base: Material, spec: EditorMaterialSpec): Material;
  /** Drop one reference. A no-op for materials this registry does not own. */
  release(material: Material): void;
  owns(material: Material): boolean;
  /** The material `material` was cloned from, or `material` itself if it is not a clone. */
  baseOf(material: Material): Material;
  /**
   * Re-point an exclusively-held editor material at a new spec, in place.
   *
   * This is the slider path. It allocates nothing and, because
   * {@link applyOpacityToMaterial} only touches `needsUpdate` when the `transparent` flag
   * moves, it costs at most one recompile across an entire drag. Returns `false` when the
   * material is shared, unowned, or would collide with an existing cache key — the caller
   * then falls back to {@link EditorMaterialRegistry.resolve}.
   */
  mutateExclusive(material: Material, spec: EditorMaterialSpec): boolean;
  /** Load (or reuse) a base-colour texture. Enforces the 1K ceiling and sets sRGB. */
  loadTexture(url: string): Promise<Texture>;
  /** The URL a registry texture came from, or `null` if it did not come from here. */
  textureUrl(texture: Texture): string | null;
  /** Disposes cached textures nothing references. Returns how many went. */
  evictUnusedTextures(): number;
  stats(): EditorMaterialStats;
  /** Frees every material and texture the registry owns. Never touches a base material. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

interface MaterialEntry {
  readonly material: Material;
  readonly base: Material;
  key: string;
  refs: number;
  /** The registry-owned texture this material holds, if any. Base textures are excluded. */
  ownedMap: Texture | null;
}

interface TextureEntry {
  readonly texture: Texture;
  readonly url: string;
  readonly bytes: number;
  refs: number;
}

/** 8-bit alpha is what the framebuffer stores; finer keys would be distinctions with no image. */
function quantiseOpacity(opacity: number): number {
  return Math.round(clampOpacity(opacity) * 255);
}

function mapKeyOf(spec: EditorMaterialSpec, base: Material): string {
  if (spec.map === undefined) {
    const inherited = baseColorMapOf(base);
    return inherited === null ? 'none' : inherited.uuid;
  }
  return spec.map === null ? 'none' : spec.map.uuid;
}

function specKey(base: Material, spec: EditorMaterialSpec): string {
  return `${base.uuid}|${String(quantiseOpacity(spec.opacity))}|${mapKeyOf(spec, base)}`;
}

/**
 * Bytes a texture occupies on the GPU.
 *
 * RGBA8 is assumed because that is what an uncompressed PNG or JPEG decodes to, and
 * Upstart ships no compressed-texture path for editor uploads. Mipmaps add a third.
 */
function textureBytesOf(texture: Texture): number {
  const size = textureSizePx(texture);
  if (size === null) {
    return 0;
  }
  const base = size.width * size.height * 4;
  return texture.generateMipmaps ? Math.round((base * 4) / 3) : base;
}

// ---------------------------------------------------------------------------
// The registry
// ---------------------------------------------------------------------------

export function createEditorMaterialRegistry(
  options: EditorMaterialRegistryOptions = {},
): EditorMaterialRegistry {
  const byKey = new Map<string, MaterialEntry>();
  const byMaterial = new Map<Material, MaterialEntry>();
  const texturesByUrl = new Map<string, TextureEntry>();
  const textureEntries = new Map<Texture, TextureEntry>();
  /** In flight, so two rows asking for the same URL at once share one decode. */
  const pendingTextures = new Map<string, Promise<Texture>>();

  const injectedLoader = options.loadTexture;
  let fallbackLoader: EditorTextureLoader | null = null;

  function loaderFor(): EditorTextureLoader {
    if (injectedLoader !== undefined) {
      return injectedLoader;
    }
    if (fallbackLoader === null) {
      // Constructed lazily: `TextureLoader` is harmless in Node, but building one at module
      // load would make this file impossible to import from a test that never loads an image.
      const loader = new TextureLoader();
      fallbackLoader = (url: string): Promise<Texture> => loader.loadAsync(url);
    }
    return fallbackLoader;
  }

  function textureBytesTotal(): number {
    let total = 0;
    for (const entry of textureEntries.values()) {
      total += entry.bytes;
    }
    return total;
  }

  function retainTexture(texture: Texture | null): Texture | null {
    if (texture === null) {
      return null;
    }
    const entry = textureEntries.get(texture);
    if (entry === undefined) {
      // A texture that came in with the model. The registry did not load it and must never
      // dispose it — the base material still points at it.
      return null;
    }
    entry.refs += 1;
    return texture;
  }

  function releaseTexture(texture: Texture | null): void {
    if (texture === null) {
      return;
    }
    const entry = textureEntries.get(texture);
    if (entry === undefined) {
      return;
    }
    entry.refs = Math.max(0, entry.refs - 1);
  }

  function disposeTextureEntry(entry: TextureEntry): void {
    entry.texture.dispose();
    textureEntries.delete(entry.texture);
    texturesByUrl.delete(entry.url);
  }

  function evictUnusedTextures(): number {
    let evicted = 0;
    for (const entry of [...textureEntries.values()]) {
      if (entry.refs === 0) {
        disposeTextureEntry(entry);
        evicted += 1;
      }
    }
    return evicted;
  }

  function disposeMaterialEntry(entry: MaterialEntry): void {
    // Only the texture this material took a reference on. The base material's own map is
    // shared with geometry the editor does not own, and disposing it would blank a
    // building somebody never touched.
    releaseTexture(entry.ownedMap);
    entry.material.dispose();
    byKey.delete(entry.key);
    byMaterial.delete(entry.material);
  }

  /** Drop cooling (zero-reference) materials. Returns how many went. */
  function evictCooledMaterials(): number {
    let evicted = 0;
    for (const entry of [...byMaterial.values()]) {
      if (entry.refs === 0) {
        disposeMaterialEntry(entry);
        evicted += 1;
      }
    }
    return evicted;
  }

  function inUseCount(): number {
    let count = 0;
    for (const entry of byMaterial.values()) {
      if (entry.refs > 0) {
        count += 1;
      }
    }
    return count;
  }

  /** Writes `spec` onto `material` and returns the texture reference it now holds. */
  function applySpec(material: Material, spec: EditorMaterialSpec): Texture | null {
    // The quantised value, not the raw one, so the material's state and its cache key
    // cannot disagree: two specs that share a key would otherwise race to decide what the
    // material they share actually looks like.
    applyOpacityToMaterial(material, quantiseOpacity(spec.opacity) / 255);
    if (spec.map === undefined) {
      // Inheriting: the clone already carries the base's map and holds no reference of its
      // own, because that texture belongs to the bake.
      return null;
    }
    applyMapToMaterial(material, spec.map);
    return retainTexture(spec.map);
  }

  return {
    resolve(base: Material, spec: EditorMaterialSpec): Material {
      const key = specKey(base, spec);
      const cached = byKey.get(key);
      if (cached !== undefined) {
        cached.refs += 1;
        return cached.material;
      }

      if (byMaterial.size >= MAX_EDITOR_MATERIALS && evictCooledMaterials() === 0) {
        throw new EditorMaterialBudgetError(
          'materials',
          `Editor material budget exceeded: ${String(MAX_EDITOR_MATERIALS)} materials are all ` +
            `in use. Every one is a shader program on top of the game's ` +
            `${String(MAX_UNIQUE_MATERIALS)}; free some by reverting edits rather than ` +
            `raising the cap.`,
        );
      }

      const clone = base.clone();
      clone.name = `editor:${base.name.length > 0 ? base.name : base.type}`;
      // The clone inherits the base's `transparent` and `depthWrite`, and those are what
      // "opacity back to 1" has to restore — not `false`/`true`. Recorded before the spec
      // is written over them.
      rememberAuthoredBlendState(clone);
      const ownedMap = applySpec(clone, spec);

      const entry: MaterialEntry = { material: clone, base, key, refs: 1, ownedMap };
      byKey.set(key, entry);
      byMaterial.set(clone, entry);
      return clone;
    },

    release(material: Material): void {
      const entry = byMaterial.get(material);
      if (entry === undefined) {
        return;
      }
      // Kept cached at zero references so an undo re-resolves it without a recompile. It
      // goes when the cap needs the room, or when the registry is disposed.
      entry.refs = Math.max(0, entry.refs - 1);
    },

    owns(material: Material): boolean {
      return byMaterial.has(material);
    },

    baseOf(material: Material): Material {
      return byMaterial.get(material)?.base ?? material;
    },

    mutateExclusive(material: Material, spec: EditorMaterialSpec): boolean {
      const entry = byMaterial.get(material);
      if (entry === undefined || entry.refs > 1) {
        return false;
      }
      const nextKey = specKey(entry.base, spec);
      if (nextKey === entry.key) {
        // Same 8-bit opacity and same map — the slider moved less than the framebuffer can
        // show. Nothing to do, and reporting success keeps the caller off the resolve path.
        return true;
      }
      if (byKey.has(nextKey)) {
        // Another material already occupies that key. Mutating into it would leave two
        // objects claiming the same identity, and dedup would stop working from here on.
        return false;
      }

      releaseTexture(entry.ownedMap);
      entry.ownedMap = applySpec(material, spec);
      byKey.delete(entry.key);
      entry.key = nextKey;
      byKey.set(nextKey, entry);
      return true;
    },

    async loadTexture(url: string): Promise<Texture> {
      const cached = texturesByUrl.get(url);
      if (cached !== undefined) {
        return cached.texture;
      }
      const inFlight = pendingTextures.get(url);
      if (inFlight !== undefined) {
        return inFlight;
      }

      const request = (async (): Promise<Texture> => {
        const texture = await loaderFor()(url);
        const size = textureSizePx(texture);
        if (size === null) {
          texture.dispose();
          throw new EditorTextureRejectedError(
            url,
            `Could not read the pixel dimensions of "${url}", so the ` +
              `${String(MAX_EDITOR_TEXTURE_SIZE_PX)} px ceiling cannot be enforced on it.`,
          );
        }
        if (size.width > MAX_EDITOR_TEXTURE_SIZE_PX || size.height > MAX_EDITOR_TEXTURE_SIZE_PX) {
          texture.dispose();
          throw new EditorTextureRejectedError(
            url,
            `"${url}" is ${String(size.width)}x${String(size.height)}; Upstart's ceiling is ` +
              `${String(MAX_EDITOR_TEXTURE_SIZE_PX)} px. Resize it before dropping it in — the ` +
              `flat look does not read any better at 4K and the memory budget does not have it.`,
          );
        }

        // The classic washed-out-import bug: a colour map authored in sRGB, sampled as
        // linear, comes out pale and desaturated. Only base-colour maps get this; a mask or
        // a height map would be wrong in sRGB, and this registry only ever loads colour.
        texture.colorSpace = SRGBColorSpace;
        texture.name = url;
        texture.needsUpdate = true;

        const bytes = textureBytesOf(texture);
        if (textureEntries.size >= MAX_EDITOR_TEXTURES) {
          evictUnusedTextures();
        }
        if (textureEntries.size >= MAX_EDITOR_TEXTURES) {
          texture.dispose();
          throw new EditorMaterialBudgetError(
            'textures',
            `Editor texture budget exceeded: ${String(MAX_EDITOR_TEXTURES)} textures are all in ` +
              `use, so "${url}" cannot be loaded.`,
          );
        }
        if (textureBytesTotal() + bytes > MAX_EDITOR_TEXTURE_BYTES) {
          evictUnusedTextures();
        }
        if (textureBytesTotal() + bytes > MAX_EDITOR_TEXTURE_BYTES) {
          texture.dispose();
          throw new EditorMaterialBudgetError(
            'textureBytes',
            `Editor texture memory exceeded: "${url}" needs ${String(Math.round(bytes / 1024))} ` +
              `KiB and the ${String(Math.round(MAX_EDITOR_TEXTURE_BYTES / (1024 * 1024)))} MiB ` +
              `budget is spent.`,
          );
        }

        const entry: TextureEntry = { texture, url, bytes, refs: 0 };
        texturesByUrl.set(url, entry);
        textureEntries.set(texture, entry);
        return texture;
      })();

      pendingTextures.set(url, request);
      try {
        return await request;
      } finally {
        pendingTextures.delete(url);
      }
    },

    textureUrl(texture: Texture): string | null {
      return textureEntries.get(texture)?.url ?? null;
    },

    evictUnusedTextures,

    stats(): EditorMaterialStats {
      return Object.freeze({
        materials: byMaterial.size,
        materialsInUse: inUseCount(),
        maxMaterials: MAX_EDITOR_MATERIALS,
        textures: textureEntries.size,
        maxTextures: MAX_EDITOR_TEXTURES,
        textureBytes: textureBytesTotal(),
        maxTextureBytes: MAX_EDITOR_TEXTURE_BYTES,
      });
    },

    dispose(): void {
      for (const entry of [...byMaterial.values()]) {
        entry.material.dispose();
      }
      byMaterial.clear();
      byKey.clear();
      for (const entry of [...textureEntries.values()]) {
        entry.texture.dispose();
      }
      textureEntries.clear();
      texturesByUrl.clear();
      pendingTextures.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// The glue an edit actually goes through
// ---------------------------------------------------------------------------

export interface ApplySlotSpecResult {
  /** `false` when the slot id names nothing in this subtree. */
  readonly applied: boolean;
  /** The material the slot now uses, or `null` when nothing was applied. */
  readonly material: Material | null;
  /** `true` when the edit was written in place rather than by swapping materials. */
  readonly inPlace: boolean;
}

const NOT_APPLIED: ApplySlotSpecResult = Object.freeze({
  applied: false,
  material: null,
  inPlace: false,
});

/**
 * Put `spec` on one slot of `root`, through the registry.
 *
 * The two paths matter. If the slot already holds an editor material that nobody else is
 * using, the spec is written straight into it — no allocation, no material swap, and no
 * recompile unless the `transparent` flag crossed. That is the live-preview path a slider
 * drag runs a hundred times a second. Otherwise the registry hands out the deduplicated
 * material for the spec, the slot is repointed at it, and the previous one is released.
 *
 * Note the order: resolve before release. Reversed, an edit that lands back on the material
 * it started from would drop its last reference a moment before re-acquiring it.
 */
export function applySlotSpec(
  root: Object3D,
  slotId: MaterialSlotId,
  spec: EditorMaterialSpec,
  registry: EditorMaterialRegistry,
): ApplySlotSpecResult {
  const slot = resolveMaterialSlot(root, slotId);
  if (slot === null) {
    return NOT_APPLIED;
  }

  const current = slot.material;
  if (registry.mutateExclusive(current, spec)) {
    // The mesh may have just crossed into or out of the transparent queue, and `castShadow`
    // lives on the mesh rather than the material, so it cannot be settled by the registry.
    syncMeshShadowForTransparency(slot.mesh);
    return Object.freeze({ applied: true, material: current, inPlace: true });
  }

  const next = registry.resolve(registry.baseOf(current), spec);
  assignSlotMaterial(slot, next);
  registry.release(current);
  syncMeshShadowForTransparency(slot.mesh);
  return Object.freeze({ applied: true, material: next, inPlace: false });
}

// ---------------------------------------------------------------------------
// Persistence payload
// ---------------------------------------------------------------------------

/**
 * One slot's material override, as plain JSON-safe data.
 *
 * This is the payload a persisted material edit has to carry, and it is deliberately the
 * whole state of the slot rather than a diff: replaying `{ slotId, opacity, mapUrl }` from
 * a cold scene reproduces the slot exactly, with no dependence on what any earlier delta
 * did to it. A texture travels as its URL, never as pixels — the delta log is text in the
 * repository and must not grow by a megabyte because somebody re-skinned a wall.
 */
export interface MaterialOverride {
  readonly slotId: MaterialSlotId;
  readonly opacity: number;
  /** `null` means the slot has no base-colour map. */
  readonly mapUrl: string | null;
}

/**
 * Every editor-owned material override in a subtree, ready to be written to a delta.
 *
 * Slots still on the material the bake supplied are skipped: they are not overrides, and
 * writing them would turn every selection into a diff against itself. A slot whose map the
 * registry did not load reports `mapUrl: null` — that texture came in with the model and
 * will be there again on reload without anybody recording it.
 */
export function collectMaterialOverrides(
  root: Object3D,
  registry: EditorMaterialRegistry,
): readonly MaterialOverride[] {
  const overrides: MaterialOverride[] = [];

  for (const slot of enumerateMaterialSlots(root)) {
    const resolved = resolveMaterialSlot(root, slot.id);
    if (resolved === null || !registry.owns(resolved.material)) {
      continue;
    }
    const map = baseColorMapOf(resolved.material);
    overrides.push(
      Object.freeze({
        slotId: slot.id,
        opacity: resolved.material.opacity,
        mapUrl: map === null ? null : registry.textureUrl(map),
      }),
    );
  }

  return Object.freeze(overrides);
}

/** How a replayed override set turned out. */
export interface RestoreOverridesResult {
  /** Overrides applied to a slot that resolved. */
  readonly applied: number;
  /** Slot ids that no longer name anything in this subtree, e.g. after a re-export. */
  readonly missing: readonly MaterialSlotId[];
  /** Map URLs that would not load; their slots keep their opacity but not the texture. */
  readonly failedTextures: readonly string[];
}

/**
 * Replay a stored override set onto a freshly loaded subtree.
 *
 * Asynchronous because a map is a URL until it is decoded. Failures are collected rather
 * than thrown: one dead texture URL in a build must not stop the other forty overrides
 * from landing, and the caller needs to be able to tell the player which ones were lost.
 */
export async function restoreMaterialOverrides(
  root: Object3D,
  overrides: readonly MaterialOverride[],
  registry: EditorMaterialRegistry,
): Promise<RestoreOverridesResult> {
  const missing: MaterialSlotId[] = [];
  const failedTextures: string[] = [];
  let applied = 0;

  for (const override of overrides) {
    if (resolveMaterialSlot(root, override.slotId) === null) {
      missing.push(override.slotId);
      continue;
    }

    let map: Texture | null = null;
    if (override.mapUrl !== null) {
      try {
        map = await registry.loadTexture(override.mapUrl);
      } catch {
        failedTextures.push(override.mapUrl);
      }
    }

    // `map` is passed explicitly even when null: absent would mean "inherit the base's
    // map", which is not the same thing as a stored override that cleared it.
    if (
      applySlotSpec(root, override.slotId, { opacity: override.opacity, map }, registry).applied
    ) {
      applied += 1;
    }
  }

  return Object.freeze({
    applied,
    missing: Object.freeze(missing),
    failedTextures: Object.freeze(failedTextures),
  });
}

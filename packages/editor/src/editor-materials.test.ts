import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
  Texture,
} from 'three';
import type { Material } from 'three';
import { describe, expect, it } from 'vitest';
import type { EditorTextureLoader } from './editor-materials.js';
import {
  EditorMaterialBudgetError,
  EditorTextureRejectedError,
  MAX_EDITOR_MATERIALS,
  MAX_EDITOR_TEXTURES,
  MAX_EDITOR_TEXTURE_BYTES,
  MAX_EDITOR_TEXTURE_SIZE_PX,
  applySlotSpec,
  collectMaterialOverrides,
  createEditorMaterialRegistry,
  restoreMaterialOverrides,
} from './editor-materials.js';
import { enumerateMaterialSlots, resolveMaterialSlot } from './material-slots.js';

const geometry = new BoxGeometry(1, 1, 1);

function lambert(name: string): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.name = name;
  return material;
}

function texture(width = 8, height = 8): DataTexture {
  return new DataTexture(new Uint8Array(width * height * 4), width, height);
}

/** A one-mesh subtree with a single slot, `Wall#0`. */
function wall(material: Material): Group {
  const root = new Group();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Wall';
  root.add(mesh);
  return root;
}

/** Resolves a loader against a fixed size, so no image decoder is involved. */
function sizedLoader(width: number, height: number): EditorTextureLoader {
  return (): Promise<Texture> => Promise.resolve(texture(width, height));
}

function disposalSpy(target: Material | Texture): () => boolean {
  let disposed = false;
  target.addEventListener('dispose', () => {
    disposed = true;
  });
  return (): boolean => disposed;
}

describe('createEditorMaterialRegistry — deduplication', () => {
  it('hands the same material to two objects at the same opacity', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');

    const first = registry.resolve(base, { opacity: 0.5 });
    const second = registry.resolve(base, { opacity: 0.5 });

    expect(second).toBe(first);
    expect(registry.stats().materials).toBe(1);
  });

  it('collapses opacities that round to the same 8-bit alpha', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');

    // Two values a pixel of slider travel apart. The framebuffer stores one byte of alpha,
    // so these are the same image and must not be two shader programs.
    const first = registry.resolve(base, { opacity: 0.5 });
    const second = registry.resolve(base, { opacity: 0.5 + 1 / 1024 });

    expect(second).toBe(first);
    expect(registry.stats().materials).toBe(1);
  });

  it('separates different opacities, different bases and different maps', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');

    registry.resolve(base, { opacity: 0.5 });
    registry.resolve(base, { opacity: 0.25 });
    registry.resolve(lambert('roof'), { opacity: 0.5 });
    registry.resolve(base, { opacity: 0.5, map: texture() });

    expect(registry.stats().materials).toBe(4);
  });

  it('never mutates the base material', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');

    registry.resolve(base, { opacity: 0.2, map: texture() });

    expect(base.opacity).toBe(1);
    expect(base.transparent).toBe(false);
    expect(base.map).toBeNull();
  });

  it('reports the base a clone came from, and itself for anything else', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const clone = registry.resolve(base, { opacity: 0.5 });

    expect(registry.baseOf(clone)).toBe(base);
    expect(registry.baseOf(base)).toBe(base);
    expect(registry.owns(clone)).toBe(true);
    expect(registry.owns(base)).toBe(false);
  });

  it('derives from the original when an edited slot is edited again', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const first = registry.resolve(base, { opacity: 0.5 });
    const second = registry.resolve(registry.baseOf(first), { opacity: 0.25 });

    // Not a clone of a clone: the chain would grow a link per edit and each link would be
    // one more material nobody can free.
    expect(registry.baseOf(second)).toBe(base);
  });
});

describe('createEditorMaterialRegistry — the budget', () => {
  it('throws once every material is in use', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    for (let index = 0; index < MAX_EDITOR_MATERIALS; index += 1) {
      registry.resolve(base, { opacity: index / 255 });
    }

    expect(() => registry.resolve(base, { opacity: 200 / 255 })).toThrow(EditorMaterialBudgetError);
    expect(registry.stats().materials).toBe(MAX_EDITOR_MATERIALS);
  });

  it('evicts cooling materials to make room rather than throwing', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const held: Material[] = [];
    for (let index = 0; index < MAX_EDITOR_MATERIALS; index += 1) {
      held.push(registry.resolve(base, { opacity: index / 255 }));
    }
    const first = held[0];
    if (first === undefined) {
      throw new Error('expected a material');
    }
    const gone = disposalSpy(first);
    registry.release(first);

    expect(registry.resolve(base, { opacity: 200 / 255 })).toBeDefined();
    expect(gone()).toBe(true);
    expect(registry.stats().materials).toBe(MAX_EDITOR_MATERIALS);
  });

  it('keeps a released material cached so an undo costs no recompile', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const material = registry.resolve(base, { opacity: 0.5 });
    registry.release(material);

    expect(registry.stats().materialsInUse).toBe(0);
    expect(registry.resolve(base, { opacity: 0.5 })).toBe(material);
    expect(registry.stats().materialsInUse).toBe(1);
  });

  it('reports both budgets in the stats the overlay reads', () => {
    const registry = createEditorMaterialRegistry();
    registry.resolve(lambert('facade'), { opacity: 0.5 });

    expect(registry.stats()).toEqual({
      materials: 1,
      materialsInUse: 1,
      maxMaterials: MAX_EDITOR_MATERIALS,
      textures: 0,
      maxTextures: MAX_EDITOR_TEXTURES,
      textureBytes: 0,
      maxTextureBytes: MAX_EDITOR_TEXTURE_BYTES,
    });
  });
});

describe('createEditorMaterialRegistry — mutateExclusive', () => {
  it('rewrites an exclusively-held material in place without allocating', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const material = registry.resolve(base, { opacity: 0.5 });

    expect(registry.mutateExclusive(material, { opacity: 0.25 })).toBe(true);
    expect(material.opacity).toBe(64 / 255);
    expect(registry.stats().materials).toBe(1);
  });

  it('re-keys, so the old spec no longer resolves to the mutated material', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const material = registry.resolve(base, { opacity: 0.5 });
    registry.mutateExclusive(material, { opacity: 0.25 });

    // Without re-keying, asking for 0.5 again would return a material that is now at 0.25
    // and dedup would be silently wrong from here on.
    expect(registry.resolve(base, { opacity: 0.5 })).not.toBe(material);
  });

  it('refuses a shared material, because the other holder would change too', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const material = registry.resolve(base, { opacity: 0.5 });
    registry.resolve(base, { opacity: 0.5 });

    expect(registry.mutateExclusive(material, { opacity: 0.25 })).toBe(false);
    expect(material.opacity).toBe(128 / 255);
  });

  it('refuses a material this registry does not own', () => {
    const registry = createEditorMaterialRegistry();
    expect(registry.mutateExclusive(lambert('facade'), { opacity: 0.5 })).toBe(false);
  });

  it('refuses when the target key is already taken', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const quarter = registry.resolve(base, { opacity: 0.25 });
    registry.release(quarter);
    const half = registry.resolve(base, { opacity: 0.5 });

    expect(registry.mutateExclusive(half, { opacity: 0.25 })).toBe(false);
  });

  it('reports success without touching anything when the value did not move a byte', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const material = registry.resolve(base, { opacity: 0.5 });
    const version = material.version;

    expect(registry.mutateExclusive(material, { opacity: 0.5 + 1 / 4096 })).toBe(true);
    expect(material.version).toBe(version);
  });
});

describe('createEditorMaterialRegistry — textures', () => {
  it('sets sRGB on a colour map, which is the washed-out-import bug', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });

    const loaded = await registry.loadTexture('/content/models/brick.png');

    expect(loaded.colorSpace).toBe(SRGBColorSpace);
    expect(loaded.name).toBe('/content/models/brick.png');
  });

  it('reuses one texture for one URL', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });

    const first = await registry.loadTexture('/content/models/brick.png');
    const second = await registry.loadTexture('/content/models/brick.png');

    expect(second).toBe(first);
    expect(registry.stats().textures).toBe(1);
  });

  it('shares one decode between two concurrent requests for the same URL', async () => {
    let decodes = 0;
    const registry = createEditorMaterialRegistry({
      loadTexture: (): Promise<Texture> => {
        decodes += 1;
        return Promise.resolve(texture(64, 64));
      },
    });

    const [first, second] = await Promise.all([
      registry.loadTexture('/content/models/brick.png'),
      registry.loadTexture('/content/models/brick.png'),
    ]);

    expect(second).toBe(first);
    expect(decodes).toBe(1);
  });

  it('rejects a texture above the 1K ceiling', async () => {
    const registry = createEditorMaterialRegistry({
      loadTexture: sizedLoader(MAX_EDITOR_TEXTURE_SIZE_PX * 2, MAX_EDITOR_TEXTURE_SIZE_PX),
    });

    await expect(registry.loadTexture('/content/models/huge.png')).rejects.toThrow(
      EditorTextureRejectedError,
    );
    expect(registry.stats().textures).toBe(0);
  });

  it('accepts a texture exactly at the ceiling', async () => {
    const registry = createEditorMaterialRegistry({
      loadTexture: sizedLoader(MAX_EDITOR_TEXTURE_SIZE_PX, MAX_EDITOR_TEXTURE_SIZE_PX),
    });

    await expect(registry.loadTexture('/content/models/exact.png')).resolves.toBeDefined();
  });

  it('rejects a texture whose dimensions cannot be read, since the ceiling cannot be checked', async () => {
    const registry = createEditorMaterialRegistry({
      loadTexture: (): Promise<Texture> => Promise.resolve(new Texture()),
    });

    await expect(registry.loadTexture('/content/models/unknown.png')).rejects.toThrow(
      EditorTextureRejectedError,
    );
  });

  it('counts an unmipped texture as its RGBA bytes', async () => {
    // `DataTexture` turns mipmaps off, which is why this is 64 * 64 * 4 exactly.
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    await registry.loadTexture('/content/models/brick.png');

    expect(registry.stats().textureBytes).toBe(64 * 64 * 4);
  });

  it('adds the mip chain when the texture has one', async () => {
    const registry = createEditorMaterialRegistry({
      loadTexture: (): Promise<Texture> => {
        const map = texture(64, 64);
        map.generateMipmaps = true;
        return Promise.resolve(map);
      },
    });
    await registry.loadTexture('/content/models/brick.png');

    // A full mip chain converges on a third of the base level.
    expect(registry.stats().textureBytes).toBe(Math.round((64 * 64 * 4 * 4) / 3));
  });

  it('frees a texture only the freed material referenced', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    const map = await registry.loadTexture('/content/models/brick.png');
    const base = lambert('facade');
    const clone = registry.resolve(base, { opacity: 0.5, map });
    const gone = disposalSpy(map);

    expect(registry.evictUnusedTextures()).toBe(0);

    registry.release(clone);
    // The material is cooling but still holds its reference; only disposing it frees the
    // texture, and nothing else in the scene is pointing at it.
    expect(gone()).toBe(false);
    registry.dispose();
    expect(gone()).toBe(true);
  });

  it('never disposes a texture that came in with the model', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const baked = texture(64, 64);
    base.map = baked;
    const gone = disposalSpy(baked);

    // Inheriting the base's map: the clone points at it but takes no reference, because
    // the building the bake produced is still using it.
    registry.resolve(base, { opacity: 0.5 });
    registry.dispose();

    expect(gone()).toBe(false);
    expect(base.map).toBe(baked);
  });

  it('evicts unreferenced textures on demand', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    await registry.loadTexture('/content/models/brick.png');

    expect(registry.evictUnusedTextures()).toBe(1);
    expect(registry.stats().textures).toBe(0);
  });

  it('reports the URL a registry texture came from', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    const map = await registry.loadTexture('/content/models/brick.png');

    expect(registry.textureUrl(map)).toBe('/content/models/brick.png');
    expect(registry.textureUrl(texture())).toBeNull();
  });
});

describe('createEditorMaterialRegistry — dispose', () => {
  it('frees every material it owns and leaves the bases alone', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const clone = registry.resolve(base, { opacity: 0.5 });
    const cloneGone = disposalSpy(clone);
    const baseGone = disposalSpy(base);

    registry.dispose();

    expect(cloneGone()).toBe(true);
    expect(baseGone()).toBe(false);
    expect(registry.stats().materials).toBe(0);
  });
});

describe('applySlotSpec', () => {
  it('swaps the slot onto an editor material the first time', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const root = wall(base);

    const result = applySlotSpec(root, 'Wall#0', { opacity: 0.5 }, registry);

    expect(result.applied).toBe(true);
    expect(result.inPlace).toBe(false);
    expect(resolveMaterialSlot(root, 'Wall#0')?.material).toBe(result.material);
    expect(base.opacity).toBe(1);
  });

  it('takes the in-place path on every step after the first', () => {
    const registry = createEditorMaterialRegistry();
    const root = wall(lambert('facade'));
    applySlotSpec(root, 'Wall#0', { opacity: 0.5 }, registry);

    // A slider drag. One material for the whole gesture, not one per step.
    for (let step = 128; step > 8; step -= 1) {
      const result = applySlotSpec(root, 'Wall#0', { opacity: step / 255 }, registry);
      expect(result.inPlace).toBe(true);
    }

    expect(registry.stats().materials).toBe(1);
    expect(enumerateMaterialSlots(root)[0]?.opacity).toBe(9 / 255);
  });

  it('makes two objects at the same opacity share one material', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const first = wall(base);
    const second = wall(base);

    applySlotSpec(first, 'Wall#0', { opacity: 0.5 }, registry);
    applySlotSpec(second, 'Wall#0', { opacity: 0.5 }, registry);

    expect(resolveMaterialSlot(first, 'Wall#0')?.material).toBe(
      resolveMaterialSlot(second, 'Wall#0')?.material,
    );
    expect(registry.stats().materials).toBe(1);
  });

  it('returns the slot to a shared material once the drag ends on a taken value', () => {
    const registry = createEditorMaterialRegistry();
    const base = lambert('facade');
    const first = wall(base);
    const second = wall(base);
    applySlotSpec(first, 'Wall#0', { opacity: 0.5 }, registry);
    applySlotSpec(second, 'Wall#0', { opacity: 0.25 }, registry);

    // `second` cannot mutate into 0.5 — `first` already occupies that key — so it swaps.
    const result = applySlotSpec(second, 'Wall#0', { opacity: 0.5 }, registry);

    expect(result.inPlace).toBe(false);
    expect(result.material).toBe(resolveMaterialSlot(first, 'Wall#0')?.material);
  });

  it('reports nothing applied for a slot id that names nothing', () => {
    const registry = createEditorMaterialRegistry();
    const root = wall(lambert('facade'));

    expect(applySlotSpec(root, 'Missing#0', { opacity: 0.5 }, registry)).toEqual({
      applied: false,
      material: null,
      inPlace: false,
    });
  });

  it('leaves the material transparent-and-half and then opaque again', () => {
    const registry = createEditorMaterialRegistry();
    const root = wall(lambert('facade'));

    applySlotSpec(root, 'Wall#0', { opacity: 0.5 }, registry);
    expect(enumerateMaterialSlots(root)[0]?.transparent).toBe(true);

    applySlotSpec(root, 'Wall#0', { opacity: 1 }, registry);
    expect(enumerateMaterialSlots(root)[0]?.transparent).toBe(false);
  });
});

describe('the transparency recipe', () => {
  it('takes the mesh out of the shadow pass when a slot goes transparent', () => {
    const registry = createEditorMaterialRegistry();
    const root = wall(lambert('facade'));
    const mesh = root.children[0];
    if (mesh === undefined) {
      throw new Error('missing mesh');
    }
    mesh.castShadow = true;

    applySlotSpec(root, 'Wall#0', { opacity: 0.4 }, registry);

    const material = resolveMaterialSlot(root, 'Wall#0')?.material;
    expect(material?.transparent).toBe(true);
    expect(material?.depthWrite).toBe(false);
    expect(mesh.castShadow).toBe(false);

    applySlotSpec(root, 'Wall#0', { opacity: 1 }, registry);
    expect(mesh.castShadow).toBe(true);
  });
});

describe('collectMaterialOverrides', () => {
  it('reports nothing for a subtree the editor has not touched', () => {
    const registry = createEditorMaterialRegistry();
    expect(collectMaterialOverrides(wall(lambert('facade')), registry)).toEqual([]);
  });

  it('reports opacity and the map URL for an edited slot', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    const root = wall(lambert('facade'));
    const map = await registry.loadTexture('/content/models/brick.png');

    applySlotSpec(root, 'Wall#0', { opacity: 0.5, map }, registry);

    expect(collectMaterialOverrides(root, registry)).toEqual([
      { slotId: 'Wall#0', opacity: 128 / 255, mapUrl: '/content/models/brick.png' },
    ]);
  });

  it('does not claim a map that arrived with the model', () => {
    // The bake's own texture is not the editor's to record: it will be back on reload
    // whether or not a delta mentions it, and naming it would invent a URL that is not one.
    const registry = createEditorMaterialRegistry();
    const material = lambert('facade');
    material.map = texture(8, 8);
    const root = wall(material);

    applySlotSpec(root, 'Wall#0', { opacity: 0.5 }, registry);

    expect(collectMaterialOverrides(root, registry)).toEqual([
      { slotId: 'Wall#0', opacity: 128 / 255, mapUrl: null },
    ]);
  });
});

describe('restoreMaterialOverrides', () => {
  it('round-trips a collected override set onto a fresh subtree', async () => {
    const source = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    const authored = wall(lambert('facade'));
    const map = await source.loadTexture('/content/models/brick.png');
    applySlotSpec(authored, 'Wall#0', { opacity: 0.25, map }, source);
    const saved = collectMaterialOverrides(authored, source);

    // A cold reload: new registry, new scene, only the payload survives.
    const registry = createEditorMaterialRegistry({ loadTexture: sizedLoader(64, 64) });
    const reloaded = wall(lambert('facade'));
    const result = await restoreMaterialOverrides(reloaded, saved, registry);

    expect(result).toEqual({ applied: 1, missing: [], failedTextures: [] });
    expect(collectMaterialOverrides(reloaded, registry)).toEqual(saved);
    const restored = resolveMaterialSlot(reloaded, 'Wall#0')?.material;
    expect(restored?.opacity).toBeCloseTo(0.25, 2);
    expect(restored?.transparent).toBe(true);
    expect(restored?.depthWrite).toBe(false);
  });

  it('reports a slot that no longer exists instead of throwing', async () => {
    const registry = createEditorMaterialRegistry();
    const overrides = [{ slotId: 'Gone#0', opacity: 0.5, mapUrl: null }] as const;

    const result = await restoreMaterialOverrides(wall(lambert('facade')), overrides, registry);

    expect(result.applied).toBe(0);
    expect(result.missing).toEqual(['Gone#0']);
  });

  it('keeps applying after a texture URL fails to load', async () => {
    const registry = createEditorMaterialRegistry({
      loadTexture: (url: string): Promise<Texture> =>
        url.includes('dead') ? Promise.reject(new Error('404')) : Promise.resolve(texture(64, 64)),
    });
    const root = new Group();
    for (const name of ['Wall', 'Roof']) {
      const mesh = new Mesh(geometry, lambert(name));
      mesh.name = name;
      root.add(mesh);
    }

    const result = await restoreMaterialOverrides(
      root,
      [
        { slotId: 'Wall#0', opacity: 0.5, mapUrl: '/content/models/dead.png' },
        { slotId: 'Roof#0', opacity: 0.25, mapUrl: '/content/models/tile.png' },
      ],
      registry,
    );

    expect(result.applied).toBe(2);
    expect(result.failedTextures).toEqual(['/content/models/dead.png']);
    // The dead texture cost that slot its map, not its opacity.
    expect(resolveMaterialSlot(root, 'Wall#0')?.material.opacity).toBeCloseTo(0.5, 2);
    expect(resolveMaterialSlot(root, 'Roof#0')?.material.opacity).toBeCloseTo(0.25, 2);
  });
});

/**
 * The local material memory, tested without a browser.
 *
 * `vitest.config.ts` runs in the `node` environment, so `localStorage` is not there to be
 * reached for — which is the point of injecting {@link MaterialStorage}. The fake below is
 * the whole dependency.
 */

import { BoxGeometry, Group, Mesh, MeshLambertMaterial, Texture } from 'three';
import type { Material } from 'three';
import { describe, expect, it } from 'vitest';
import { applySlotSpec, createEditorMaterialRegistry } from './editor-materials.js';
import type { MaterialStorage } from './material-storage.js';
import {
  MATERIAL_STORAGE_KEY,
  createMaterialOverrideStore,
  isMaterialOverride,
  isPersistedMaterials,
  loadPersistedMaterials,
  savePersistedMaterials,
} from './material-storage.js';
import { resolveMaterialSlot } from './material-slots.js';

const geometry = new BoxGeometry(1, 1, 1);

function lambert(name: string): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.name = name;
  return material;
}

/** A one-mesh subtree with a single slot, `Wall#0`. */
function wall(material: Material): Group {
  const root = new Group();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Wall';
  root.add(mesh);
  return root;
}

function sizedTexture(): Promise<Texture> {
  const map = new Texture();
  map.image = { width: 64, height: 64 };
  return Promise.resolve(map);
}

interface FakeStorage extends MaterialStorage {
  readonly items: Map<string, string>;
}

function fakeStorage(initial?: string): FakeStorage {
  const items = new Map<string, string>();
  if (initial !== undefined) {
    items.set(MATERIAL_STORAGE_KEY, initial);
  }
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

describe('isMaterialOverride', () => {
  it('accepts the shape `collectMaterialOverrides` produces', () => {
    expect(isMaterialOverride({ slotId: 'Wall#0', opacity: 0.5, mapUrl: null })).toBe(true);
    expect(isMaterialOverride({ slotId: 'Wall#0', opacity: 1, mapUrl: '/a.webp' })).toBe(true);
  });

  it('refuses anything it could not replay', () => {
    expect(isMaterialOverride(null)).toBe(false);
    expect(isMaterialOverride({ slotId: '', opacity: 1, mapUrl: null })).toBe(false);
    expect(isMaterialOverride({ slotId: 'Wall#0', opacity: 2, mapUrl: null })).toBe(false);
    expect(isMaterialOverride({ slotId: 'Wall#0', opacity: Number.NaN, mapUrl: null })).toBe(false);
    expect(isMaterialOverride({ slotId: 'Wall#0', opacity: 1, mapUrl: '' })).toBe(false);
    expect(isMaterialOverride({ slotId: 'Wall#0', opacity: 1 })).toBe(false);
  });
});

describe('isPersistedMaterials', () => {
  it('requires a feature id and a well-formed override list', () => {
    expect(isPersistedMaterials({ featureId: 'osm:way/900', overrides: [] })).toBe(true);
    expect(
      isPersistedMaterials({
        featureId: 'osm:way/900',
        overrides: [{ slotId: 'Wall#0', opacity: 1, mapUrl: null }],
      }),
    ).toBe(true);
    expect(isPersistedMaterials({ featureId: '', overrides: [] })).toBe(false);
    expect(
      isPersistedMaterials({ featureId: 'osm:way/900', overrides: [{ slotId: 'Wall#0' }] }),
    ).toBe(false);
    expect(isPersistedMaterials({ featureId: 'osm:way/900' })).toBe(false);
  });
});

describe('loadPersistedMaterials', () => {
  it('round-trips what `savePersistedMaterials` wrote', () => {
    const storage = fakeStorage();
    const entries = [
      {
        featureId: 'osm:way/412',
        overrides: [{ slotId: 'Wall#0', opacity: 1, mapUrl: '/x.webp' }],
      },
    ] as const;

    savePersistedMaterials(storage, entries);

    expect(loadPersistedMaterials(storage)).toEqual(entries);
  });

  it('clears the key rather than writing an empty list', () => {
    const storage = fakeStorage('{"version":1,"entries":[]}');
    savePersistedMaterials(storage, []);
    expect(storage.items.has(MATERIAL_STORAGE_KEY)).toBe(false);
  });

  it('treats anything unreadable as nothing stored', () => {
    // Losing local skins is annoying; throwing on startup would take the editor down.
    expect(loadPersistedMaterials(fakeStorage())).toEqual([]);
    expect(loadPersistedMaterials(fakeStorage('not json'))).toEqual([]);
    expect(loadPersistedMaterials(fakeStorage('{"version":9,"entries":[]}'))).toEqual([]);
    expect(loadPersistedMaterials(fakeStorage('{"version":1,"entries":"nope"}'))).toEqual([]);
  });

  it('drops a malformed entry and keeps the rest', () => {
    const storage = fakeStorage(
      JSON.stringify({
        version: 1,
        entries: [
          { featureId: 'osm:way/902', overrides: [{ slotId: 'Wall#0', opacity: 1, mapUrl: null }] },
          { featureId: 'osm:way/903', overrides: [{ slotId: 'Wall#0', opacity: 'opaque' }] },
        ],
      }),
    );

    expect(loadPersistedMaterials(storage).map((entry) => entry.featureId)).toEqual([
      'osm:way/902',
    ]);
  });
});

describe('createMaterialOverrideStore', () => {
  it('reads what a previous session wrote', () => {
    const storage = fakeStorage(
      JSON.stringify({
        version: 1,
        entries: [
          {
            featureId: 'osm:way/900',
            overrides: [{ slotId: 'Wall#0', opacity: 1, mapUrl: '/brick.webp' }],
          },
        ],
      }),
    );

    const store = createMaterialOverrideStore({ storage });

    expect(store.overridesFor('osm:way/900')).toEqual([
      { slotId: 'Wall#0', opacity: 1, mapUrl: '/brick.webp' },
    ]);
    expect(store.overridesFor('osm:way/901')).toEqual([]);
  });

  it('writes through on remember and on forget', () => {
    const storage = fakeStorage();
    const store = createMaterialOverrideStore({ storage });

    store.remember('osm:way/900', [{ slotId: 'Wall#0', opacity: 1, mapUrl: '/brick.webp' }]);
    expect(loadPersistedMaterials(storage)).toHaveLength(1);

    store.forget('osm:way/900');
    expect(storage.items.has(MATERIAL_STORAGE_KEY)).toBe(false);
  });

  it('treats an empty override set as forgetting the feature', () => {
    // What an undo back to the bake's own materials collects, so it must not persist a
    // feature that is no longer overridden at all.
    const storage = fakeStorage();
    const store = createMaterialOverrideStore({ storage });

    store.remember('osm:way/900', [{ slotId: 'Wall#0', opacity: 0.5, mapUrl: null }]);
    store.remember('osm:way/900', []);

    expect(store.entries()).toEqual([]);
    expect(storage.items.has(MATERIAL_STORAGE_KEY)).toBe(false);
  });

  it('keeps working in memory when there is no storage', () => {
    const store = createMaterialOverrideStore();
    store.remember('osm:way/900', [{ slotId: 'Wall#0', opacity: 0.5, mapUrl: null }]);
    expect(store.entries()).toHaveLength(1);
  });

  it('reports a failed write instead of throwing into the gesture', () => {
    // The scene change has already landed by the time this runs; a quota error must not
    // surface as a failed texture assignment the player can plainly see worked.
    const messages: string[] = [];
    const storage: MaterialStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const store = createMaterialOverrideStore({
      storage,
      onDiagnostic: (message) => messages.push(message),
    });

    expect(() => {
      store.remember('osm:way/900', [{ slotId: 'Wall#0', opacity: 0.5, mapUrl: null }]);
    }).not.toThrow();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('QuotaExceededError');
  });

  it('replays a stored skin onto a cold subtree', async () => {
    const registry = createEditorMaterialRegistry({ loadTexture: sizedTexture });
    const store = createMaterialOverrideStore({
      storage: fakeStorage(
        JSON.stringify({
          version: 1,
          entries: [
            {
              featureId: 'osm:way/900',
              overrides: [
                { slotId: 'Wall#0', opacity: 0.25, mapUrl: '/content/models/generated/brick.webp' },
              ],
            },
          ],
        }),
      ),
    });
    const root = wall(lambert('facade'));

    const result = await store.restore('osm:way/900', root, registry);

    expect(result?.applied).toBe(1);
    const material = resolveMaterialSlot(root, 'Wall#0')?.material;
    expect(material?.opacity).toBeCloseTo(0.25, 2);
    expect(material !== undefined && registry.owns(material)).toBe(true);
  });

  it('answers null when a feature has nothing stored', async () => {
    const store = createMaterialOverrideStore();
    const registry = createEditorMaterialRegistry();
    await expect(
      store.restore('osm:way/900', wall(lambert('facade')), registry),
    ).resolves.toBeNull();
  });

  it('survives the whole edit-reload round trip', async () => {
    // The property the feature exists for: skin a building, drop everything but the store,
    // and get the same materials back.
    const storage = fakeStorage();
    const authoring = createEditorMaterialRegistry({ loadTexture: sizedTexture });
    const authored = wall(lambert('facade'));
    const map = await authoring.loadTexture('/content/models/generated/brick.webp');
    applySlotSpec(authored, 'Wall#0', { opacity: 0.5, map }, authoring);
    createMaterialOverrideStore({ storage }).remember('osm:way/900', [
      { slotId: 'Wall#0', opacity: 0.5, mapUrl: '/content/models/generated/brick.webp' },
    ]);

    const reloaded = createMaterialOverrideStore({ storage });
    const registry = createEditorMaterialRegistry({ loadTexture: sizedTexture });
    const scene = wall(lambert('facade'));
    const result = await reloaded.restore('osm:way/900', scene, registry);

    expect(result).toEqual({ applied: 1, missing: [], failedTextures: [] });
    expect(resolveMaterialSlot(scene, 'Wall#0')?.material.opacity).toBeCloseTo(0.5, 2);
  });

  it('reports a texture URL that no longer loads', async () => {
    const messages: string[] = [];
    const store = createMaterialOverrideStore({ onDiagnostic: (line) => messages.push(line) });
    store.remember('osm:way/900', [{ slotId: 'Wall#0', opacity: 1, mapUrl: '/gone.webp' }]);
    const registry = createEditorMaterialRegistry({
      loadTexture: () => Promise.reject(new Error('404')),
    });

    const result = await store.restore('osm:way/900', wall(lambert('facade')), registry);

    expect(result?.failedTextures).toEqual(['/gone.webp']);
    expect(messages[0]).toContain('would not load');
  });

  it('clear empties both the memory and the key', () => {
    const storage = fakeStorage();
    const store = createMaterialOverrideStore({ storage });
    store.remember('osm:way/900', [{ slotId: 'Wall#0', opacity: 1, mapUrl: null }]);

    store.clear();

    expect(store.entries()).toEqual([]);
    expect(storage.items.has(MATERIAL_STORAGE_KEY)).toBe(false);
  });
});

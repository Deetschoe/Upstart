import { describe, expect, it } from 'vitest';

import {
  basenameOf,
  buildModelCatalogue,
  createModelSource,
  dropFolderModelId,
  findCatalogueEntry,
  folderOf,
  isDropFolderListing,
  isDropFolderModel,
  isModelFormat,
  modelFileUrl,
  resolveDropFolderReference,
  resolveTextureReferences,
  truncationNotice,
  unresolvedTextureReferences,
  type DropFolderListing,
  type DropFolderModel,
  type ModelSourceResponse,
} from './model-source.js';

function model(overrides: Partial<DropFolderModel> = {}): DropFolderModel {
  return {
    path: 'props/bench.glb',
    name: 'bench',
    format: 'glb',
    bytes: 4096,
    textures: [],
    materialLibrary: null,
    ...overrides,
  };
}

function listing(overrides: Partial<DropFolderListing> = {}): DropFolderListing {
  return { models: [model()], textures: [], truncated: false, ...overrides };
}

function respondWith(body: unknown, ok = true, status = 200): ModelSourceResponse {
  return { ok, status, json: () => Promise.resolve(body) };
}

describe('isDropFolderModel', () => {
  it('accepts the shape serveModels produces', () => {
    expect(isDropFolderModel(model())).toBe(true);
    expect(
      isDropFolderModel(
        model({ materialLibrary: 'props/bench.mtl', textures: ['props/wood.png'] }),
      ),
    ).toBe(true);
  });

  it('rejects paths that could escape the drop folder or name another host', () => {
    for (const path of [
      '/etc/passwd',
      '../secrets.glb',
      'props/../../x.glb',
      'https://evil.example/x.glb',
      '//evil.example/x.glb',
      'props\\bench.glb',
      '',
    ]) {
      expect(isDropFolderModel(model({ path })), path).toBe(false);
    }
  });

  it('rejects a negative or non-finite size', () => {
    expect(isDropFolderModel(model({ bytes: -1 }))).toBe(false);
    expect(isDropFolderModel(model({ bytes: Number.NaN }))).toBe(false);
  });

  it('rejects a texture list that is not strings', () => {
    expect(isDropFolderModel({ ...model(), textures: [7] })).toBe(false);
  });
});

describe('isDropFolderListing', () => {
  it('accepts a well-formed listing and tolerates extra fields', () => {
    expect(isDropFolderListing(listing())).toBe(true);
    // The server adds a `hint` when the folder does not exist yet.
    expect(
      isDropFolderListing({ models: [], textures: [], truncated: false, hint: 'create it' }),
    ).toBe(true);
  });

  it('rejects a body that is missing the truncated flag', () => {
    expect(isDropFolderListing({ models: [], textures: [] })).toBe(false);
  });

  it('rejects a body that is not an object', () => {
    expect(isDropFolderListing(null)).toBe(false);
    expect(isDropFolderListing([])).toBe(false);
    expect(isDropFolderListing('models')).toBe(false);
  });
});

describe('paths', () => {
  it('splits a drop-folder path', () => {
    expect(folderOf('props/street/bench.glb')).toBe('props/street');
    expect(folderOf('bench.glb')).toBe('');
    expect(basenameOf('props/street/bench.glb')).toBe('bench.glb');
    expect(basenameOf('C:\\work\\maps\\wood.png')).toBe('wood.png');
  });

  it('encodes each URL segment separately so separators survive', () => {
    expect(modelFileUrl('props/caf\u00e9 bench.glb')).toBe(
      '/content/models/props/caf%C3%A9%20bench.glb',
    );
  });

  it('resolves a reference against the model folder', () => {
    expect(resolveDropFolderReference('props/street', 'wood.png')).toBe('props/street/wood.png');
    expect(resolveDropFolderReference('props/street', '../maps/wood.png')).toBe(
      'props/maps/wood.png',
    );
    expect(resolveDropFolderReference('props/street', './wood.png')).toBe('props/street/wood.png');
    expect(resolveDropFolderReference('', 'wood.png')).toBe('wood.png');
  });

  it('refuses references that were never going to name a file in the folder', () => {
    expect(resolveDropFolderReference('props', 'C:\\work\\maps\\wood.png')).toBeNull();
    expect(resolveDropFolderReference('props', 'https://example.com/wood.png')).toBeNull();
    expect(resolveDropFolderReference('props', 'data:image/png;base64,AAAA')).toBeNull();
    expect(resolveDropFolderReference('props', '/abs/wood.png')).toBeNull();
    // Climbing above the drop folder is an escape, not a resolution.
    expect(resolveDropFolderReference('props', '../../wood.png')).toBeNull();
  });
});

describe('dropFolderModelId', () => {
  it('produces a legal ModelId', () => {
    expect(dropFolderModelId('props/bench.glb')).toBe('mdl_propsbench');
  });

  it('is stable — the same path always mints the same id', () => {
    expect(dropFolderModelId('props/bench.glb')).toBe(dropFolderModelId('props/bench.glb'));
  });

  it('distinguishes the same filename in two folders', () => {
    expect(dropFolderModelId('props/tree.glb')).not.toBe(dropFolderModelId('trees/tree.glb'));
  });

  it('fits a very long path into the 32-character slug and stays unique', () => {
    const a = dropFolderModelId(`${'segment/'.repeat(8)}alpha.glb`);
    const b = dropFolderModelId(`${'segment/'.repeat(8)}beta.glb`);
    expect(a).toMatch(/^mdl_[a-z0-9]{4,32}$/);
    expect(b).toMatch(/^mdl_[a-z0-9]{4,32}$/);
    expect(a).not.toBe(b);
  });

  it('still mints an id for a name with nothing alphanumeric in it', () => {
    expect(dropFolderModelId('--/__.glb')).toMatch(/^mdl_[a-z0-9]{4,32}$/);
  });
});

describe('buildModelCatalogue', () => {
  it('groups by folder and by format, sorted by path', () => {
    const catalogue = buildModelCatalogue(
      listing({
        models: [
          model({ path: 'vehicles/van.fbx', name: 'van', format: 'fbx' }),
          model({ path: 'props/bench.glb', name: 'bench' }),
          model({ path: 'props/lamp.obj', name: 'lamp', format: 'obj' }),
        ],
      }),
    );

    expect(catalogue.entries.map((entry) => entry.model.path)).toEqual([
      'props/bench.glb',
      'props/lamp.obj',
      'vehicles/van.fbx',
    ]);
    expect(catalogue.folders.map((folder) => folder.folder)).toEqual(['props', 'vehicles']);
    expect(catalogue.byFormat.get('glb')?.length).toBe(1);
    expect(catalogue.byFormat.get('obj')?.length).toBe(1);
    expect(catalogue.byFormat.get('gltf')?.length).toBe(0);
  });

  it('reports a format it cannot load instead of dropping it silently', () => {
    const catalogue = buildModelCatalogue(
      listing({ models: [model({ path: 'props/scene.blend', format: 'blend' })] }),
    );
    expect(catalogue.entries).toHaveLength(0);
    expect(catalogue.unsupported.map((entry) => entry.path)).toEqual(['props/scene.blend']);
  });

  it('builds the content URL and the material library URL', () => {
    const catalogue = buildModelCatalogue(
      listing({
        models: [
          model({ path: 'props/lamp.obj', format: 'obj', materialLibrary: 'props/lamp.mtl' }),
        ],
      }),
    );
    const entry = catalogue.entries[0];
    expect(entry?.url).toBe('/content/models/props/lamp.obj');
    expect(entry?.materialLibraryUrl).toBe('/content/models/props/lamp.mtl');
  });

  it('flags a listing whose per-model textures are not in the texture set', () => {
    const catalogue = buildModelCatalogue(
      listing({
        models: [model({ textures: ['props/wood.png', 'props/gone.png'] })],
        textures: ['props/wood.png'],
      }),
    );
    expect(catalogue.entries[0]?.missingTextures).toEqual(['props/gone.png']);
  });

  it('finds an entry by path', () => {
    const catalogue = buildModelCatalogue(listing());
    expect(findCatalogueEntry(catalogue, 'props/bench.glb')?.model.name).toBe('bench');
    expect(findCatalogueEntry(catalogue, 'props/nope.glb')).toBeNull();
  });
});

describe('truncationNotice', () => {
  it('is null for a complete listing and a sentence for a capped one', () => {
    expect(truncationNotice(buildModelCatalogue(listing()))).toBeNull();
    const notice = truncationNotice(buildModelCatalogue(listing({ truncated: true })));
    expect(notice).toContain('content/models/');
  });
});

describe('resolveTextureReferences', () => {
  const catalogue = buildModelCatalogue(
    listing({
      models: [model({ path: 'props/bench.glb', textures: ['props/wood.png'] })],
      textures: ['props/wood.png', 'shared/metal.png'],
    }),
  );
  const entry = catalogue.entries[0];

  it('marks a reference that resolves to a file in the folder as present', () => {
    if (entry === undefined) throw new Error('fixture');
    const [resolution] = resolveTextureReferences(catalogue, entry, ['wood.png']);
    expect(resolution?.path).toBe('props/wood.png');
    expect(resolution?.present).toBe(true);
    expect(resolution?.candidates).toEqual([]);
  });

  it('offers a same-named file elsewhere when the exact path is not there', () => {
    if (entry === undefined) throw new Error('fixture');
    const [resolution] = resolveTextureReferences(catalogue, entry, ['C:\\work\\metal.png']);
    // An absolute disk path can never name a drop-folder file, so there is no path…
    expect(resolution?.path).toBeNull();
    expect(resolution?.present).toBe(false);
    // …but the file the exporter meant is sitting in the folder under the same name.
    expect(resolution?.candidates).toEqual(['shared/metal.png']);
  });

  it('reports a plausible relative reference whose file is absent', () => {
    if (entry === undefined) throw new Error('fixture');
    const [resolution] = resolveTextureReferences(catalogue, entry, ['maps/brick.png']);
    expect(resolution?.path).toBe('props/maps/brick.png');
    expect(resolution?.present).toBe(false);
    expect(resolution?.candidates).toEqual([]);
  });

  it('de-duplicates references and lists only the unresolved ones', () => {
    if (entry === undefined) throw new Error('fixture');
    const resolutions = resolveTextureReferences(catalogue, entry, [
      'wood.png',
      'wood.png',
      'maps/brick.png',
    ]);
    expect(resolutions).toHaveLength(2);
    expect(unresolvedTextureReferences(resolutions)).toEqual(['maps/brick.png']);
  });
});

describe('isModelFormat', () => {
  it('narrows the four formats the browser can load', () => {
    expect(isModelFormat('glb')).toBe(true);
    expect(isModelFormat('gltf')).toBe(true);
    expect(isModelFormat('fbx')).toBe(true);
    expect(isModelFormat('obj')).toBe(true);
    expect(isModelFormat('blend')).toBe(false);
    expect(isModelFormat(3)).toBe(false);
  });
});

describe('createModelSource', () => {
  it('fetches the index and returns a catalogue', async () => {
    const seen: string[] = [];
    const source = createModelSource({
      fetch: (url) => {
        seen.push(url);
        return Promise.resolve(respondWith(listing()));
      },
    });
    const catalogue = await source.load();
    expect(seen).toEqual(['/api/models']);
    expect(catalogue.entries).toHaveLength(1);
    expect(source.urlFor('props/bench.glb')).toBe('/content/models/props/bench.glb');
  });

  it('honours an overridden index URL', async () => {
    const seen: string[] = [];
    const source = createModelSource({
      indexUrl: 'http://localhost:5173/api/models',
      fetch: (url) => {
        seen.push(url);
        return Promise.resolve(respondWith(listing()));
      },
    });
    await source.load();
    expect(seen).toEqual(['http://localhost:5173/api/models']);
  });

  it('names the dev server when the route is not there', async () => {
    const source = createModelSource({
      fetch: () => Promise.resolve(respondWith(null, false, 404)),
    });
    await expect(source.load()).rejects.toThrow(/pnpm dev/);
  });

  it('fails loudly when the body no longer matches the contract', async () => {
    const source = createModelSource({
      fetch: () => Promise.resolve(respondWith({ models: 'lots' })),
    });
    await expect(source.load()).rejects.toThrow(/serveModels/);
  });

  it('fails loudly when the body is not JSON at all', async () => {
    const source = createModelSource({
      fetch: () =>
        Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new Error('html')) }),
    });
    await expect(source.load()).rejects.toThrow(/did not return JSON/);
  });
});

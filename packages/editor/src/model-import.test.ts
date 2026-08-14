import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  SRGBColorSpace,
  Texture,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import {
  EDITOR_IMPORT_BUDGET,
  PLAUSIBLE_MODEL_SIZE_M,
  createCanvasTextureResizer,
  createImportedMaterialLedger,
  createModelImporter,
  declaredUnitScale,
  describeImportCost,
  disposeModel,
  importBudgetBreaches,
  measureBounds,
  measureImportCost,
  normaliseImportedModel,
  type ModelLoaderPort,
} from './model-import.js';

/**
 * A non-indexed box, so `triangleCount` reports `position.count / 3` and the expected
 * triangle numbers in these tests are arithmetic rather than a guess.
 */
function boxGeometry(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): BufferGeometry {
  const corners: readonly (readonly [number, number, number])[] = [
    [minX, minY, minZ],
    [maxX, minY, minZ],
    [maxX, maxY, maxZ],
    [minX, maxY, maxZ],
    [minX, minY, maxZ],
    [maxX, maxY, minZ],
  ];
  const positions: number[] = [];
  for (const corner of corners) positions.push(...corner);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

/** A single triangle, for the cases where only the count matters. */
function triangleGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  return geometry;
}

/**
 * Stand-ins for the two browser globals the default resizer needs.
 *
 * Downscaling is on by default, so the interesting path is the one vitest's `node`
 * environment cannot reach on its own. These are the smallest surface `createDrawingSurface`
 * and `asCanvasSource` actually touch: a constructor to `instanceof` against, and a 2D
 * context with a `drawImage`.
 */
class FakeBitmap {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}

class FakeCanvas {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  getContext(id: string): { drawImage: () => void } | null {
    return id === '2d' ? { drawImage: (): void => {} } : null;
  }
}

function withCanvas(run: () => void): void {
  vi.stubGlobal('ImageBitmap', FakeBitmap);
  vi.stubGlobal('OffscreenCanvas', FakeCanvas);
  try {
    run();
  } finally {
    vi.unstubAllGlobals();
  }
}

/** A texture with an image of a known size but no pixels — nothing here uploads anything. */
function sizedTexture(width: number, height: number, name = 'map'): Texture {
  const texture = new Texture();
  texture.image = { width, height };
  texture.name = name;
  return texture;
}

describe('measureImportCost', () => {
  it('counts triangles, draw calls, materials and texture bytes', () => {
    const root = new Group();
    const map = sizedTexture(256, 256);
    const shared = new MeshLambertMaterial({ map });
    root.add(new Mesh(triangleGeometry(), shared));
    root.add(new Mesh(boxGeometry(0, 1, 0, 1, 0, 1), shared));

    const cost = measureImportCost(root);
    expect(cost.triangles).toBe(3); // 1 + 2
    expect(cost.drawCalls).toBe(2);
    expect(cost.materials).toBe(1);
    expect(cost.textures).toBe(1);
    // 256 * 256 * 4 bytes RGBA, plus a full mip chain.
    expect(cost.textureBytes).toBe(Math.ceil(256 * 256 * 4 * (4 / 3)));
    expect(cost.largestTexturePx).toBe(256);
  });

  it('charges one draw call per material slot', () => {
    const mesh = new Mesh(triangleGeometry(), [
      new MeshLambertMaterial(),
      new MeshLambertMaterial(),
      new MeshLambertMaterial(),
    ]);
    const cost = measureImportCost(mesh);
    expect(cost.drawCalls).toBe(3);
    expect(cost.materials).toBe(3);
  });

  it('ignores objects that are not meshes', () => {
    const root = new Group();
    root.add(new Object3D());
    expect(measureImportCost(root).drawCalls).toBe(0);
  });

  it('describes a cost in one line', () => {
    const cost = measureImportCost(new Mesh(triangleGeometry(), new MeshLambertMaterial()));
    expect(describeImportCost(cost)).toBe('1 tris, 1 draws, 1 materials, 0 textures (0.00 MB)');
  });
});

describe('normaliseImportedModel', () => {
  it('converts a physically-based material to flat lit and drops the maps the look does not use', () => {
    const map = sizedTexture(512, 512, 'albedo');
    const normalMap = sizedTexture(512, 512, 'normal');
    const roughnessMap = sizedTexture(512, 512, 'rough');
    const material = new MeshStandardMaterial({ map, normalMap, roughnessMap });
    material.name = 'brick';
    const normalDispose = vi.spyOn(normalMap, 'dispose');
    const roughDispose = vi.spyOn(roughnessMap, 'dispose');
    const mesh = new Mesh(triangleGeometry(), material);

    const result = normaliseImportedModel(mesh, { ground: false });

    const replaced = mesh.material;
    expect(Array.isArray(replaced)).toBe(false);
    if (Array.isArray(replaced)) throw new Error('unreachable');
    expect(replaced).toBeInstanceOf(MeshLambertMaterial);
    if (!(replaced instanceof MeshLambertMaterial)) throw new Error('unreachable');
    expect(replaced.map).toBe(map);
    expect(replaced.flatShading).toBe(true);
    // The colour map survives; the maps that only exist for PBR do not, and they are freed
    // rather than left resident behind a material nobody points at.
    expect(normalDispose).toHaveBeenCalled();
    expect(roughDispose).toHaveBeenCalled();
    expect(result.warnings.join(' ')).toContain('physically-based');
    expect(result.cost.materials).toBe(1);
    expect(result.cost.textures).toBe(1);
  });

  it('sets sRGB on the colour map it keeps', () => {
    const map = sizedTexture(64, 64);
    map.colorSpace = NoColorSpace;
    const mesh = new Mesh(triangleGeometry(), new MeshPhongMaterial({ map }));
    normaliseImportedModel(mesh, { ground: false });
    expect(map.colorSpace).toBe(SRGBColorSpace);
  });

  it('disposes the original materials it replaced', () => {
    const material = new MeshStandardMaterial();
    const dispose = vi.spyOn(material, 'dispose');
    normaliseImportedModel(new Mesh(triangleGeometry(), material), { ground: false });
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('collapses materials that produce the same pixels into one program', () => {
    const root = new Group();
    for (let index = 0; index < 5; index += 1) {
      const material = new MeshPhongMaterial({ color: 0x808080 });
      material.name = `grey_${String(index)}`;
      root.add(new Mesh(triangleGeometry(), material));
    }
    const result = normaliseImportedModel(root, { ground: false });
    expect(result.cost.materials).toBe(1);
    expect(result.cost.drawCalls).toBe(5);
  });

  it('keeps materials that differ apart', () => {
    const root = new Group();
    root.add(new Mesh(triangleGeometry(), new MeshPhongMaterial({ color: 0x808080 })));
    root.add(new Mesh(triangleGeometry(), new MeshPhongMaterial({ color: 0x112233 })));
    root.add(
      new Mesh(triangleGeometry(), new MeshPhongMaterial({ color: 0x808080, side: DoubleSide })),
    );
    expect(normaliseImportedModel(root, { ground: false }).cost.materials).toBe(3);
  });

  it('carries transparency, opacity and side across the conversion', () => {
    const source = new MeshStandardMaterial({
      color: 0x336699,
      transparent: true,
      opacity: 0.4,
      side: DoubleSide,
      alphaTest: 0.25,
    });
    source.vertexColors = true;
    const mesh = new Mesh(triangleGeometry(), source);
    normaliseImportedModel(mesh, { ground: false });

    const material = mesh.material;
    if (Array.isArray(material) || !(material instanceof MeshLambertMaterial)) {
      throw new Error('unreachable');
    }
    expect(material.color.getHex()).toBe(0x336699);
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBe(0.4);
    expect(material.side).toBe(DoubleSide);
    expect(material.alphaTest).toBe(0.25);
    expect(material.vertexColors).toBe(true);
  });

  it('defaults a colourless material to white rather than black', () => {
    // Multiplying a colour map by black is indistinguishable from a failed import.
    const bare = new MeshLambertMaterial();
    const mesh = new Mesh(triangleGeometry(), bare);
    normaliseImportedModel(mesh, { ground: false });
    const material = mesh.material;
    if (Array.isArray(material) || !(material instanceof MeshLambertMaterial)) {
      throw new Error('unreachable');
    }
    expect(material.color.getHex()).toBe(0xffffff);
  });

  it('falls back to dropping an oversized map where there is no canvas, and says so', () => {
    // vitest runs `environment: 'node'`, so this is the default path degrading, not the
    // configured one. The advice has to name the environment or it reads as a bad file.
    const map = sizedTexture(4096, 4096, 'huge');
    const dispose = vi.spyOn(map, 'dispose');
    const mesh = new Mesh(triangleGeometry(), new MeshStandardMaterial({ map }));

    const result = normaliseImportedModel(mesh, { ground: false });

    const material = mesh.material;
    if (Array.isArray(material) || !(material instanceof MeshLambertMaterial)) {
      throw new Error('unreachable');
    }
    expect(material.map).toBeNull();
    expect(dispose).toHaveBeenCalled();
    expect(result.warnings.join(' ')).toContain('1024 px ceiling');
    expect(result.warnings.join(' ')).toContain('no canvas to downscale with');
    expect(result.cost.textureBytes).toBe(0);
  });

  it('drops without blaming the environment when dropping was asked for', () => {
    const map = sizedTexture(4096, 4096, 'huge');
    const mesh = new Mesh(triangleGeometry(), new MeshStandardMaterial({ map }));

    const result = normaliseImportedModel(mesh, { ground: false, resizeTexture: null });

    const joined = result.warnings.join(' ');
    expect(joined).toContain('Dropped the texture');
    expect(joined).not.toContain('no canvas');
  });

  it('keeps an oversized texture when a resizer handles it', () => {
    const map = sizedTexture(2048, 2048, 'big');
    const mesh = new Mesh(triangleGeometry(), new MeshStandardMaterial({ map }));

    const result = normaliseImportedModel(mesh, {
      ground: false,
      resizeTexture: (texture, maxSizePx) => {
        texture.image = { width: maxSizePx, height: maxSizePx };
        return true;
      },
    });

    const material = mesh.material;
    if (Array.isArray(material) || !(material instanceof MeshLambertMaterial)) {
      throw new Error('unreachable');
    }
    expect(material.map).toBe(map);
    expect(result.cost.largestTexturePx).toBe(EDITOR_IMPORT_BUDGET.maxTextureSizePx);
    expect(result.warnings.join(' ')).toContain('Downscaled');
  });

  it('downscales an oversized map by default when a canvas exists', () => {
    withCanvas(() => {
      const map = new Texture();
      map.image = new FakeBitmap(2048, 2048);
      map.name = 'bark.png';
      const dispose = vi.spyOn(map, 'dispose');
      const material = new MeshStandardMaterial({ map });
      material.name = 'bark';
      const mesh = new Mesh(triangleGeometry(), material);

      const result = normaliseImportedModel(mesh, { ground: false });

      const converted = mesh.material;
      if (Array.isArray(converted) || !(converted instanceof MeshLambertMaterial)) {
        throw new Error('unreachable');
      }
      // Textures are the point of the feature: the map survives, at the ceiling.
      expect(converted.map).toBe(map);
      expect(dispose).not.toHaveBeenCalled();
      expect(result.cost.largestTexturePx).toBe(EDITOR_IMPORT_BUDGET.maxTextureSizePx);
      expect(result.warnings.join(' ')).toContain('Downscaled bark (2048×2048)');
    });
  });

  it('leaves a map already under the ceiling untouched', () => {
    withCanvas(() => {
      const map = new Texture();
      map.image = new FakeBitmap(512, 512);
      const mesh = new Mesh(triangleGeometry(), new MeshStandardMaterial({ map }));

      const result = normaliseImportedModel(mesh, { ground: false });

      expect(map.image).toBeInstanceOf(FakeBitmap);
      expect(result.warnings.join(' ')).not.toContain('Downscaled');
    });
  });

  it('leaves a texture whose image never loaded alone', () => {
    // Size is unknowable without an image; dropping it would punish a model for being
    // measured before its maps arrived.
    const map = new Texture();
    map.name = 'pending';
    const mesh = new Mesh(triangleGeometry(), new MeshStandardMaterial({ map }));
    normaliseImportedModel(mesh, { ground: false });
    const material = mesh.material;
    if (Array.isArray(material) || !(material instanceof MeshLambertMaterial)) {
      throw new Error('unreachable');
    }
    expect(material.map).toBe(map);
  });

  it('reports the texture references the file asked for', () => {
    const named = sizedTexture(64, 64, 'wood.png');
    const fromUrl = sizedTexture(64, 64, '');
    fromUrl.image = { width: 64, height: 64, src: 'C:\\work\\maps\\metal.png' };
    const root = new Group();
    root.add(new Mesh(triangleGeometry(), new MeshPhongMaterial({ map: named })));
    root.add(new Mesh(triangleGeometry(), new MeshPhongMaterial({ map: fromUrl })));

    const result = normaliseImportedModel(root, { ground: false });
    expect(result.referencedTextures).toEqual(['C:\\work\\maps\\metal.png', 'wood.png']);
  });

  it('grounds the model so placement sits it on the terrain, not half-buried', () => {
    const mesh = new Mesh(boxGeometry(4, 6, 2, 5, -3, -1), new MeshLambertMaterial());
    const result = normaliseImportedModel(mesh);

    expect(result.bounds.min.y).toBeCloseTo(0, 6);
    expect(result.bounds.centre.x).toBeCloseTo(0, 6);
    expect(result.bounds.centre.z).toBeCloseTo(0, 6);
    expect(result.bounds.size.y).toBeCloseTo(3, 6);
    expect(result.groundOffset).toEqual({ x: -5, y: -2, z: 2 });
  });

  it('leaves the model where it was when grounding is off', () => {
    const mesh = new Mesh(boxGeometry(4, 6, 2, 5, -3, -1), new MeshLambertMaterial());
    const result = normaliseImportedModel(mesh, { ground: false });
    expect(result.bounds.min.y).toBeCloseTo(2, 6);
    expect(result.groundOffset).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('survives a graph with no geometry in it at all', () => {
    const result = normaliseImportedModel(new Group());
    expect(result.bounds.size).toEqual({ x: 0, y: 0, z: 0 });
    expect(result.cost.triangles).toBe(0);
    expect(result.groundOffset).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('scales a centimetre FBX into metres from the factor the file declared', () => {
    // What Blender and Maya both write: coordinates in centimetres, UnitScaleFactor 1.
    const mesh = new Mesh(boxGeometry(-50, 50, 0, 180, -50, 50), new MeshLambertMaterial());
    mesh.userData['unitScaleFactor'] = 1;

    const result = normaliseImportedModel(mesh);

    expect(result.unitScale).toBeCloseTo(0.01, 6);
    expect(result.bounds.size.y).toBeCloseTo(1.8, 6);
    expect(result.warnings.join(' ')).toContain('declared its own unit');
  });

  it('leaves a file that declared metres alone', () => {
    const mesh = new Mesh(boxGeometry(-0.5, 0.5, 0, 1.8, -0.5, 0.5), new MeshLambertMaterial());
    mesh.userData['unitScaleFactor'] = 100;

    const result = normaliseImportedModel(mesh);

    expect(result.unitScale).toBe(1);
    expect(result.bounds.size.y).toBeCloseTo(1.8, 6);
    expect(result.warnings).toEqual([]);
  });

  it('imports glTF and OBJ as authored, since neither declares a unit', () => {
    const mesh = new Mesh(boxGeometry(-0.5, 0.5, 0, 1.8, -0.5, 0.5), new MeshLambertMaterial());
    const result = normaliseImportedModel(mesh);
    expect(result.unitScale).toBe(1);
    expect(result.bounds.size.y).toBeCloseTo(1.8, 6);
  });

  it('lets the caller override a factor the exporter got wrong, without a warning', () => {
    const mesh = new Mesh(boxGeometry(-50, 50, 0, 180, -50, 50), new MeshLambertMaterial());
    mesh.userData['unitScaleFactor'] = 1;

    const result = normaliseImportedModel(mesh, { unitScale: 1 });

    expect(result.unitScale).toBe(1);
    expect(result.bounds.size.y).toBeCloseTo(180, 6);
    expect(result.warnings.join(' ')).not.toContain('declared its own unit');
  });

  it('rejects a unit scale that would make the model vanish', () => {
    const mesh = new Mesh(triangleGeometry(), new MeshLambertMaterial());
    expect(() => normaliseImportedModel(mesh, { unitScale: 0 })).toThrow(RangeError);
    expect(() => normaliseImportedModel(mesh, { unitScale: Number.NaN })).toThrow(RangeError);
  });

  it('grounds using the scaled bounds, not the authored ones', () => {
    const mesh = new Mesh(boxGeometry(-50, 50, 40, 220, -50, 50), new MeshLambertMaterial());
    mesh.userData['unitScaleFactor'] = 1;

    const result = normaliseImportedModel(mesh);

    expect(result.bounds.min.y).toBeCloseTo(0, 6);
    expect(result.bounds.size.y).toBeCloseTo(1.8, 6);
  });

  it('names the suspicion when a model is implausibly large rather than shrinking it', () => {
    // No declared unit and 900 m tall: a guess here would shrink a real skyscraper.
    const mesh = new Mesh(boxGeometry(-10, 10, 0, 900, -10, 10), new MeshLambertMaterial());
    const result = normaliseImportedModel(mesh);

    expect(result.unitScale).toBe(1);
    expect(result.bounds.size.y).toBeCloseTo(900, 6);
    expect(result.warnings.join(' ')).toContain('probably not metres');
  });

  it('names the suspicion when a model is implausibly small', () => {
    const mesh = new Mesh(
      boxGeometry(-0.001, 0.001, 0, 0.002, -0.001, 0.001),
      new MeshLambertMaterial(),
    );
    expect(normaliseImportedModel(mesh).warnings.join(' ')).toContain('probably not metres');
  });

  it('says nothing about the size of a model that lands in the plausible range', () => {
    const mesh = new Mesh(boxGeometry(-0.5, 0.5, 0, 1.8, -0.5, 0.5), new MeshLambertMaterial());
    expect(normaliseImportedModel(mesh).warnings.join(' ')).not.toContain('probably not metres');
  });

  it('warns when the model breaks the editor import budget', () => {
    const root = new Group();
    for (let index = 0; index <= EDITOR_IMPORT_BUDGET.maxDrawCalls; index += 1) {
      const material = new MeshPhongMaterial({ color: index });
      root.add(new Mesh(triangleGeometry(), material));
    }
    const result = normaliseImportedModel(root, { ground: false });
    expect(result.warnings.join(' ')).toContain('Over the editor import budget');
  });
});

describe('createCanvasTextureResizer', () => {
  it('redraws the image at the ceiling, preserving aspect ratio', () => {
    withCanvas(() => {
      const texture = new Texture();
      texture.image = new FakeBitmap(4096, 2048);
      const version = texture.version;

      expect(createCanvasTextureResizer()(texture, 1024)).toBe(true);

      const image: unknown = texture.image;
      if (!(image instanceof FakeCanvas)) throw new Error('unreachable');
      expect(image.width).toBe(1024);
      expect(image.height).toBe(512);
      // `needsUpdate` is a write-only setter in three; the version bump is what it does.
      expect(texture.version).toBeGreaterThan(version);
    });
  });

  it('preserves colorSpace across the swap', () => {
    // The washed-out-import bug, and now on by default: an sRGB base map that comes back
    // linear is wrong in a way that looks like bad art rather than like a bug.
    withCanvas(() => {
      const texture = new Texture();
      texture.image = new FakeBitmap(2048, 2048);
      texture.colorSpace = SRGBColorSpace;

      expect(createCanvasTextureResizer()(texture, 1024)).toBe(true);
      expect(texture.colorSpace).toBe(SRGBColorSpace);
    });
  });

  it('leaves a linear map linear', () => {
    withCanvas(() => {
      const texture = new Texture();
      texture.image = new FakeBitmap(2048, 2048);
      texture.colorSpace = NoColorSpace;

      expect(createCanvasTextureResizer()(texture, 1024)).toBe(true);
      expect(texture.colorSpace).toBe(NoColorSpace);
    });
  });

  it('reports failure rather than throwing where there is nothing to draw on', () => {
    const texture = new Texture();
    texture.image = { width: 2048, height: 2048 };
    expect(createCanvasTextureResizer()(texture, 1024)).toBe(false);
  });

  it('reports failure for an image type it cannot draw', () => {
    withCanvas(() => {
      const texture = new Texture();
      texture.image = { width: 2048, height: 2048 };
      expect(createCanvasTextureResizer()(texture, 1024)).toBe(false);
      expect(texture.image).toEqual({ width: 2048, height: 2048 });
    });
  });
});

describe('declaredUnitScale', () => {
  it('converts the FBX factor into metres per unit', () => {
    const root = new Group();
    root.userData['unitScaleFactor'] = 2.54; // inches
    expect(declaredUnitScale(root)).toBeCloseTo(0.0254, 6);
  });

  it('is 1 for a graph that declared nothing', () => {
    expect(declaredUnitScale(new Group())).toBe(1);
  });

  it('ignores a factor that is not a usable number', () => {
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '100', null]) {
      const root = new Group();
      root.userData['unitScaleFactor'] = value;
      expect(declaredUnitScale(root)).toBe(1);
    }
  });

  it('brackets a range that holds both a doorknob and a skyscraper', () => {
    expect(PLAUSIBLE_MODEL_SIZE_M.min).toBeLessThan(0.05);
    expect(PLAUSIBLE_MODEL_SIZE_M.max).toBeGreaterThan(326);
  });
});

describe('measureBounds', () => {
  it('reports the box, its size and its centre', () => {
    const bounds = measureBounds(
      new Mesh(boxGeometry(-2, 2, 0, 6, -1, 1), new MeshLambertMaterial()),
    );
    expect(bounds.min).toEqual({ x: -2, y: 0, z: -1 });
    expect(bounds.max).toEqual({ x: 2, y: 6, z: 1 });
    expect(bounds.size).toEqual({ x: 4, y: 6, z: 2 });
    expect(bounds.centre).toEqual({ x: 0, y: 3, z: 0 });
  });
});

describe('importBudgetBreaches', () => {
  it('is empty for a model that fits', () => {
    expect(
      importBudgetBreaches({
        triangles: 100,
        drawCalls: 2,
        materials: 2,
        textures: 1,
        textureBytes: 1024,
        largestTexturePx: 512,
      }),
    ).toEqual([]);
  });

  it('names every line that was broken', () => {
    const breaches = importBudgetBreaches({
      triangles: EDITOR_IMPORT_BUDGET.maxTriangles + 1,
      drawCalls: EDITOR_IMPORT_BUDGET.maxDrawCalls + 1,
      materials: 1,
      textures: 0,
      textureBytes: 0,
      largestTexturePx: 0,
    });
    expect(breaches.map((breach) => breach.measure)).toEqual(['triangles', 'draw calls']);
  });
});

describe('createImportedMaterialLedger', () => {
  it('tracks the session total separately from the engine registry', () => {
    const ledger = createImportedMaterialLedger(4);
    ledger.record('a.glb', 2);
    ledger.record('b.fbx', 1);
    expect(ledger.total).toBe(3);
    expect(ledger.describe()).toBe('3 / 4');
    expect(ledger.overBudget).toBe(false);

    ledger.record('c.obj', 3);
    expect(ledger.overBudget).toBe(true);

    ledger.release('c.obj');
    expect(ledger.total).toBe(3);
    expect(ledger.overBudget).toBe(false);
  });

  it('replaces rather than accumulates when the same model is re-imported', () => {
    const ledger = createImportedMaterialLedger();
    ledger.record('a.glb', 5);
    ledger.record('a.glb', 2);
    expect(ledger.total).toBe(2);
  });
});

describe('createModelImporter', () => {
  const loaderFor = (root: Object3D): ModelLoaderPort => ({ load: () => Promise.resolve(root) });

  it('normalises whatever the loader produced and reports the cost', async () => {
    const mesh = new Mesh(boxGeometry(0, 2, 3, 5, 0, 2), new MeshStandardMaterial());
    const importer = createModelImporter(loaderFor(mesh));

    const imported = await importer.load({
      format: 'glb',
      url: '/content/models/props/bench.glb',
      materialLibraryUrl: null,
    });

    expect(imported.object).toBe(mesh);
    expect(imported.cost.triangles).toBe(2);
    expect(imported.overBudget).toBe(false);
    expect(imported.bounds.min.y).toBeCloseTo(0, 6);
    const material = mesh.material;
    expect(Array.isArray(material) ? material[0] : material).toBeInstanceOf(MeshLambertMaterial);
  });

  it('reports the unit scale it applied, so the inspector can show it', async () => {
    const mesh = new Mesh(boxGeometry(-50, 50, 0, 180, -50, 50), new MeshLambertMaterial());
    mesh.userData['unitScaleFactor'] = 1;
    const importer = createModelImporter(loaderFor(mesh));

    const imported = await importer.load({
      format: 'fbx',
      url: '/content/models/props/chair.fbx',
      materialLibraryUrl: null,
    });

    expect(imported.unitScale).toBeCloseTo(0.01, 6);
    expect(imported.bounds.size.y).toBeCloseTo(1.8, 6);
  });

  it('passes the format and the material library through to the port', async () => {
    const load = vi.fn(() => Promise.resolve<Object3D>(new Group()));
    const importer = createModelImporter({ load });
    await importer.load({
      format: 'obj',
      url: '/content/models/props/lamp.obj',
      materialLibraryUrl: '/content/models/props/lamp.mtl',
    });
    expect(load).toHaveBeenCalledWith({
      format: 'obj',
      url: '/content/models/props/lamp.obj',
      materialLibraryUrl: '/content/models/props/lamp.mtl',
    });
  });

  it('names the URL when the loader fails', async () => {
    const importer = createModelImporter({ load: () => Promise.reject(new Error('bad magic')) });
    await expect(
      importer.load({ format: 'fbx', url: '/content/models/x.fbx', materialLibraryUrl: null }),
    ).rejects.toThrow(/\/content\/models\/x\.fbx.*bad magic/);
  });

  it('flags a model that breaks the budget instead of refusing it', async () => {
    const geometry = new BufferGeometry();
    const triangles = EDITOR_IMPORT_BUDGET.maxTriangles + 1;
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(new Float32Array(triangles * 9), 3),
    );
    const importer = createModelImporter(loaderFor(new Mesh(geometry, new MeshLambertMaterial())));

    const imported = await importer.load({
      format: 'glb',
      url: '/content/models/heavy.glb',
      materialLibraryUrl: null,
    });
    expect(imported.overBudget).toBe(true);
    expect(imported.breaches.map((breach) => breach.measure)).toEqual(['triangles']);
  });

  it('frees geometries, materials and textures once, on dispose', async () => {
    const geometry = triangleGeometry();
    const map = sizedTexture(128, 128);
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ map }));
    const geometryDispose = vi.spyOn(geometry, 'dispose');
    const textureDispose = vi.spyOn(map, 'dispose');

    const imported = await createModelImporter(loaderFor(mesh)).load({
      format: 'glb',
      url: '/content/models/x.glb',
      materialLibraryUrl: null,
    });
    imported.dispose();
    imported.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
  });
});

describe('disposeModel', () => {
  it('detaches the root from its parent so nothing keeps it alive', () => {
    const parent = new Group();
    const mesh = new Mesh(triangleGeometry(), new MeshLambertMaterial());
    parent.add(mesh);
    disposeModel(mesh);
    expect(parent.children).toEqual([]);
  });
});

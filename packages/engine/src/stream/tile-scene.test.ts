import {
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  TILE_SCHEMA_VERSION,
  modelId,
  tileIdFromCoord,
  type SourceFeatureId,
  type TileCoord,
  type TileInstanceSet,
  type TileLodEntry,
  type TileLodRing,
  type TileManifest,
} from '@grandfun/shared';
import { Scene } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import type { TileGeometryPayload, TileMeshPart } from './tile-decode.js';
import { createTileModelLibrary } from './tile-models.js';
import { TileSceneError, buildTileScene, tileSceneOrigin } from './tile-scene.js';

const TREE = modelId('streettree');

function part(overrides: Partial<TileMeshPart> = {}): TileMeshPart {
  return {
    name: 'part',
    featureId: null,
    position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
    color: null,
    index: new Uint16Array([0, 1, 2]),
    triangles: 1,
    ...overrides,
  };
}

function payloadOf(
  merged: readonly TileMeshPart[],
  batched: readonly TileMeshPart[],
): TileGeometryPayload {
  return { merged, batched, triangles: merged.length + batched.length, skipped: [] };
}

function lod(ring: TileLodRing, hasProps: boolean): TileLodEntry {
  return {
    ring,
    geometry: {
      uri: `tiles/x/lod${String(ring)}.glb`,
      byteLength: 1024,
      sha256: 'a'.repeat(64),
      format: 'glb',
      compression: 'none',
      triangleCount: 1,
      drawCallEstimate: 1,
      materialCount: 1,
    },
    hasCollision: ring === 0,
    hasProps,
  };
}

interface ManifestOverrides {
  readonly coord?: TileCoord;
  readonly originY?: number;
  readonly originX?: number;
  readonly originZ?: number;
  readonly lods?: readonly TileLodEntry[];
  readonly instanceSets?: readonly TileInstanceSet[];
}

/** `sf_m002_p007` in miniature: coord (-2, 7), origin (-500, y, 1750). */
function manifestOf(overrides: ManifestOverrides = {}): TileManifest {
  const coord = overrides.coord ?? { x: -2, z: 7 };
  return {
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: '0.1.0',
    tileId: tileIdFromCoord(coord),
    coord,
    tileSizeM: 250,
    originLocal: {
      x: overrides.originX ?? coord.x * 250,
      y: overrides.originY ?? 0,
      z: overrides.originZ ?? coord.z * 250,
    },
    bounds: { minX: -500, maxX: -250, minZ: 1750, maxZ: 2000, minY: 0, maxY: 30 },
    neighborhood: 'Mission',
    bakeRevision: 1,
    bakedAt: '2026-08-08T19:07:47.754Z',
    lods: overrides.lods ?? [lod(0, true), lod(1, false)],
    atlas: null,
    instanceSets: overrides.instanceSets ?? [],
    featureIdEncoding: 'gltf-node-extras',
    budget: {
      triangleCount: 1,
      drawCallEstimate: 1,
      materialCount: 1,
      textureByteLength: 0,
      totalByteLength: 1024,
    },
    dataSources: [],
  };
}

function binaryTrees(count: number, uri = 'tiles/x/props-mdl_streettree.bin'): TileInstanceSet {
  return {
    kind: 'binary',
    modelId: TREE,
    count,
    layout: 'f32-xyz-yaw-scale',
    asset: {
      uri,
      byteLength: count * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
      sha256: 'b'.repeat(64),
    },
  };
}

/** Absolute local-frame metres, as the bake writes them: inside the tile's own span. */
function treeBuffer(positions: readonly (readonly [number, number, number])[]): ArrayBuffer {
  const bytes = new ArrayBuffer(positions.length * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
  const view = new DataView(bytes);
  positions.forEach(([x, y, z], index) => {
    const offset = index * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES;
    view.setFloat32(offset, x, true);
    view.setFloat32(offset + 4, y, true);
    view.setFloat32(offset + 8, z, true);
    view.setFloat32(offset + 12, 0, true);
    view.setFloat32(offset + 16, 1, true);
  });
  return bytes;
}

interface Harness {
  readonly scene: Scene;
  readonly budget: SceneBudget;
  readonly build: (options: {
    readonly manifest?: TileManifest;
    readonly ring?: TileLodRing;
    readonly payload?: TileGeometryPayload;
    readonly instanceBuffers?: ReadonlyMap<string, ArrayBuffer>;
  }) => ReturnType<typeof buildTileScene>;
  dispose(): void;
}

let harnesses: Harness[] = [];

function harness(): Harness {
  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const materials = createMaterialRegistry();
  const models = createTileModelLibrary();
  const created: Harness = {
    scene,
    budget,
    build(options) {
      return buildTileScene({
        manifest: options.manifest ?? manifestOf(),
        ring: options.ring ?? 0,
        payload: options.payload ?? payloadOf([part()], []),
        ...(options.instanceBuffers === undefined
          ? {}
          : { instanceBuffers: options.instanceBuffers }),
        models,
        materials,
        budget,
      });
    },
    dispose(): void {
      budget.dispose();
      materials.dispose();
      models.dispose();
    },
  };
  harnesses.push(created);
  return created;
}

afterEach(() => {
  for (const created of harnesses) {
    created.dispose();
  }
  harnesses = [];
});

describe('tileSceneOrigin', () => {
  it('derives x and z from the grid and takes y from the bake', () => {
    // The grid is welded to the tile id by `isTileManifest`; `originLocal` is a free field.
    // Height is the exception — the grid is flat and says nothing about terrain.
    expect(tileSceneOrigin(manifestOf({ originY: 12.07 }))).toEqual({
      x: -500,
      y: 12.07,
      z: 1750,
    });
  });

  it('throws when the manifest origin disagrees with its own coordinate', () => {
    // A 250 m placement error is a neighbourhood one block east of where the streamer
    // thinks it is, and nothing downstream would ever notice.
    expect(() => tileSceneOrigin(manifestOf({ originX: -250 }))).toThrow(TileSceneError);
    expect(() => tileSceneOrigin(manifestOf({ originZ: 0 }))).toThrow(/is not tile \(-2, 7\)/);
  });

  it('respects a non-default tile size', () => {
    const manifest: TileManifest = { ...manifestOf({ coord: { x: 3, z: 1 } }), tileSizeM: 250 };
    expect(tileSceneOrigin(manifest)).toEqual({ x: 750, y: 0, z: 250 });
  });
});

describe('buildTileScene', () => {
  it('places the tile at the origin the manifest describes', () => {
    const test = harness();
    const built = test.build({ manifest: manifestOf({ originY: 12 }) });

    expect(built.originLocal).toEqual({ x: -500, y: 12, z: 1750 });
    expect(built.objects[0]?.position.toArray()).toEqual([-500, 12, 1750]);
  });

  it('reports what the tile costs in the shape residency records it', () => {
    const test = harness();
    const built = test.build({
      payload: payloadOf(
        [part()],
        [
          part({ featureId: 'osm:way/1' as SourceFeatureId }),
          part({ featureId: 'osm:way/2' as SourceFeatureId }),
        ],
      ),
    });

    expect(built.cost).toEqual({ triangles: 3, drawCalls: 2, buildings: 2, props: 0 });
  });

  it('expands binary instance sets and rebases them onto the tile origin', () => {
    const test = harness();
    const built = test.build({
      manifest: manifestOf({ instanceSets: [binaryTrees(2)] }),
      instanceBuffers: new Map([
        [
          'tiles/x/props-mdl_streettree.bin',
          treeBuffer([
            [-490, 5, 1760],
            [-300, 6, 1900],
          ]),
        ],
      ]),
    });

    expect(built.cost.props).toBe(2);
    // 54 triangles a tree, on top of the merged part's one.
    expect(built.cost.triangles).toBe(1 + 54 * 2);
    expect(built.missingModels).toEqual([]);
  });

  it('drops props at ring 1 even when the manifest lists them', () => {
    // A tile 1.2 km away would spend the same 3,248 triangles on foliage two pixels across.
    const test = harness();
    const built = test.build({
      ring: 1,
      manifest: manifestOf({ instanceSets: [binaryTrees(2)] }),
      instanceBuffers: new Map([
        [
          'tiles/x/props-mdl_streettree.bin',
          treeBuffer([
            [-490, 5, 1760],
            [-300, 6, 1900],
          ]),
        ],
      ]),
    });

    expect(built.cost.props).toBe(0);
    expect(built.cost.drawCalls).toBe(1);
  });

  it('reports a prop this build has no model for instead of failing the tile', () => {
    // A bake may name props whose art ships later. A missing bench is not a reason to drop
    // the block it stands on.
    const test = harness();
    const bench: TileInstanceSet = {
      kind: 'inline',
      modelId: modelId('parkbench'),
      count: 1,
      placements: [{ position: { x: -490, y: 0, z: 1760 }, yawRad: 0, scale: 1 }],
    };
    const built = test.build({ manifest: manifestOf({ instanceSets: [bench] }) });

    expect(built.missingModels).toEqual([modelId('parkbench')]);
    expect(built.cost.props).toBe(0);
    expect(built.cost.drawCalls).toBe(1);
  });

  it('rejects a ring the manifest does not carry', () => {
    const test = harness();

    expect(() => test.build({ ring: 2 })).toThrow(TileSceneError);
    expect(() => test.build({ ring: 2 })).toThrow(/no LOD ring 2/);
  });

  it('keeps both LODs of one tile declarable at the same time', () => {
    // A tile crossing a ring boundary is built at its new LOD before the old one is
    // evicted, so their element ids must not collide — otherwise the first LOD change
    // throws out of `SceneBudget.declare` rather than merely flickering.
    const test = harness();
    const ring0 = test.build({ ring: 0 });

    expect(() => test.build({ ring: 1 })).not.toThrow();
    ring0.dispose();
  });

  it('removes everything it declared on dispose', () => {
    const test = harness();
    const built = test.build({
      manifest: manifestOf({ instanceSets: [binaryTrees(1)] }),
      payload: payloadOf([part()], [part({ featureId: 'osm:way/1' as SourceFeatureId })]),
      instanceBuffers: new Map([
        ['tiles/x/props-mdl_streettree.bin', treeBuffer([[-490, 5, 1760]])],
      ]),
    });
    expect(test.scene.children).toHaveLength(3);

    built.dispose();

    expect(test.scene.children).toEqual([]);
    expect(test.budget.totals()).toMatchObject({ triangles: 0, drawCalls: 0 });
  });
});

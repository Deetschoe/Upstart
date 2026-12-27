import {
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  TILE_SCHEMA_VERSION,
  TILE_SIZE_M,
  modelId,
  tileIdFromCoord,
  type SourceFeatureId,
  type TileCoord,
  type TileId,
  type TileLodEntry,
  type TileLodRing,
  type TileManifest,
  type TileSetEntry,
  type TileSetManifest,
} from '@grandfun/shared';
import { BatchedMesh, InstancedMesh, Scene } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import type { TileGeometryPayload, TileMeshPart } from './tile-decode.js';
import type { TileDecoder } from './tile-decoder.js';
import { createTileLoader, pickLod, type TileLoader, type TileViewpoint } from './tile-loader.js';
import type { TileSource } from './tile-source.js';

// ---------------------------------------------------------------------------
// A bake with no bytes in it
// ---------------------------------------------------------------------------
//
// The loader's job is policy — which tiles, in what order, how many at once, when they go
// away — and none of that needs real geometry. Driving it with a source that hands back
// canned manifests and a decoder that hands back a canned payload makes every one of those
// decisions observable and deterministic, which no amount of loading real GLBs would.
// `tile-decode.test.ts` is where the real bake is read.

const TREE = modelId('streettree');
const PROPS_URI = 'props.bin';

/** The 3×3 block this file streams: coords (0,0) through (2,2), 250 m apart. */
const COORDS: readonly TileCoord[] = [0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => ({ x, z })));

/** The centre of tile `coord`, which is what distance and priority are measured to. */
function centreOf(coord: TileCoord): TileViewpoint {
  return {
    x: coord.x * TILE_SIZE_M + TILE_SIZE_M / 2,
    z: coord.z * TILE_SIZE_M + TILE_SIZE_M / 2,
    forwardX: 0,
    forwardZ: 1,
  };
}

function lod(ring: TileLodRing, hasProps: boolean): TileLodEntry {
  return {
    ring,
    geometry: {
      uri: `lod${String(ring)}.glb`,
      byteLength: 1024,
      sha256: 'a'.repeat(64),
      format: 'glb',
      compression: 'none',
      triangleCount: 3,
      drawCallEstimate: 2,
      materialCount: 1,
    },
    hasCollision: ring === 0,
    hasProps,
  };
}

function manifestOf(coord: TileCoord, lods: readonly TileLodEntry[]): TileManifest {
  return {
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: '0.1.0',
    tileId: tileIdFromCoord(coord),
    coord,
    tileSizeM: TILE_SIZE_M,
    originLocal: { x: coord.x * TILE_SIZE_M, y: 0, z: coord.z * TILE_SIZE_M },
    bounds: {
      minX: coord.x * TILE_SIZE_M,
      maxX: (coord.x + 1) * TILE_SIZE_M,
      minZ: coord.z * TILE_SIZE_M,
      maxZ: (coord.z + 1) * TILE_SIZE_M,
      minY: 0,
      maxY: 20,
    },
    neighborhood: 'Mission',
    bakeRevision: 1,
    bakedAt: '2026-08-08T19:07:47.754Z',
    lods,
    atlas: null,
    instanceSets: [
      {
        kind: 'binary',
        modelId: TREE,
        count: 2,
        layout: 'f32-xyz-yaw-scale',
        asset: {
          uri: PROPS_URI,
          byteLength: 2 * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
          sha256: 'b'.repeat(64),
        },
      },
    ],
    featureIdEncoding: 'gltf-node-extras',
    budget: {
      triangleCount: 3,
      drawCallEstimate: 2,
      materialCount: 1,
      textureByteLength: 0,
      totalByteLength: 2048,
    },
    dataSources: [],
  };
}

interface GeometryRequest {
  readonly tileId: TileId;
  readonly ring: TileLodRing;
  settle(): void;
}

interface FakeSource extends TileSource {
  /** Every `fetchGeometry` call, in the order the streamer made it. */
  readonly geometry: GeometryRequest[];
  readonly instances: TileId[];
  abortCount: number;
  /** Settles every outstanding gated request. No-op unless `gated`. */
  settleAll(): void;
}

interface FakeSourceOptions {
  /** Hold `fetchGeometry` open so the test can observe how many run at once. */
  readonly gated?: boolean;
  /** Tiles whose geometry 404s. */
  readonly missing?: ReadonlySet<string>;
  /** Tiles that declare only ring 0, to exercise the LOD fallback. */
  readonly ring0Only?: ReadonlySet<string>;
  readonly indexFails?: boolean;
}

function createFakeSource(options: FakeSourceOptions = {}): FakeSource {
  const geometry: GeometryRequest[] = [];
  const instances: TileId[] = [];
  const gates: (() => void)[] = [];

  const entries: readonly TileSetEntry[] = COORDS.map((coord) => ({
    tileId: tileIdFromCoord(coord),
    coord,
    manifestUri: `tiles/${tileIdFromCoord(coord)}/manifest.json`,
    lodRings: [0, 1],
    byteLength: 2048,
  }));

  const index: TileSetManifest = {
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: '0.1.0',
    name: 'test',
    origin: { latitudeDeg: 37.7793, longitudeDeg: -122.4193, ellipsoidHeightM: 0 },
    tileSizeM: TILE_SIZE_M,
    bakeRevision: 1,
    bakedAt: '2026-08-08T19:07:47.754Z',
    baseUri: 'https://example.test/bake/',
    tiles: entries,
  };

  const source: FakeSource = {
    geometry,
    instances,
    abortCount: 0,

    loadIndex(): Promise<TileSetManifest> {
      return options.indexFails === true
        ? Promise.reject(new Error('index 500'))
        : Promise.resolve(index);
    },

    entry(tileId: TileId): Promise<TileSetEntry | null> {
      return Promise.resolve(entries.find((row) => row.tileId === tileId) ?? null);
    },

    loadManifest(tileId: TileId): Promise<TileManifest> {
      const coord = COORDS.find((candidate) => tileIdFromCoord(candidate) === tileId);
      if (coord === undefined) {
        return Promise.reject(new Error(`no such tile ${tileId}`));
      }
      const lods =
        options.ring0Only?.has(tileId) === true ? [lod(0, true)] : [lod(0, true), lod(1, false)];
      return Promise.resolve(manifestOf(coord, lods));
    },

    fetchGeometry(manifest: TileManifest, ring: TileLodRing): Promise<ArrayBuffer> {
      const failed = options.missing?.has(manifest.tileId) === true;
      const answer = (): Promise<ArrayBuffer> =>
        failed
          ? Promise.reject(new Error(`404 ${manifest.tileId}`))
          : Promise.resolve(new ArrayBuffer(16));

      if (options.gated !== true) {
        geometry.push({ tileId: manifest.tileId, ring, settle: () => undefined });
        return answer();
      }
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const settle = (): void => {
          answer().then(resolve, reject);
        };
        gates.push(settle);
        geometry.push({ tileId: manifest.tileId, ring, settle });
      });
    },

    fetchInstances(manifest: TileManifest): Promise<ArrayBuffer> {
      instances.push(manifest.tileId);
      // Two trees, absolute local-frame metres, inside the tile they belong to.
      const bytes = new ArrayBuffer(2 * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
      const view = new DataView(bytes);
      for (let tree = 0; tree < 2; tree += 1) {
        const offset = tree * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES;
        view.setFloat32(offset, manifest.originLocal.x + 10 + tree, true);
        view.setFloat32(offset + 4, 0, true);
        view.setFloat32(offset + 8, manifest.originLocal.z + 10 + tree, true);
        view.setFloat32(offset + 12, 0, true);
        view.setFloat32(offset + 16, 1, true);
      }
      return Promise.resolve(bytes);
    },

    abortAll(): void {
      source.abortCount += 1;
    },

    settleAll(): void {
      const outstanding = gates.splice(0, gates.length);
      for (const settle of outstanding) {
        settle();
      }
    },
  };

  return source;
}

// ---------------------------------------------------------------------------

const FEATURE_IDS = ['osm:way/1001', 'osm:way/1002'] as readonly SourceFeatureId[];

function part(featureId: SourceFeatureId | null): TileMeshPart {
  return {
    name: featureId ?? 'ground',
    featureId,
    position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
    color: null,
    index: new Uint16Array([0, 1, 2]),
    triangles: 1,
  };
}

/** One ground plane and two identified buildings — the shape every tile in this file has. */
function cannedPayload(): TileGeometryPayload {
  return {
    merged: [part(null)],
    batched: FEATURE_IDS.map((featureId) => part(featureId)),
    triangles: 3,
    skipped: [],
  };
}

function createStubDecoder(): TileDecoder & { calls: number } {
  const decoder = {
    calls: 0,
    decode(): Promise<TileGeometryPayload> {
      decoder.calls += 1;
      return Promise.resolve(cannedPayload());
    },
    mode: 'inline' as const,
    dispose(): void {
      /* nothing to release: this decoder owns no worker */
    },
  };
  return decoder;
}

interface Harness {
  readonly scene: Scene;
  readonly budget: SceneBudget;
  readonly source: FakeSource;
  readonly loader: TileLoader;
  readonly errors: { tileId: TileId | null; error: unknown }[];
  dispose(): void;
}

let harnesses: Harness[] = [];

function harness(
  options: FakeSourceOptions & { readonly maxConcurrentLoads?: number } = {},
): Harness {
  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const materials = createMaterialRegistry();
  const source = createFakeSource(options);
  const errors: { tileId: TileId | null; error: unknown }[] = [];
  const loader = createTileLoader({
    source,
    budget,
    materials,
    decoder: createStubDecoder(),
    ...(options.maxConcurrentLoads === undefined
      ? {}
      : { maxConcurrentLoads: options.maxConcurrentLoads }),
    onTileError: (tileId, error) => {
      errors.push({ tileId, error });
    },
  });

  const created: Harness = {
    scene,
    budget,
    source,
    loader,
    errors,
    dispose(): void {
      loader.dispose();
      budget.dispose();
      materials.dispose();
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

/** Lets timers and microtasks run, so an awaited fetch or index load can land. */
function flush(): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Runs the streamer to a standstill. Throws rather than hanging if it never settles. */
async function drain(loader: TileLoader): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await flush();
    await loader.whenIdle();
    if (loader.stats().pending === 0) {
      return;
    }
  }
  throw new Error('The loader never went idle');
}

// ---------------------------------------------------------------------------

describe('pickLod', () => {
  const both = manifestOf({ x: 0, z: 0 }, [lod(0, true), lod(1, false)]);

  it('takes an exact ring match', () => {
    expect(pickLod(both, 0)?.ring).toBe(0);
    expect(pickLod(both, 1)?.ring).toBe(1);
  });

  it('falls back to the most detailed LOD below the ring asked for', () => {
    // A bake that ships only ring 0 should fill ring 1 rather than leave a hole in the
    // middle distance.
    const ring0Only = manifestOf({ x: 0, z: 0 }, [lod(0, true)]);

    expect(pickLod(ring0Only, 1)?.ring).toBe(0);
  });

  it('falls back upward when the tile has nothing below the ring asked for', () => {
    const ring1Only = manifestOf({ x: 0, z: 0 }, [lod(1, false)]);

    expect(pickLod(ring1Only, 0)?.ring).toBe(1);
  });

  it('returns null for a manifest with no LODs at all', () => {
    expect(pickLod(manifestOf({ x: 0, z: 0 }, []), 0)).toBeNull();
  });
});

describe('createTileLoader', () => {
  it('loads nothing before the index has arrived', () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));

    // `update` is synchronous by design: the index resolves a microtask later.
    expect(test.source.geometry).toEqual([]);
    expect(test.loader.stats().resident).toBe(0);
  });

  it('makes every in-range tile resident and declares what it costs', async () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    expect(test.loader.tiles()).toHaveLength(COORDS.length);

    const stats = test.loader.stats();
    expect(stats.resident).toBe(COORDS.length);
    expect(stats.pending).toBe(0);
    expect(stats.failed).toBe(0);
    // Per tile: 1 merged + 2 batched triangles, plus 2 trees at 54 triangles each.
    expect(stats.triangles).toBe(COORDS.length * (3 + 108));
    // And per tile: one merged mesh, one BatchedMesh, one InstancedMesh.
    expect(stats.drawCalls).toBe(COORDS.length * 3);
    expect(test.budget.totals().drawCalls).toBe(COORDS.length * 3);
  });

  it('adds nothing to the scene except through the budget', async () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    expect(test.budget.audit()).toEqual([]);
    expect(test.scene.children).toHaveLength(COORDS.length * 3);
  });

  it('picks a ring per tile from its distance to the camera', async () => {
    // 1,100 m up the z axis from the origin tile: the near row is inside ring 0, the far
    // row is ring 1. Getting this wrong is either a triangle budget blown on the horizon
    // or a blurry block under the player's feet.
    const test = harness();
    test.loader.update({ x: 125, z: 1100, forwardX: 0, forwardZ: 1 });
    await drain(test.loader);

    expect(test.loader.tile(tileIdFromCoord({ x: 0, z: 2 }))?.ring).toBe(0);
    expect(test.loader.tile(tileIdFromCoord({ x: 0, z: 0 }))?.ring).toBe(1);
    // The LOD actually built is the one the manifest had for that ring.
    expect(test.loader.tile(tileIdFromCoord({ x: 0, z: 0 }))?.scene.ring).toBe(1);
  });

  it('fetches props for ring 0 only', async () => {
    const test = harness();
    test.loader.update({ x: 125, z: 1100, forwardX: 0, forwardZ: 1 });
    await drain(test.loader);

    const ring0 = test.loader.tiles().filter((tile) => tile.ring === 0);
    expect(ring0.length).toBeGreaterThan(0);
    // A tree at 1.2 km is four pixels and a request nobody needed.
    expect(test.source.instances.sort()).toEqual(ring0.map((tile) => tile.tileId).sort());
  });

  it('uses whatever LOD a tile has when it lacks the ring asked for', async () => {
    // (0, 0) is 975 m away — ring 1 — but this bake only shipped its ring 0. A hole in the
    // middle distance would be far more visible than one extra tile's worth of triangles.
    const ring0Only = tileIdFromCoord({ x: 0, z: 0 });
    const test = harness({ ring0Only: new Set([ring0Only]) });
    test.loader.update({ x: 125, z: 1100, forwardX: 0, forwardZ: 1 });
    await drain(test.loader);

    const tile = test.loader.tile(ring0Only);
    expect(tile?.ring).toBe(1);
    expect(tile?.scene.ring).toBe(0);
  });

  it('never runs more loads at once than it is allowed to', async () => {
    // Three is a re-prioritisation latency decision: enough to keep the connection busy,
    // few enough that a hard turn re-sorts the queue within a second.
    const test = harness({ gated: true });
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await flush();

    expect(test.source.geometry).toHaveLength(3);

    test.source.geometry[0]?.settle();
    await flush();

    expect(test.source.geometry).toHaveLength(4);
  });

  it('loads the road ahead before the road behind', async () => {
    // Standing in the middle tile facing +z (South). A tile behind the camera scores as
    // though it were twice as far away, so the whole far row outranks the near one.
    const test = harness({ gated: true });
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await flush();

    const requested = test.source.geometry.map((request) => request.tileId);
    // The tile the camera is standing in has no direction to it and always loads first.
    expect(requested[0]).toBe(tileIdFromCoord({ x: 1, z: 1 }));
    // Then the tile directly ahead — at 250 m and a penalty of 1.0, the cheapest score on
    // the board. Its mirror image behind the camera scores 500 and waits.
    expect(requested[1]).toBe(tileIdFromCoord({ x: 1, z: 2 }));
    expect(requested).not.toContain(tileIdFromCoord({ x: 1, z: 0 }));
  });

  it('upgrades a tile to a nearer ring when the camera approaches', async () => {
    const test = harness();
    const far = tileIdFromCoord({ x: 0, z: 0 });
    test.loader.update({ x: 125, z: 1100, forwardX: 0, forwardZ: 1 });
    await drain(test.loader);
    expect(test.loader.tile(far)?.scene.ring).toBe(1);

    test.loader.update(centreOf({ x: 0, z: 0 }));
    await drain(test.loader);

    expect(test.loader.tile(far)?.scene.ring).toBe(0);
    // The old LOD was replaced, not stacked on top of the new one.
    expect(test.scene.children).toHaveLength(COORDS.length * 3);
    expect(test.budget.audit()).toEqual([]);
  });

  it('evicts and disposes a tile that leaves ring 1', async () => {
    // "Heap growth ~0 MB/min" is a budget row, so going away means the geometry is
    // released rather than merely hidden.
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    test.loader.update({ x: 125, z: 20_000, forwardX: 0, forwardZ: 1 });
    await drain(test.loader);

    expect(test.loader.tiles()).toEqual([]);
    expect(test.scene.children).toEqual([]);
    expect(test.loader.stats()).toMatchObject({ resident: 0, triangles: 0, drawCalls: 0 });
  });

  it('leaves ring 2 unloaded rather than filling it with ring 1 geometry', async () => {
    // Ring 2 is skyline imposters and there are none. Loading real geometry out to the
    // horizon instead would spend the triangle budget drawing a smudge.
    // 1,800 m up the z axis: the near row is still inside ring 1, the far corner is not.
    const test = harness();
    test.loader.update({ x: 125, z: 1800, forwardX: 0, forwardZ: -1 });
    await drain(test.loader);

    expect(test.loader.tile(tileIdFromCoord({ x: 0, z: 2 }))?.ring).toBe(1);
    for (const tile of test.loader.tiles()) {
      expect(tile.ring).not.toBe(2);
    }
    // 1,748 m away, and there is no imposter to stand in for it.
    expect(test.loader.tile(tileIdFromCoord({ x: 2, z: 0 }))).toBeNull();
    expect(test.source.geometry.map((request) => request.tileId)).not.toContain(
      tileIdFromCoord({ x: 2, z: 0 }),
    );
  });

  it('does not replan until the camera has actually moved', async () => {
    const test = harness();
    const view = centreOf({ x: 1, z: 1 });
    test.loader.update(view);
    await drain(test.loader);
    const decodes = test.source.geometry.length;

    for (let frame = 0; frame < 10; frame += 1) {
      test.loader.update({ ...view, x: view.x + frame * 0.1 });
    }
    await drain(test.loader);

    expect(test.source.geometry).toHaveLength(decodes);
  });

  it('records a broken tile as failed and gives up after two attempts', async () => {
    // A 404 on one tile of nineteen hundred is a hole in the city, not a reason to stop
    // the game — but retrying it every replan turns one bad path into a request storm.
    const broken = tileIdFromCoord({ x: 2, z: 2 });
    const test = harness({ missing: new Set([broken]) });
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    expect(test.loader.tile(broken)).toBeNull();
    expect(test.loader.tiles()).toHaveLength(COORDS.length - 1);
    expect(test.loader.stats().failed).toBe(1);
    expect(test.errors.map((entry) => entry.tileId)).toEqual([broken, broken]);
    expect(test.source.geometry.filter((request) => request.tileId === broken)).toHaveLength(2);
  });

  it('reports an index failure with no tile attached and retries it', async () => {
    const test = harness({ indexFails: true });
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await flush();
    test.loader.update(centreOf({ x: 0, z: 0 }));
    await flush();

    expect(test.errors.length).toBeGreaterThanOrEqual(2);
    expect(test.errors[0]?.tileId).toBeNull();
    expect(test.loader.tiles()).toEqual([]);
  });

  it('resolves a BatchedMesh hit to the stable id of the thing that was clicked', async () => {
    // The payoff for keeping `extras.grandfunFeatureId` intact through decode, through the
    // worker boundary and through `BatchedMesh.addInstance`.
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    const tile = test.loader.tile(tileIdFromCoord({ x: 1, z: 1 }));
    const batched = tile?.scene.objects.find((object) => object instanceof BatchedMesh);
    expect(batched).toBeDefined();
    if (batched === undefined) {
      return;
    }

    expect(test.loader.featureAt(batched, 0)).toBe(FEATURE_IDS[0]);
    expect(test.loader.featureAt(batched, 1)).toBe(FEATURE_IDS[1]);
    // An instance id that does not exist, and an object from another scene entirely.
    expect(test.loader.featureAt(batched, 99)).toBeNull();
    expect(test.loader.featureAt(new Scene(), 0)).toBeNull();
    expect(test.loader.tileOf(batched)?.tileId).toBe(tile?.tileId);
  });

  it('refuses to read a prop instance id as a building instance id', async () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    const objects = test.loader.tile(tileIdFromCoord({ x: 1, z: 1 }))?.scene.objects ?? [];
    const trees = objects.find((object) => object instanceof InstancedMesh);
    const ground = objects.find((object) => object.type === 'Mesh');
    expect(trees).toBeDefined();
    expect(ground).toBeDefined();
    if (trees === undefined || ground === undefined) {
      return;
    }

    // Both meshes number their instances from zero, and both reach `featureAt` as a bare
    // integer. Answering from the shared map would select the first *building* for a click
    // on the first tree, and the edit that followed would move the wrong thing.
    expect(test.loader.featureAt(trees, 0)).toBeNull();
    expect(test.loader.featureAt(trees, 1)).toBeNull();
    expect(test.loader.featureAt(ground, 0)).toBeNull();
  });

  it('stops resolving hits against a tile it has evicted', async () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);
    const batched = test.loader
      .tile(tileIdFromCoord({ x: 1, z: 1 }))
      ?.scene.objects.find((object) => object instanceof BatchedMesh);

    test.loader.update({ x: 125, z: 20_000, forwardX: 0, forwardZ: 1 });
    await drain(test.loader);

    expect(batched).toBeDefined();
    expect(batched === undefined ? null : test.loader.featureAt(batched, 0)).toBeNull();
  });

  it('reports decode timings and which thread they ran on', async () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    const stats = test.loader.stats();
    expect(stats.mode).toBe('inline');
    expect(stats.decodedTiles).toBe(COORDS.length);
    expect(stats.meanDecodeMs).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(stats.lastDecodeMs)).toBe(true);
  });

  it('tears the whole streamer down on dispose', async () => {
    const test = harness();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await drain(test.loader);

    test.loader.dispose();

    expect(test.loader.tiles()).toEqual([]);
    expect(test.scene.children).toEqual([]);
    expect(test.source.abortCount).toBe(1);
    // Idle waiters must not be stranded across a teardown.
    await expect(test.loader.whenIdle()).resolves.toBeUndefined();
  });

  it('ignores updates after dispose', async () => {
    const test = harness();
    test.loader.dispose();
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await flush();

    expect(test.source.geometry).toEqual([]);
  });

  it('abandons a tile that leaves range while it is still loading', async () => {
    // The load is cancelled after the fetch it was already waiting on returns; what must
    // not happen is the tile arriving in the scene 1.2 km behind the camera.
    const test = harness({ gated: true });
    test.loader.update(centreOf({ x: 1, z: 1 }));
    await flush();
    expect(test.source.geometry).toHaveLength(3);

    test.loader.update({ x: 125, z: 20_000, forwardX: 0, forwardZ: 1 });
    test.source.settleAll();
    await drain(test.loader);

    expect(test.loader.tiles()).toEqual([]);
    expect(test.scene.children).toEqual([]);
    expect(test.loader.stats()).toMatchObject({ resident: 0, pending: 0 });
  });
});

describe('a source that fails before it returns a promise', () => {
  /**
   * `TileSource.loadIndex` is typed as returning a promise, which is not the same as
   * promising to return one. The HTTP implementation resolves its URI before it opens a
   * request, so a base it cannot resolve throws on the way in. A `.catch()` attached to
   * the *result* is never reached by a throw that happens computing the result, so the
   * error walked out of `update` — which the runtime calls once per frame, inside the
   * render loop. One bad setting turned the whole game into a blank canvas.
   */
  it('routes a synchronous throw to onTileError instead of out of update', async () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const materials = createMaterialRegistry();
    const errors: unknown[] = [];
    const boom = new Error('resolved a uri it could not resolve');

    const source: TileSource = {
      loadIndex(): Promise<TileSetManifest> {
        throw boom;
      },
      entry: () => Promise.resolve(null),
      loadManifest: () => Promise.reject(boom),
      fetchGeometry: () => Promise.reject(boom),
      fetchInstances: () => Promise.reject(boom),
      abortAll: () => undefined,
    };

    const loader = createTileLoader({
      source,
      budget,
      materials,
      decoder: createStubDecoder(),
      onTileError: (_tileId, error) => {
        errors.push(error);
      },
    });

    // The assertion is the absence of a throw. A frame must survive a broken bake.
    expect(() => {
      loader.update(centreOf({ x: 1, z: 1 }));
    }).not.toThrow();
    // The report is one microtask behind the frame that caused it, which is the whole
    // point: it is delivered to the handler rather than to the caller's stack.
    await flush();
    expect(errors).toEqual([boom]);

    loader.dispose();
    budget.dispose();
    materials.dispose();
  });
});

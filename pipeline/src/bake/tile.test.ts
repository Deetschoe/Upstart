import {
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  TILE_SCHEMA_VERSION,
  TILE_SIZE_M,
  isTileManifest,
  isTileSetEntry,
  sourceFeatureId,
  tileFootprint,
} from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import {
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from '../config/budgets.js';
import { sha256Hex } from '../core/hash.js';
import { buildScene } from '../model/scene.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import { INLINE_INSTANCE_LIMIT, bakeTile } from './tile.js';
import type { TileCoord } from '@grandfun/shared';
import type { PropPlacement } from '../model/props.js';
import type { Scene } from '../model/scene.js';
import type { BakedTile } from './tile.js';

const GENERATOR = 'grandcity-pipeline (test)';
const scene: Scene = buildScene({ cacheDir: FIXTURE_CACHE_DIR, lockPath: FIXTURE_LOCK_PATH });

/** The middle tile of the fixture block: three buildings, five road runs, three props. */
const CENTRE: TileCoord = { x: -1, z: 6 };
const tile: BakedTile = bakeTile(scene, CENTRE, GENERATOR);

function fileFor(baked: BakedTile, uri: string): Uint8Array {
  const found = baked.files.find((file) => file.uri === uri);
  if (found === undefined) throw new Error(`the bake declared ${uri} but did not write it`);
  return found.bytes;
}

describe('bakeTile', () => {
  it('emits the three files a tile is made of, in write order', () => {
    expect(tile.files.map((file) => file.uri)).toEqual([
      'tiles/sf_m001_p006/lod0.glb',
      'tiles/sf_m001_p006/lod1.glb',
      'tiles/sf_m001_p006/manifest.json',
    ]);
    expect(tile.tileId).toBe('sf_m001_p006');
  });

  it('satisfies the shared contract without the pipeline vouching for itself', () => {
    // `isTileManifest` and `isTileSetEntry` are the engine's own predicates. If the bake
    // passes them here it will pass them at the runtime boundary too.
    expect(isTileManifest(tile.manifest)).toBe(true);
    expect(isTileSetEntry(tile.entry)).toBe(true);
    expect(tile.manifest.schemaVersion).toBe(TILE_SCHEMA_VERSION);
    expect(tile.manifest.tileSizeM).toBe(TILE_SIZE_M);
    expect(tile.manifest.coord).toEqual(CENTRE);
    expect(tile.manifest.lods.map((lod) => lod.ring)).toEqual([0, 1]);
    expect(tile.entry.lodRings).toEqual([0, 1]);
  });

  it('declares byteLength and sha256 that match the bytes it will write', () => {
    // A mismatch is a hard error at the runtime boundary, so these are not annotations —
    // they are the contract. They are computed over the exact emitted bytes.
    for (const lod of tile.manifest.lods) {
      const bytes = fileFor(tile, lod.geometry.uri);
      expect(lod.geometry.byteLength).toBe(bytes.byteLength);
      expect(lod.geometry.sha256).toBe(sha256Hex(bytes));
      expect(lod.geometry.format).toBe('glb');
      // No meshopt and no Draco: an honest `none` beats a claim the runtime cannot honour.
      expect(lod.geometry.compression).toBe('none');
    }
  });

  it('accounts for every byte it produces in the manifest budget', () => {
    // `TileSetEntry.byteLength` is what a streamer plans a download from, so it has to be
    // the whole cost of the tile including the manifest it already fetched.
    const written = tile.files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
    expect(tile.manifest.budget.totalByteLength).toBe(written);
    expect(tile.entry.byteLength).toBe(tile.manifest.budget.totalByteLength);
    expect(tile.stats.totalByteLength).toBe(written);
    expect(tile.stats.manifestByteLength).toBe(fileFor(tile, tile.entry.manifestUri).byteLength);
  });

  it('keeps geometry out of the manifest, so a tile can be skipped after two tiers', () => {
    // The seam: index → manifest → geometry, each fetched separately. Inlining geometry
    // would make the decision to skip a tile cost the download it was avoiding.
    const text = new TextDecoder().decode(fileFor(tile, tile.entry.manifestUri));
    expect(text).not.toContain('data:');
    expect(text).not.toContain('glTF');
    expect(text).not.toContain('bufferViews');
    // Everything needed to cull is in the first two tiers, and costs 4.5 KB rather than 84.
    expect(tile.manifest.bounds).toBeDefined();
    expect(tile.stats.manifestByteLength).toBeLessThan(
      tile.manifest.lods[0]?.geometry.byteLength ?? 0,
    );
  });

  it('quotes only relative uris, because baseUri is the one absolute in the system', () => {
    const uris = [
      tile.entry.manifestUri,
      ...tile.manifest.lods.map((lod) => lod.geometry.uri),
      ...tile.files.map((file) => file.uri),
    ];
    for (const uri of uris) {
      expect(uri.startsWith('tiles/')).toBe(true);
      expect(uri).not.toContain('://');
      expect(uri.startsWith('/')).toBe(false);
    }
  });

  it('measures its triangles rather than estimating them', () => {
    // `TileGeometryAsset.triangleCount` is a budget input for the runtime. Every triangle
    // lands in exactly one of the three counted populations.
    for (const ring of tile.stats.rings) {
      expect(ring.terrainTriangles + ring.roadTriangles + ring.buildingTriangles).toBe(
        ring.triangleCount,
      );
      expect(ring.vertexCount).toBe(ring.triangleCount * 3);
    }
    expect(tile.manifest.lods[0]?.geometry.triangleCount).toBe(tile.stats.rings[0]?.triangleCount);
    expect(tile.manifest.lods[1]?.geometry.triangleCount).toBe(tile.stats.rings[1]?.triangleCount);
    expect(tile.manifest.budget.triangleCount).toBe(tile.stats.rings[0]?.triangleCount);
  });

  it('spends two draw calls near and one far, on one material throughout', () => {
    // Three buckets, no fourth path: ring 0 is a merged ground plus a batched building set,
    // ring 1 is one merged node, and the props are instanced from placements.
    expect(tile.stats.rings[0]?.drawCallEstimate).toBe(2);
    expect(tile.stats.rings[1]?.drawCallEstimate).toBe(1);
    expect(tile.stats.rings[0]?.nodeCount).toBe(1 + tile.stats.buildingCount);
    expect(tile.stats.rings[1]?.nodeCount).toBe(1);
    for (const lod of tile.manifest.lods) {
      expect(lod.geometry.materialCount).toBe(1);
      expect(lod.geometry.drawCallEstimate).toBeLessThanOrEqual(TILE_DRAW_CALL_BUDGET);
      expect(lod.geometry.materialCount).toBeLessThanOrEqual(TILE_MATERIAL_BUDGET);
    }
  });

  it('costs far less in the distant ring than in the near one', () => {
    const [ring0, ring1] = tile.stats.rings;
    expect(ring1?.triangleCount ?? 0).toBeLessThan((ring0?.triangleCount ?? 0) / 3);
    expect(ring1?.terrainTriangles).toBe(128);
    expect(ring0?.terrainTriangles).toBe(512);
  });

  it('bounds the tile by its footprint and whatever overhangs it', () => {
    // A building whose centroid is just inside the edge has a wall outside it. Clipping the
    // box to the footprint would let the streamer cull a tile whose walls are on screen.
    const footprint = tileFootprint(CENTRE);
    const bounds = tile.manifest.bounds;
    expect(bounds.minX).toBeLessThanOrEqual(footprint.minX);
    expect(bounds.maxX).toBeGreaterThanOrEqual(footprint.maxX);
    expect(bounds.minZ).toBeLessThanOrEqual(footprint.minZ);
    expect(bounds.maxZ).toBeGreaterThanOrEqual(footprint.maxZ);
    expect(bounds.maxY).toBeGreaterThan(bounds.minY);
    // Millimetres, so the JSON does not carry seventeen digits of float noise.
    for (const value of Object.values(bounds)) {
      expect(value).toBe(Math.round(value * 1_000) / 1_000);
    }
    expect(tile.manifest.originLocal).toEqual({ x: -250, y: 0, z: 1_500 });
  });

  it('takes its neighbourhood from the tile centre, not from a hard-coded string', () => {
    expect(tile.manifest.neighborhood).toBe('Testville');
    expect(tile.stats.neighborhood).toBe('Testville');
  });

  it('declares no atlas, because the colour is in the vertex buffer', () => {
    expect(tile.manifest.atlas).toBeNull();
    expect(tile.manifest.budget.textureByteLength).toBe(0);
    expect(tile.manifest.featureIdEncoding).toBe('gltf-node-extras');
  });

  it('names the thing that made it, inside the GLB', () => {
    const text = new TextDecoder().decode(fileFor(tile, 'tiles/sf_m001_p006/lod0.glb'));
    expect(text).toContain(GENERATOR);
  });

  it('bakes the same tile twice, byte for byte', () => {
    // The acceptance criterion, at the level where it is cheapest to check.
    const again = bakeTile(scene, CENTRE, GENERATOR);
    expect(again.files.map((file) => sha256Hex(file.bytes))).toEqual(
      tile.files.map((file) => sha256Hex(file.bytes)),
    );
    expect(again.manifest).toEqual(tile.manifest);
    expect(again.stats).toEqual(tile.stats);
  });

  it('still produces a loadable tile where the city is empty', () => {
    // Terrain always exists, so an empty tile is a ground plane with one draw call — not a
    // GLB with no geometry, which the writer refuses outright.
    const empty = bakeTile(scene, { x: 40, z: 40 }, GENERATOR);
    expect(isTileManifest(empty.manifest)).toBe(true);
    expect(empty.stats.buildingCount).toBe(0);
    expect(empty.stats.roadRunCount).toBe(0);
    expect(empty.stats.rings[0]?.triangleCount).toBe(512);
    expect(empty.stats.rings[0]?.drawCallEstimate).toBe(1);
    expect(empty.manifest.instanceSets).toEqual([]);
    expect(empty.manifest.lods[0]?.hasProps).toBe(false);
    expect(empty.violations).toEqual([]);
  });

  it('reports the road length it actually clipped into the tile', () => {
    expect(tile.stats.roadRunCount).toBe(5);
    expect(tile.stats.roadLengthM).toBeGreaterThan(0);
    // A 250 m tile cannot contain the whole 6 km of fixture centreline.
    expect(tile.stats.roadLengthM).toBeLessThan(scene.stats.roadCentrelineLengthM);
  });
});

describe('instance placements', () => {
  /** A scene whose props are `count` trees standing in one tile. */
  function withTrees(count: number): Scene {
    const template = scene.props.placements.find(
      (placement) => placement.tileId === 'sf_m001_p006',
    );
    if (template === undefined) throw new Error('the fixture has no prop in the centre tile');
    const placements: PropPlacement[] = Array.from({ length: count }, (_unused, index) => ({
      ...template,
      featureId: sourceFeatureId('datasf', `tree/clone-${String(index).padStart(4, '0')}`),
      x: template.x + index * 0.5,
      scale: 1 + index / 1_000,
    }));
    return { ...scene, props: { ...scene.props, placements } };
  }

  it('inlines a handful rather than paying for a second round trip', () => {
    // Eight placements is 160 bytes of binary against ~640 of JSON, and the JSON costs no
    // request. Placements are not geometry, so inlining them does not break the two-tier
    // culling rule.
    const baked = bakeTile(withTrees(INLINE_INSTANCE_LIMIT), CENTRE, GENERATOR);
    const set = baked.manifest.instanceSets[0];
    expect(baked.manifest.instanceSets).toHaveLength(1);
    expect(set?.kind).toBe('inline');
    expect(set?.count).toBe(INLINE_INSTANCE_LIMIT);
    expect(baked.stats.inlineInstanceSets).toBe(1);
    expect(baked.stats.binaryInstanceSets).toBe(0);
    expect(baked.files.map((file) => file.uri)).not.toContain(
      'tiles/sf_m001_p006/props-mdl_streettree.bin',
    );
  });

  it('writes a crowd to a file at the contract stride', () => {
    const count = INLINE_INSTANCE_LIMIT + 12;
    const source = withTrees(count);
    const baked = bakeTile(source, CENTRE, GENERATOR);
    const set = baked.manifest.instanceSets[0];
    if (set?.kind !== 'binary') throw new Error('expected a binary instance set');

    expect(set.layout).toBe('f32-xyz-yaw-scale');
    expect(set.count).toBe(count);
    expect(set.asset.byteLength).toBe(count * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
    expect(INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES).toBe(20);

    const bytes = fileFor(baked, set.asset.uri);
    expect(set.asset.sha256).toBe(sha256Hex(bytes));
    expect(baked.stats.binaryInstanceSets).toBe(1);
    expect(baked.stats.instanceByteLength).toBe(bytes.byteLength);

    // Explicit little-endian, in absolute local metres. A Float32Array view would take the
    // host's byte order and produce a file that only loads on the machine that baked it.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const first = source.props.placements[0];
    expect(view.getFloat32(0, true)).toBe(Math.fround(first?.x ?? 0));
    expect(view.getFloat32(4, true)).toBe(Math.fround(first?.y ?? 0));
    expect(view.getFloat32(8, true)).toBe(Math.fround(first?.z ?? 0));
    expect(view.getFloat32(12, true)).toBe(Math.fround(first?.yawRad ?? 0));
    expect(view.getFloat32(16, true)).toBe(Math.fround(first?.scale ?? 0));
  });

  it('gives placements absolute local coordinates, not tile-relative ones', () => {
    // A per-model InstancedMesh is shared across resident tiles, so there is nowhere to
    // hang a per-tile transform. The tile origin here is x = −250.
    const baked = bakeTile(withTrees(4), CENTRE, GENERATOR);
    const set = baked.manifest.instanceSets[0];
    if (set?.kind !== 'inline') throw new Error('expected an inline instance set');
    const position = set.placements[0]?.position;
    expect(position?.x).toBeLessThan(0);
    expect(position?.z).toBeGreaterThan(1_500);
  });
});

describe('budget violations', () => {
  it('finds nothing to report on a tile of this density', () => {
    expect(tile.violations).toEqual([]);
    expect(tile.stats.rings[0]?.triangleCount).toBeLessThan(TILE_TRIANGLE_BUDGET.ring0);
    expect(tile.stats.totalByteLength).toBeLessThan(TILE_BYTE_BUDGET);
  });

  it('collects every overrun instead of throwing on the first', () => {
    // A bake that stops at the first violation tells you one thing per run. The report
    // needs all of them, measured, so the corrective experiment can be chosen once.
    const template = scene.buildings.buildings.find(
      (building) => building.tileId === 'sf_m001_p006',
    );
    if (template === undefined) throw new Error('the fixture has no building in the centre tile');
    const crowded: Scene = {
      ...scene,
      buildings: {
        ...scene.buildings,
        buildings: Array.from({ length: 400 }, (_unused, index) => ({
          ...template,
          featureId: sourceFeatureId('datasf', `building/CROWD${String(index).padStart(4, '0')}`),
        })),
      },
    };
    const baked = bakeTile(crowded, CENTRE, GENERATOR);
    const subjects = baked.violations.map((violation) => violation.subject);
    expect(subjects).toContain('ring 0 triangles');
    expect(subjects).toContain('ring 1 triangles');
    expect(subjects).toContain('payload');
    for (const violation of baked.violations) {
      expect(violation.tileId).toBe('sf_m001_p006');
      expect(violation.measured).toBeGreaterThan(violation.limit);
      expect(violation.unit.length).toBeGreaterThan(0);
    }
    // The tile is still emitted: the bake reports the overrun and keeps going, because a
    // refusal to write would leave nothing to measure the next experiment against.
    expect(isTileManifest(baked.manifest)).toBe(true);
    expect(baked.files).toHaveLength(3);
  });
});

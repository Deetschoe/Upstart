import { describe, expect, it } from 'vitest';
import type { AssetProvenance } from './provenance.js';
import type { TileManifest, TileSetManifest } from './tile.js';
import {
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  TILE_SIZE_M,
  isTileId,
  isTileInstanceSet,
  isTileManifest,
  isTileSetManifest,
  tileCoordFromId,
  tileCoordFromLocal,
  tileFootprint,
  tileIdFromCoord,
  tileOriginLocal,
} from './tile.js';
import { CONTRACT_VERSION, PROVENANCE_SCHEMA_VERSION, TILE_SCHEMA_VERSION } from './version.js';

const SHA = 'a'.repeat(64);

const OSM_PROVENANCE: AssetProvenance = {
  schemaVersion: PROVENANCE_SCHEMA_VERSION,
  title: 'OpenStreetMap — California extract',
  sourceUrl: 'https://download.geofabrik.de/north-america/us/california.html',
  licence: 'ODbL-1.0',
  attribution: '© OpenStreetMap contributors',
  rightsDeclared: true,
  submittedBy: 'deetschoe',
  submittedAt: '2026-08-08T00:00:00Z',
  optimization: null,
};

function validManifest(): TileManifest {
  return {
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: CONTRACT_VERSION,
    tileId: 'sf_p012_m003',
    coord: { x: 12, z: -3 },
    tileSizeM: TILE_SIZE_M,
    originLocal: { x: 3000, y: 0, z: -750 },
    bounds: { minX: 3000, maxX: 3250, minZ: -750, maxZ: -500, minY: 2.4, maxY: 61.8 },
    neighborhood: 'mission',
    bakeRevision: 1,
    bakedAt: '2026-08-08T00:00:00Z',
    lods: [
      {
        ring: 0,
        hasCollision: true,
        hasProps: true,
        geometry: {
          uri: 'tiles/sf_p012_m003/lod0.glb',
          byteLength: 384_000,
          sha256: SHA,
          format: 'glb',
          compression: 'meshopt',
          triangleCount: 41_200,
          drawCallEstimate: 4,
          materialCount: 2,
        },
      },
      {
        ring: 1,
        hasCollision: false,
        hasProps: false,
        geometry: {
          uri: 'tiles/sf_p012_m003/lod1.glb',
          byteLength: 41_000,
          sha256: SHA,
          format: 'glb',
          compression: 'meshopt',
          triangleCount: 3_100,
          drawCallEstimate: 1,
          materialCount: 1,
        },
      },
    ],
    atlas: {
      uri: 'atlases/mission.ktx2',
      byteLength: 1_100_000,
      sha256: SHA,
      atlasId: 'mission',
      format: 'ktx2',
      widthPx: 2048,
      heightPx: 2048,
    },
    instanceSets: [
      {
        kind: 'inline',
        modelId: 'mdl_lamp01',
        count: 1,
        placements: [{ position: { x: 3010, y: 12.5, z: -740 }, yawRad: 1.57, scale: 1 }],
      },
    ],
    featureIdEncoding: 'gltf-node-extras',
    budget: {
      triangleCount: 44_300,
      drawCallEstimate: 5,
      materialCount: 2,
      textureByteLength: 1_100_000,
      totalByteLength: 1_525_000,
    },
    dataSources: [OSM_PROVENANCE],
  };
}

describe('the tile grid', () => {
  it('encodes and decodes tile ids, including negative axes', () => {
    expect(tileIdFromCoord({ x: 12, z: -3 })).toBe('sf_p012_m003');
    expect(tileIdFromCoord({ x: 0, z: 0 })).toBe('sf_p000_p000');
    expect(tileCoordFromId('sf_p012_m003')).toEqual({ x: 12, z: -3 });
    expect(tileCoordFromId(tileIdFromCoord({ x: -7, z: 1234 }))).toEqual({ x: -7, z: 1234 });
  });

  it('rejects ids that are not tile ids', () => {
    expect(isTileId('sf_0421')).toBe(false);
    expect(isTileId('sf_p12_m003')).toBe(false);
    expect(isTileId('mission')).toBe(false);
    expect(tileCoordFromId(undefined)).toBeNull();
  });

  it('refuses non-integer coordinates', () => {
    expect(() => tileIdFromCoord({ x: 1.5, z: 0 })).toThrow(RangeError);
  });

  it('assigns positions to tiles on a half-open interval', () => {
    expect(tileCoordFromLocal({ x: 0, y: 0, z: 0 })).toEqual({ x: 0, z: 0 });
    expect(tileCoordFromLocal({ x: 249.99, y: 0, z: 0 })).toEqual({ x: 0, z: 0 });
    expect(tileCoordFromLocal({ x: 250, y: 0, z: 0 })).toEqual({ x: 1, z: 0 });
    // Negative coordinates must floor, not truncate, or tile 0 would be 500 m wide.
    expect(tileCoordFromLocal({ x: -1, y: 0, z: -1 })).toEqual({ x: -1, z: -1 });
    expect(tileCoordFromLocal({ x: -250, y: 0, z: 0 })).toEqual({ x: -1, z: 0 });
  });

  it('derives an origin and footprint that tile the plane without gaps', () => {
    const coord = { x: 12, z: -3 };
    expect(tileOriginLocal(coord)).toEqual({ x: 3000, y: 0, z: -750 });
    expect(tileFootprint(coord)).toEqual({ minX: 3000, maxX: 3250, minZ: -750, maxZ: -500 });
    expect(tileFootprint({ x: 13, z: -3 }).minX).toBe(tileFootprint(coord).maxX);
  });
});

describe('tile manifests', () => {
  it('accepts a complete manifest', () => {
    expect(isTileManifest(validManifest())).toBe(true);
  });

  it('rejects a tileId that disagrees with its coord', () => {
    expect(isTileManifest({ ...validManifest(), coord: { x: 13, z: -3 } })).toBe(false);
  });

  it('rejects a manifest from a different schema version', () => {
    expect(isTileManifest({ ...validManifest(), schemaVersion: 2 })).toBe(false);
  });

  it('requires at least one LOD, in ascending ring order', () => {
    const manifest = validManifest();
    expect(isTileManifest({ ...manifest, lods: [] })).toBe(false);
    expect(isTileManifest({ ...manifest, lods: [...manifest.lods].reverse() })).toBe(false);
  });

  it('rejects an absolute asset URI so the bake stays vendor-neutral', () => {
    const manifest = validManifest();
    const [lod0, lod1] = manifest.lods;
    if (lod0 === undefined || lod1 === undefined) throw new Error('fixture is malformed');
    expect(
      isTileManifest({
        ...manifest,
        lods: [
          {
            ...lod0,
            geometry: {
              ...lod0.geometry,
              uri: 'https://pub-example.r2.dev/tiles/sf_p012_m003/lod0.glb',
            },
          },
          lod1,
        ],
      }),
    ).toBe(false);
  });

  it('rejects inverted bounds', () => {
    const manifest = validManifest();
    expect(
      isTileManifest({ ...manifest, bounds: { ...manifest.bounds, minY: 100, maxY: 0 } }),
    ).toBe(false);
  });

  it('rejects a data source with an incomplete licence record', () => {
    expect(
      isTileManifest({
        ...validManifest(),
        dataSources: [{ ...OSM_PROVENANCE, attribution: null }],
      }),
    ).toBe(false);
  });
});

describe('instance sets', () => {
  it('requires the inline placement count to match', () => {
    expect(
      isTileInstanceSet({
        kind: 'inline',
        modelId: 'mdl_lamp01',
        count: 2,
        placements: [{ position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 1 }],
      }),
    ).toBe(false);
  });

  it('requires a binary placement buffer to be exactly count * stride bytes', () => {
    const base = {
      kind: 'binary' as const,
      modelId: 'mdl_tree01' as const,
      count: 10,
      layout: 'f32-xyz-yaw-scale' as const,
    };
    expect(
      isTileInstanceSet({
        ...base,
        asset: {
          uri: 'tiles/sf_p012_m003/trees.bin',
          byteLength: 10 * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
          sha256: SHA,
        },
      }),
    ).toBe(true);
    expect(
      isTileInstanceSet({
        ...base,
        asset: { uri: 'tiles/sf_p012_m003/trees.bin', byteLength: 199, sha256: SHA },
      }),
    ).toBe(false);
  });

  it('rejects a non-positive instance scale', () => {
    expect(
      isTileInstanceSet({
        kind: 'inline',
        modelId: 'mdl_lamp01',
        count: 1,
        placements: [{ position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 0 }],
      }),
    ).toBe(false);
  });
});

describe('tile set manifests', () => {
  const tileSet: TileSetManifest = {
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: CONTRACT_VERSION,
    name: 'san-francisco',
    origin: { latitudeDeg: 37.7793, longitudeDeg: -122.4193, ellipsoidHeightM: 0 },
    tileSizeM: TILE_SIZE_M,
    bakeRevision: 1,
    bakedAt: '2026-08-08T00:00:00Z',
    baseUri: 'https://cdn.example.org/grandfun/bake-001/',
    tiles: [
      {
        tileId: 'sf_p012_m003',
        coord: { x: 12, z: -3 },
        manifestUri: 'tiles/sf_p012_m003/manifest.json',
        lodRings: [0, 1],
        byteLength: 425_000,
      },
    ],
  };

  it('accepts any host in baseUri — that is the only place a vendor appears', () => {
    expect(isTileSetManifest(tileSet)).toBe(true);
    expect(isTileSetManifest({ ...tileSet, baseUri: 'http://localhost:5173/bake/' })).toBe(true);
    expect(isTileSetManifest({ ...tileSet, baseUri: 'file:///Users/x/bake/' })).toBe(true);
    expect(isTileSetManifest({ ...tileSet, baseUri: 'bake/' })).toBe(true);
  });

  it('rejects an entry whose manifestUri is absolute', () => {
    const [entry] = tileSet.tiles;
    if (entry === undefined) throw new Error('fixture is malformed');
    expect(
      isTileSetManifest({
        ...tileSet,
        tiles: [{ ...entry, manifestUri: 'https://cdn.example.org/x.json' }],
      }),
    ).toBe(false);
  });

  it('rejects a timestamp without an explicit offset', () => {
    expect(isTileSetManifest({ ...tileSet, bakedAt: '2026-08-08 00:00:00' })).toBe(false);
  });
});

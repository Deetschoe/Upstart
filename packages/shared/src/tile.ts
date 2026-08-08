/**
 * The tile contract: how a baked piece of San Francisco is described and delivered.
 *
 * A tile ships as **optimised glTF/GLB geometry plus a JSON manifest**. The manifest is
 * the only thing the runtime parses; the geometry is opaque binary handed to a decoder.
 * Splitting them means the streamer can make a load decision — is this tile in front of
 * the camera, which LOD ring is it in, does it fit the budget — from a few hundred bytes
 * of JSON, before committing to a 400 KB download.
 *
 * ## Vendor neutrality
 *
 * Every asset reference in a tile manifest is a **relative URI**. The only absolute
 * location in the entire contract is {@link TileSetManifest.baseUri}. Point that at
 * Cloudflare R2, at S3, at a local `vite dev` server or at a `file://` mount and the
 * same bake works unchanged. No manifest may contain a hostname.
 *
 * ## The grid
 *
 * 250 m × 250 m tiles in the local ENU frame (see `./coords.ts`). San Francisco's
 * 121 km² is roughly 1,936 tiles.
 */

import type { GeodeticCoordinate, LocalPosition } from './coords.js';
import { isGeodeticCoordinate, isVec3 } from './coords.js';
import { type ModelId, isModelId } from './ids.js';
import { type AssetProvenance, isAssetProvenance } from './provenance.js';
import {
  isArrayOf,
  isBaseUri,
  isFiniteNumber,
  isInteger,
  isIsoTimestamp,
  isNonEmptyString,
  isNonNegativeInteger,
  isNullOr,
  isOneOf,
  isPositiveNumber,
  isRecord,
  isRelativeUriReference,
  isSha256Hex,
} from './internal/guards.js';
import { TILE_SCHEMA_VERSION } from './version.js';

// ---------------------------------------------------------------------------
// The tile grid
// ---------------------------------------------------------------------------

/** Edge length of one tile, in metres. */
export const TILE_SIZE_M = 250;

/**
 * Integer tile indices on the local ground plane.
 *
 * `x` counts tiles East of the origin, `z` counts tiles South. Both may be negative —
 * City Hall is not in a corner of the city.
 */
export interface TileCoord {
  readonly x: number;
  readonly z: number;
}

/**
 * The canonical tile identifier, e.g. `sf_p012_m003`.
 *
 * Positional rather than sequential: given a camera position the streamer can compute
 * the ids of its neighbours without consulting an index. `p`/`m` stand in for the sign
 * so the id is safe in a URL path, a filename and an object key on any storage backend.
 */
export type TileId = `sf_${string}`;

const TILE_ID_PATTERN = /^sf_([pm])(\d{3,})_([pm])(\d{3,})$/;

function encodeAxis(value: number): string {
  return (value < 0 ? 'm' : 'p') + String(Math.abs(value)).padStart(3, '0');
}

export function tileIdFromCoord(coord: TileCoord): TileId {
  if (!Number.isInteger(coord.x) || !Number.isInteger(coord.z)) {
    throw new RangeError(`Tile coordinates must be integers, received (${coord.x}, ${coord.z})`);
  }
  return `sf_${encodeAxis(coord.x)}_${encodeAxis(coord.z)}`;
}

export function tileCoordFromId(value: unknown): TileCoord | null {
  if (typeof value !== 'string') return null;
  const match = TILE_ID_PATTERN.exec(value);
  if (match === null) return null;
  const [, xSign, xDigits, zSign, zDigits] = match;
  if (
    xSign === undefined ||
    xDigits === undefined ||
    zSign === undefined ||
    zDigits === undefined
  ) {
    return null;
  }
  return {
    x: (xSign === 'm' ? -1 : 1) * Number.parseInt(xDigits, 10),
    z: (zSign === 'm' ? -1 : 1) * Number.parseInt(zDigits, 10),
  };
}

export function isTileId(value: unknown): value is TileId {
  return tileCoordFromId(value) !== null;
}

export function isTileCoord(value: unknown): value is TileCoord {
  return isRecord(value) && isInteger(value['x']) && isInteger(value['z']);
}

/** Which tile a local-frame position falls in. Tile bounds are half-open: `[min, max)`. */
export function tileCoordFromLocal(
  position: LocalPosition,
  tileSizeM: number = TILE_SIZE_M,
): TileCoord {
  return {
    x: Math.floor(position.x / tileSizeM),
    z: Math.floor(position.z / tileSizeM),
  };
}

/** The tile's minimum corner in the local frame. Tile geometry is authored relative to this. */
export function tileOriginLocal(coord: TileCoord, tileSizeM: number = TILE_SIZE_M): LocalPosition {
  return { x: coord.x * tileSizeM, y: 0, z: coord.z * tileSizeM };
}

/** The horizontal extent of a tile. Elevation is not derivable from the grid. */
export interface TileFootprint {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function tileFootprint(coord: TileCoord, tileSizeM: number = TILE_SIZE_M): TileFootprint {
  const origin = tileOriginLocal(coord, tileSizeM);
  return {
    minX: origin.x,
    maxX: origin.x + tileSizeM,
    minZ: origin.z,
    maxZ: origin.z + tileSizeM,
  };
}

/**
 * A tile's full extent, including the measured elevation range.
 *
 * `minY`/`maxY` come out of the bake, not the grid — San Francisco's terrain runs from
 * sea level to 280 m and the streamer needs the real box to cull and to decide when the
 * camera has climbed above the altitude at which the city imposter takes over.
 */
export interface TileBounds extends TileFootprint {
  readonly minY: number;
  readonly maxY: number;
}

export function isTileFootprint(value: unknown): value is TileFootprint {
  return (
    isRecord(value) &&
    isFiniteNumber(value['minX']) &&
    isFiniteNumber(value['maxX']) &&
    isFiniteNumber(value['minZ']) &&
    isFiniteNumber(value['maxZ']) &&
    value['minX'] <= value['maxX'] &&
    value['minZ'] <= value['maxZ']
  );
}

export function isTileBounds(value: unknown): value is TileBounds {
  if (!isRecord(value) || !isTileFootprint(value)) return false;
  return (
    isFiniteNumber(value['minY']) && isFiniteNumber(value['maxY']) && value['minY'] <= value['maxY']
  );
}

// ---------------------------------------------------------------------------
// Asset references
// ---------------------------------------------------------------------------

/**
 * A file that belongs to a tile.
 *
 * `byteLength` lets the streamer budget a download before starting it. `sha256` makes
 * the asset content-addressable, so a re-bake that produces identical geometry costs
 * the player nothing to "update".
 */
export interface AssetRef {
  /** Relative to the tile set's `baseUri`. Never absolute, never a hostname. */
  readonly uri: string;
  readonly byteLength: number;
  /** Lowercase hex SHA-256 of the file contents. */
  readonly sha256: string;
}

export function isAssetRef(value: unknown): value is AssetRef {
  return (
    isRecord(value) &&
    isRelativeUriReference(value['uri']) &&
    isNonNegativeInteger(value['byteLength']) &&
    isSha256Hex(value['sha256'])
  );
}

/** Container format for tile geometry. Both are glTF 2.0; GLB is the packed form. */
export const TILE_GEOMETRY_FORMATS = ['glb', 'gltf'] as const;
export type TileGeometryFormat = (typeof TILE_GEOMETRY_FORMATS)[number];

/**
 * Geometry compression applied by the bake.
 *
 * `meshopt` is the default per ENGINE.md — for geometry this simple it beats Draco on
 * size and decodes considerably faster, and decode time is what the streamer feels.
 */
export const TILE_GEOMETRY_COMPRESSIONS = ['none', 'meshopt', 'draco'] as const;
export type TileGeometryCompression = (typeof TILE_GEOMETRY_COMPRESSIONS)[number];

/**
 * How a feature's stable id is recorded inside the geometry file.
 *
 * `gltf-node-extras`: each selectable node carries `extras.grandfunFeatureId` holding a
 * {@link import('./ids.js').SourceFeatureId}. This is what lets the editor raycast a
 * building and know which delta target it just picked.
 */
export const TILE_FEATURE_ID_ENCODINGS = ['gltf-node-extras'] as const;
export type TileFeatureIdEncoding = (typeof TILE_FEATURE_ID_ENCODINGS)[number];

/** Tile geometry plus the numbers the performance budget is checked against. */
export interface TileGeometryAsset extends AssetRef {
  readonly format: TileGeometryFormat;
  readonly compression: TileGeometryCompression;
  readonly triangleCount: number;
  /** Draw calls this asset costs when fully resident. Merged tiles should report 1–8. */
  readonly drawCallEstimate: number;
  readonly materialCount: number;
}

export function isTileGeometryAsset(value: unknown): value is TileGeometryAsset {
  if (!isRecord(value) || !isAssetRef(value)) return false;
  return (
    isOneOf(value['format'], TILE_GEOMETRY_FORMATS) &&
    isOneOf(value['compression'], TILE_GEOMETRY_COMPRESSIONS) &&
    isNonNegativeInteger(value['triangleCount']) &&
    isNonNegativeInteger(value['drawCallEstimate']) &&
    isNonNegativeInteger(value['materialCount'])
  );
}

/**
 * The neighbourhood facade atlas a tile's buildings sample from.
 *
 * One atlas shared across a neighbourhood is what allows every background building in a
 * tile to merge into a single BufferGeometry.
 */
export const TILE_TEXTURE_FORMATS = ['ktx2', 'png', 'jpeg'] as const;
export type TileTextureFormat = (typeof TILE_TEXTURE_FORMATS)[number];

export interface TileAtlasRef extends AssetRef {
  readonly atlasId: string;
  readonly format: TileTextureFormat;
  readonly widthPx: number;
  readonly heightPx: number;
}

export function isTileAtlasRef(value: unknown): value is TileAtlasRef {
  if (!isRecord(value) || !isAssetRef(value)) return false;
  return (
    isNonEmptyString(value['atlasId']) &&
    isOneOf(value['format'], TILE_TEXTURE_FORMATS) &&
    isNonNegativeInteger(value['widthPx']) &&
    isNonNegativeInteger(value['heightPx'])
  );
}

// ---------------------------------------------------------------------------
// LOD rings
// ---------------------------------------------------------------------------

/**
 * Detail ring, per ENGINE.md:
 *
 * | Ring | Radius  | Content                                    |
 * |------|---------|--------------------------------------------|
 * | 0    | 750 m   | Full detail, collision on, props on         |
 * | 1    | 1.5 km  | LOD1 geometry, no props, no collision       |
 * | 2    | beyond  | Skyline imposter billboards only            |
 */
export const TILE_LOD_RINGS = [0, 1, 2] as const;
export type TileLodRing = (typeof TILE_LOD_RINGS)[number];

export interface TileLodEntry {
  readonly ring: TileLodRing;
  readonly geometry: TileGeometryAsset;
  /** Whether this LOD carries collision geometry. Only ring 0 should. */
  readonly hasCollision: boolean;
  /** Whether instanced props are placed at this LOD. Only ring 0 should. */
  readonly hasProps: boolean;
}

function isTileLodRing(value: unknown): value is TileLodRing {
  return value === 0 || value === 1 || value === 2;
}

export function isTileLodEntry(value: unknown): value is TileLodEntry {
  return (
    isRecord(value) &&
    isTileLodRing(value['ring']) &&
    isTileGeometryAsset(value['geometry']) &&
    typeof value['hasCollision'] === 'boolean' &&
    typeof value['hasProps'] === 'boolean'
  );
}

// ---------------------------------------------------------------------------
// Instanced props
// ---------------------------------------------------------------------------

/**
 * One placement of an instanced model.
 *
 * Yaw-only rotation and uniform scale, on purpose: street lamps, hydrants, trees and
 * signs stand upright, and constraining the placement to 5 floats keeps a tile's props
 * measured in kilobytes rather than megabytes. Anything needing a full rotation is not
 * a prop — it is geometry, or an editor `add` delta.
 */
export interface InstancePlacement {
  readonly position: LocalPosition;
  readonly yawRad: number;
  readonly scale: number;
}

export function isInstancePlacement(value: unknown): value is InstancePlacement {
  return (
    isRecord(value) &&
    isVec3(value['position']) &&
    isFiniteNumber(value['yawRad']) &&
    isPositiveNumber(value['scale'])
  );
}

/**
 * Binary placement layout: 5 little-endian float32 per instance —
 * `x, y, z, yawRad, scale`. 20 bytes each, no padding.
 */
export const INSTANCE_PLACEMENT_BINARY_LAYOUTS = ['f32-xyz-yaw-scale'] as const;
export type InstancePlacementBinaryLayout = (typeof INSTANCE_PLACEMENT_BINARY_LAYOUTS)[number];

export const INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES = 20;

/** Small sets ride inside the manifest; large ones get their own binary file. */
export interface TileInstanceSetInline {
  readonly kind: 'inline';
  readonly modelId: ModelId;
  readonly count: number;
  readonly placements: readonly InstancePlacement[];
}

export interface TileInstanceSetBinary {
  readonly kind: 'binary';
  readonly modelId: ModelId;
  readonly count: number;
  readonly layout: InstancePlacementBinaryLayout;
  readonly asset: AssetRef;
}

export type TileInstanceSet = TileInstanceSetInline | TileInstanceSetBinary;

export function isTileInstanceSet(value: unknown): value is TileInstanceSet {
  if (!isRecord(value)) return false;
  const count = value['count'];
  if (!isModelId(value['modelId']) || !isNonNegativeInteger(count)) return false;

  if (value['kind'] === 'inline') {
    const placements = value['placements'];
    return isArrayOf(placements, isInstancePlacement) && placements.length === count;
  }
  if (value['kind'] === 'binary') {
    const asset = value['asset'];
    return (
      isOneOf(value['layout'], INSTANCE_PLACEMENT_BINARY_LAYOUTS) &&
      isAssetRef(asset) &&
      asset.byteLength === count * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES
    );
  }
  return false;
}

// ---------------------------------------------------------------------------
// Budget reporting
// ---------------------------------------------------------------------------

/**
 * What this tile costs. Reported by the bake so CI can fail a tile that blows the
 * budget without having to render it.
 */
export interface TileBudgetReport {
  readonly triangleCount: number;
  readonly drawCallEstimate: number;
  readonly materialCount: number;
  readonly textureByteLength: number;
  /** Sum of every asset referenced by this manifest, including the manifest's own size. */
  readonly totalByteLength: number;
}

export function isTileBudgetReport(value: unknown): value is TileBudgetReport {
  return (
    isRecord(value) &&
    isNonNegativeInteger(value['triangleCount']) &&
    isNonNegativeInteger(value['drawCallEstimate']) &&
    isNonNegativeInteger(value['materialCount']) &&
    isNonNegativeInteger(value['textureByteLength']) &&
    isNonNegativeInteger(value['totalByteLength'])
  );
}

// ---------------------------------------------------------------------------
// The manifests
// ---------------------------------------------------------------------------

/** Everything the runtime needs to know about one 250 m tile. */
export interface TileManifest {
  readonly schemaVersion: typeof TILE_SCHEMA_VERSION;
  readonly contractVersion: string;
  readonly tileId: TileId;
  readonly coord: TileCoord;
  readonly tileSizeM: number;
  /** Geometry inside the LOD assets is expressed relative to this point. */
  readonly originLocal: LocalPosition;
  readonly bounds: TileBounds;
  /** `null` outside the named neighbourhoods, e.g. open water. */
  readonly neighborhood: string | null;
  /**
   * Increments on every re-bake of this tile. Edit deltas record the revision they were
   * authored against so a re-apply can be audited, but they are never invalidated by it.
   */
  readonly bakeRevision: number;
  readonly bakedAt: string;
  /** At least one entry; rings are unique and ascending. */
  readonly lods: readonly TileLodEntry[];
  readonly atlas: TileAtlasRef | null;
  readonly instanceSets: readonly TileInstanceSet[];
  readonly featureIdEncoding: TileFeatureIdEncoding;
  readonly budget: TileBudgetReport;
  /** Licence and origin of every upstream dataset that contributed to this tile. */
  readonly dataSources: readonly AssetProvenance[];
}

export function isTileManifest(value: unknown): value is TileManifest {
  if (!isRecord(value)) return false;
  if (value['schemaVersion'] !== TILE_SCHEMA_VERSION) return false;
  if (!isNonEmptyString(value['contractVersion'])) return false;
  const tileId = value['tileId'];
  const coord = value['coord'];
  if (!isTileId(tileId) || !isTileCoord(coord)) return false;
  if (tileIdFromCoord(coord) !== tileId) return false;
  if (!isPositiveNumber(value['tileSizeM'])) return false;
  if (!isVec3(value['originLocal']) || !isTileBounds(value['bounds'])) return false;
  if (!isNullOr(value['neighborhood'], isNonEmptyString)) return false;
  if (!isNonNegativeInteger(value['bakeRevision'])) return false;
  if (!isIsoTimestamp(value['bakedAt'])) return false;
  if (!isOneOf(value['featureIdEncoding'], TILE_FEATURE_ID_ENCODINGS)) return false;
  if (!isTileBudgetReport(value['budget'])) return false;
  if (!isNullOr(value['atlas'], isTileAtlasRef)) return false;
  if (!isArrayOf(value['instanceSets'], isTileInstanceSet)) return false;
  if (!isArrayOf(value['dataSources'], isAssetProvenance)) return false;

  const lods = value['lods'];
  if (!isArrayOf(lods, isTileLodEntry) || lods.length === 0) return false;
  for (let index = 1; index < lods.length; index += 1) {
    const previous = lods[index - 1];
    const current = lods[index];
    if (previous === undefined || current === undefined) return false;
    if (previous.ring >= current.ring) return false;
  }
  return true;
}

/** One row of the tile index. Enough to plan a download without fetching the manifest. */
export interface TileSetEntry {
  readonly tileId: TileId;
  readonly coord: TileCoord;
  /** Relative to {@link TileSetManifest.baseUri}. */
  readonly manifestUri: string;
  readonly lodRings: readonly TileLodRing[];
  /** Total bytes for this tile at every LOD. */
  readonly byteLength: number;
}

export function isTileSetEntry(value: unknown): value is TileSetEntry {
  if (!isRecord(value)) return false;
  const tileId = value['tileId'];
  const coord = value['coord'];
  return (
    isTileId(tileId) &&
    isTileCoord(coord) &&
    tileIdFromCoord(coord) === tileId &&
    isRelativeUriReference(value['manifestUri']) &&
    isArrayOf(value['lodRings'], isTileLodRing) &&
    isNonNegativeInteger(value['byteLength'])
  );
}

/**
 * The index of a whole bake.
 *
 * `baseUri` is the single point where a hosting decision enters the system. Everything
 * else is relative, so moving from one object store to another is a one-field change.
 */
export interface TileSetManifest {
  readonly schemaVersion: typeof TILE_SCHEMA_VERSION;
  readonly contractVersion: string;
  readonly name: string;
  /** The geodetic anchor of the local frame this bake was produced in. */
  readonly origin: GeodeticCoordinate;
  readonly tileSizeM: number;
  readonly bakeRevision: number;
  readonly bakedAt: string;
  readonly baseUri: string;
  readonly tiles: readonly TileSetEntry[];
}

export function isTileSetManifest(value: unknown): value is TileSetManifest {
  return (
    isRecord(value) &&
    value['schemaVersion'] === TILE_SCHEMA_VERSION &&
    isNonEmptyString(value['contractVersion']) &&
    isNonEmptyString(value['name']) &&
    isGeodeticCoordinate(value['origin']) &&
    isPositiveNumber(value['tileSizeM']) &&
    isNonNegativeInteger(value['bakeRevision']) &&
    isIsoTimestamp(value['bakedAt']) &&
    isBaseUri(value['baseUri']) &&
    isArrayOf(value['tiles'], isTileSetEntry)
  );
}

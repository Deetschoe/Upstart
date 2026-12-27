/**
 * The bake: a scene in, a directory of static files out.
 *
 * Split in two on purpose. {@link bakeScene} is pure — it takes a scene and returns every
 * byte the bake would write, without touching a disk — and {@link runBake} is the thin
 * layer that reads the sources, calls it, and writes. The determinism test bakes twice
 * through the pure half and compares digests, which is a much stronger check than diffing
 * two output directories and a much faster one.
 *
 * ## What lands on disk
 *
 *     bake/tileset.json                     the only filename the runtime hard-codes
 *     bake/sources.json                     provenance; not read by the runtime
 *     bake/tiles/<tileId>/manifest.json
 *     bake/tiles/<tileId>/lod0.glb
 *     bake/tiles/<tileId>/lod1.glb
 *     bake/tiles/<tileId>/props-<modelId>.bin
 *
 * Every `uri` in the output is relative to `TileSetManifest.baseUri`, which defaults to
 * `'./'` — the bake root resolved against wherever `tileset.json` was fetched from. That
 * makes the directory movable: copy it to an object store, serve it from a subdirectory,
 * or open it from a `file://` path, and nothing inside needs rewriting. `--base-uri`
 * overrides it for a deployment that serves geometry from a different host than the index.
 *
 * ## Ordering
 *
 * Tiles are baked in `AOI.tiles` order, which is row-major by (z, x). The tile set's
 * `tiles` array is in that order, files are written in that order, and the report lists
 * them in that order — so a diff between two bakes is a diff of content, never of
 * sequence.
 */

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  CONTRACT_VERSION,
  SF_LOCAL_ORIGIN,
  TILE_SCHEMA_VERSION,
  TILE_SIZE_M,
  isTileSetManifest,
} from '@upstart/shared';
import type { TileSetEntry, TileSetManifest } from '@upstart/shared';
import { AOI } from '../config/aoi.js';
import { BudgetError, OutputError, UsageError } from '../core/errors.js';
import { BAKE_DIR, writeFileEnsured } from '../core/paths.js';
import { encodeJson } from '../core/json.js';
import { detail, formatBytes, formatCount, heading, info, warn } from '../core/log.js';
import { buildScene } from '../model/scene.js';
import { bakeTile } from './tile.js';
import type { BakedFile, BakedTile, BudgetViolation } from './tile.js';
import type { Scene, SceneOptions } from '../model/scene.js';

/**
 * Stamped into every GLB's `asset.generator` and into `sources.json`.
 *
 * Version-pinned by hand rather than read from `package.json`: the string is part of the
 * output bytes, and a bake whose digests changed because a dependency bump touched an
 * unrelated version field would be indistinguishable from one whose geometry changed.
 */
// The name from before Upstart, kept so a new bake still matches the shipped one byte for byte.
export const BAKE_GENERATOR = 'grandfun-pipeline 0.1.0';

/** Default value of `TileSetManifest.baseUri`. Relative, and legal per `isBaseUri`. */
export const DEFAULT_BASE_URI = './';

export const TILESET_FILENAME = 'tileset.json';
export const SOURCES_FILENAME = 'sources.json';

export interface BakeTotals {
  readonly tileCount: number;
  readonly buildingCount: number;
  /** Centreline metres of road actually ribboned, summed over tiles after clipping. */
  readonly roadLengthM: number;
  readonly terrainTriangles: number;
  readonly roadTriangles: number;
  readonly buildingTriangles: number;
  readonly ring0Triangles: number;
  readonly ring1Triangles: number;
  readonly propCount: number;
  readonly geometryByteLength: number;
  readonly instanceByteLength: number;
  readonly manifestByteLength: number;
  /** Every file in the bake, `tileset.json` and `sources.json` included. */
  readonly totalByteLength: number;
  readonly largestTileByteLength: number;
  readonly largestTileId: string;
  readonly fileCount: number;
}

export interface Bake {
  readonly tileset: TileSetManifest;
  readonly tiles: readonly BakedTile[];
  /** Everything to write, in write order, with uris relative to the bake root. */
  readonly files: readonly BakedFile[];
  readonly totals: BakeTotals;
  readonly violations: readonly BudgetViolation[];
}

export interface BakePlanOptions {
  readonly baseUri?: string;
}

export interface RunBakeOptions extends BakePlanOptions, SceneOptions {
  /** Defaults to `pipeline/out/mission16th/bake`. */
  readonly bakeDir?: string;
  /** Report overruns and write anyway. Off by default: a blown budget is a failed bake. */
  readonly allowOverBudget?: boolean;
}

export interface BakeRun {
  readonly scene: Scene;
  readonly bake: Bake;
  readonly bakeDir: string;
  readonly bytesWritten: number;
}

function totalsFor(tiles: readonly BakedTile[], files: readonly BakedFile[]): BakeTotals {
  let buildingCount = 0;
  let roadLengthM = 0;
  let terrainTriangles = 0;
  let roadTriangles = 0;
  let buildingTriangles = 0;
  let ring0Triangles = 0;
  let ring1Triangles = 0;
  let propCount = 0;
  let geometryByteLength = 0;
  let instanceByteLength = 0;
  let manifestByteLength = 0;
  let largestTileByteLength = 0;
  let largestTileId = '';

  for (const tile of tiles) {
    const stats = tile.stats;
    buildingCount += stats.buildingCount;
    roadLengthM += stats.roadLengthM;
    propCount += stats.propCount;
    instanceByteLength += stats.instanceByteLength;
    manifestByteLength += stats.manifestByteLength;
    for (const ring of stats.rings) {
      terrainTriangles += ring.terrainTriangles;
      roadTriangles += ring.roadTriangles;
      buildingTriangles += ring.buildingTriangles;
      geometryByteLength += ring.byteLength;
      if (ring.ring === 0) ring0Triangles += ring.triangleCount;
      else ring1Triangles += ring.triangleCount;
    }
    if (stats.totalByteLength > largestTileByteLength) {
      largestTileByteLength = stats.totalByteLength;
      largestTileId = stats.tileId;
    }
  }

  let totalByteLength = 0;
  for (const file of files) totalByteLength += file.bytes.byteLength;

  return {
    tileCount: tiles.length,
    buildingCount,
    roadLengthM,
    terrainTriangles,
    roadTriangles,
    buildingTriangles,
    ring0Triangles,
    ring1Triangles,
    propCount,
    geometryByteLength,
    instanceByteLength,
    manifestByteLength,
    totalByteLength,
    largestTileByteLength,
    largestTileId,
    fileCount: files.length,
  };
}

/** The provenance document. Human-facing and machine-readable; the runtime never reads it. */
function sourcesDocument(scene: Scene): Uint8Array {
  return encodeJson({
    schemaVersion: 1,
    generator: BAKE_GENERATOR,
    area: scene.lock.area,
    bakeRevision: scene.bakeRevision,
    bakedAt: scene.bakedAt,
    fetchFootprint: scene.lock.fetchFootprint,
    fetchBounds: AOI.fetchBounds,
    localOrigin: SF_LOCAL_ORIGIN,
    // The lock verbatim, minus nothing: url, licence, retrieval date, digest and the
    // dataset's own version stamp. This is the answer to "where did this building come
    // from and may we ship it", and it is written next to the geometry rather than in a
    // wiki that will not travel with the bake.
    sources: scene.lock.sources,
    provenance: scene.provenance,
  });
}

/**
 * Bakes every tile in the area of interest. Pure: allocates bytes, writes nothing.
 *
 * Budget overruns are collected onto {@link Bake.violations} rather than thrown, so one
 * run reports every failing tile instead of the first one.
 */
export function bakeScene(scene: Scene, options: BakePlanOptions = {}): Bake {
  const baseUri = options.baseUri ?? DEFAULT_BASE_URI;

  const tiles: BakedTile[] = [];
  const entries: TileSetEntry[] = [];
  const files: BakedFile[] = [];
  const violations: BudgetViolation[] = [];

  for (const coord of AOI.tiles) {
    const tile = bakeTile(scene, coord, BAKE_GENERATOR);
    tiles.push(tile);
    entries.push(tile.entry);
    files.push(...tile.files);
    violations.push(...tile.violations);
  }

  const tileset: TileSetManifest = {
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: CONTRACT_VERSION,
    name: AOI.name,
    // The geodetic anchor of the frame, not the centre of the bake. A consumer needs this
    // to place the local frame on the globe; it is the one place latitude and longitude
    // are allowed to appear, because `TileSetManifest.origin` is typed to require them.
    origin: SF_LOCAL_ORIGIN,
    tileSizeM: TILE_SIZE_M,
    bakeRevision: scene.bakeRevision,
    bakedAt: scene.bakedAt,
    baseUri,
    tiles: entries,
  };

  if (!isTileSetManifest(tileset)) {
    // Unreachable unless the contract changed under us, which is exactly when a silent
    // pass would be most expensive: the guard is the contract's own.
    throw new OutputError(
      'the assembled tileset.json does not satisfy isTileSetManifest; the shared contract ' +
        'has changed shape since this bake was written',
    );
  }

  // Written last so the index cannot exist without the tiles it indexes, and read first by
  // everything downstream.
  files.push({ uri: SOURCES_FILENAME, bytes: sourcesDocument(scene) });
  files.push({ uri: TILESET_FILENAME, bytes: encodeJson(tileset) });

  return { tileset, tiles, files, totals: totalsFor(tiles, files), violations };
}

/**
 * Empties a previous bake.
 *
 * A bake that merely overwrites leaves any tile the AOI no longer covers sitting in the
 * directory, where it validates fine, is absent from `tileset.json`, and quietly inflates
 * every "output bytes" figure. The guard on the path name is because this function calls
 * a recursive delete and the only acceptable number of ways to point that at a source tree
 * is zero.
 */
function clearBakeDir(bakeDir: string): void {
  if (!bakeDir.endsWith('bake')) {
    throw new UsageError(
      `refusing to clear "${bakeDir}": a bake directory must be named "bake", so that this ` +
        'recursive delete cannot be aimed at anything else',
    );
  }
  rmSync(bakeDir, { recursive: true, force: true });
}

/** Reads the pinned sources, bakes, and writes the directory. */
export function runBake(options: RunBakeOptions = {}): BakeRun {
  const bakeDir = options.bakeDir ?? BAKE_DIR;

  heading('Reading pinned sources');
  const scene = buildScene({
    ...(options.cacheDir === undefined ? {} : { cacheDir: options.cacheDir }),
    ...(options.lockPath === undefined ? {} : { lockPath: options.lockPath }),
  });
  detail(
    `${formatCount(scene.buildings.buildings.length)} buildings, ` +
      `${formatCount(scene.roads.length)} road ways, ` +
      `${formatCount(scene.props.placements.length)} props, ` +
      `DEM ${scene.stats.demMinHeightM.toFixed(2)}–${scene.stats.demMaxHeightM.toFixed(2)} m`,
  );
  detail(`bake revision ${String(scene.bakeRevision)}, source date ${scene.bakedAt}`);

  heading(`Baking ${formatCount(AOI.tiles.length)} tiles`);
  const bake = bakeScene(scene, {
    ...(options.baseUri === undefined ? {} : { baseUri: options.baseUri }),
  });
  for (const tile of bake.tiles) {
    const ring0 = tile.stats.rings[0];
    const ring1 = tile.stats.rings[1];
    detail(
      `${tile.tileId}  ` +
        `${formatCount(tile.stats.buildingCount).padStart(4)} bldg  ` +
        `${formatCount(ring0?.triangleCount ?? 0).padStart(6)}/` +
        `${formatCount(ring1?.triangleCount ?? 0)} tris  ` +
        `${formatBytes(tile.stats.totalByteLength)}`,
    );
  }

  heading('Writing');
  clearBakeDir(bakeDir);
  let bytesWritten = 0;
  for (const file of bake.files) {
    // Uris are always forward-slashed; the filesystem path is not.
    bytesWritten += writeFileEnsured(join(bakeDir, ...file.uri.split('/')), file.bytes);
  }
  info(`${formatCount(bake.files.length)} files, ${formatBytes(bytesWritten)} in ${bakeDir}`);

  if (bake.violations.length > 0) {
    for (const violation of bake.violations) {
      warn(
        `${violation.tileId}: ${violation.subject} ${formatCount(violation.measured)} ` +
          `${violation.unit} exceeds the budget of ${formatCount(violation.limit)}`,
      );
    }
    if (options.allowOverBudget !== true) {
      const worst = bake.violations.reduce((a, b) =>
        b.measured / b.limit > a.measured / a.limit ? b : a,
      );
      // The files are already on disk. That is deliberate: an over-budget bake is exactly
      // the one worth looking at in a viewer, and deleting the evidence to make the
      // failure tidier would help nobody.
      throw new BudgetError(
        `${worst.tileId} ${worst.subject} (${String(bake.violations.length)} violation` +
          `${bake.violations.length === 1 ? '' : 's'} in total; the bake was written anyway ` +
          'so it can be inspected — re-run with --allow-over-budget to exit zero)',
        worst.measured,
        worst.limit,
        worst.unit,
      );
    }
  }

  return { scene, bake, bakeDir, bytesWritten };
}

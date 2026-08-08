/**
 * Validating a bake directory, from the outside.
 *
 * This reads the files as bytes off the disk and checks them against the contract, exactly
 * as a runtime would: it does not consult the objects the bake held in memory, and it does
 * not import anything from `bake/`. That is the whole point — a validator that shares the
 * writer's assumptions can only find bugs the writer already knew about.
 *
 * What it enforces:
 *
 *  1. `tileset.json` parses and satisfies `isTileSetManifest`.
 *  2. Every entry's manifest parses, satisfies `isTileManifest`, and agrees with the entry.
 *  3. Every declared `byteLength` equals the file's real length and every `sha256` equals
 *     its real digest. `createHttpTileSource` treats a mismatch as a hard error, so an
 *     inexact digest is a bake that cannot load, not a cosmetic defect.
 *  4. Every GLB unpacks, its glTF is structurally coherent, and its reported
 *     `triangleCount`, `drawCallEstimate` and `materialCount` match what is in the file.
 *  5. Geometry lies inside the bounds the manifest advertises, once the tile origin is
 *     added back — a streamer culls on those bounds before it has the geometry.
 *  6. Instance buffers are exactly `count × 20` bytes.
 *  7. No key anywhere in a tile manifest looks like a latitude or a longitude.
 *  8. Nothing in the directory is unreferenced, and nothing referenced is missing.
 *
 * Problems are accumulated, not thrown. One run tells you everything that is wrong.
 *
 * They come back in two lists. `problems` is contract violations — the bake will not load.
 * `overruns` is performance-target violations — the bake loads fine and costs too much.
 * Only the first list makes `assertBakeValid` throw; see `ProblemSeverity`.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import {
  CONTRACT_VERSION,
  TILE_SIZE_M,
  isSourceFeatureId,
  isTileManifest,
  isTileSetManifest,
  tileFootprint,
  tileIdFromCoord,
  tileOriginLocal,
} from '@grandfun/shared';
import type { TileManifest, TileSetManifest } from '@grandfun/shared';
import {
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from '../config/budgets.js';
import { BAKE_DIR } from '../core/paths.js';
import { OutputError } from '../core/errors.js';
import { decodeJson } from '../core/json.js';
import { sha256Hex } from '../core/hash.js';
import { unpackGlb } from '../gltf/glb.js';
import { decodeGltfJson } from '../gltf/document.js';

/** Slack allowed when comparing declared bounds against f32 accessor extents, in metres. */
const BOUNDS_TOLERANCE_M = 0.02;

/**
 * Keys that must never appear in anything the runtime reads.
 *
 * Keys, not values. A provenance record's `sourceUrl` legitimately contains a bounding box
 * in degrees — that is the citation, and removing it would make the bake less honest, not
 * more compliant. What the rule forbids is a *coordinate* reaching the runtime in degrees,
 * and a coordinate has to live under a name.
 */
const GEODETIC_KEY_PATTERN = /lat|lon|lng/i;

/**
 * Why a problem is a problem.
 *
 * These are not two shades of the same thing. `malformed` means the bake violates the
 * contract: a digest that does not match, an accessor that runs off the end of its buffer
 * view, a node with no bucket. The runtime cannot load it, and no amount of tuning will
 * change that.
 *
 * `over-budget` means the bake is entirely well-formed and simply costs more than the
 * performance targets in `config/budgets.ts` allow. Those targets are this pipeline's own
 * arithmetic, not the tile contract — the engine will load an over-budget tile perfectly
 * happily and then miss frame. Collapsing the two would mean a bake that is 3 % over on
 * triangles reports the same way as one with a corrupt buffer, and — worse — would stop
 * the load test from ever running, so "does this load?" could not be answered until "is
 * this fast enough?" was already yes.
 */
export type ProblemSeverity = 'malformed' | 'over-budget';

export interface ValidationProblem {
  /** Where the problem is: a file path, or a path plus a JSON pointer. */
  readonly locator: string;
  readonly reason: string;
  readonly severity: ProblemSeverity;
}

export interface ValidationResult {
  readonly bakeDir: string;
  readonly tileCount: number;
  /** Geometry files plus instance buffers, i.e. everything with a declared digest. */
  readonly assetCount: number;
  readonly byteLength: number;
  /** Contract violations. A non-empty list means the bake is not loadable. */
  readonly problems: readonly ValidationProblem[];
  /** Performance-target overruns. The bake still loads; it will just cost too much. */
  readonly overruns: readonly ValidationProblem[];
}

/**
 * What the checks below push into.
 *
 * `severity` is optional here and defaults to `malformed` when the list is finalised, so a
 * new check is a contract violation unless its author says otherwise. That is the safe
 * direction: forgetting the field cannot quietly downgrade a corrupt buffer into a
 * performance note.
 */
interface RawProblem {
  readonly locator: string;
  readonly reason: string;
  readonly severity?: ProblemSeverity;
}

// --- Small typed readers over `unknown` -------------------------------------
// The validator parses files it must assume are hostile, so nothing here casts.

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Recursively lists files under `dir`, as posix-style paths relative to it. */
function listFiles(dir: string): string[] {
  const found: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    )) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else found.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return found;
}

/** True when a relative uri stays inside the bake root once normalised. */
function staysInside(uri: string): boolean {
  const normalised = posix.normalize(uri);
  return !normalised.startsWith('..') && !normalised.startsWith('/');
}

/** Reports every key in a JSON tree that looks geodetic. */
function findGeodeticKeys(value: unknown, path: string, into: string[]): void {
  const record = asRecord(value);
  if (record !== null) {
    for (const [key, child] of Object.entries(record)) {
      if (GEODETIC_KEY_PATTERN.test(key)) into.push(`${path}.${key}`);
      findGeodeticKeys(child, `${path}.${key}`, into);
    }
    return;
  }
  const array = asArray(value);
  if (array !== null) {
    for (let index = 0; index < array.length; index += 1) {
      findGeodeticKeys(array[index], `${path}[${String(index)}]`, into);
    }
  }
}

interface GlbFacts {
  readonly triangleCount: number;
  readonly materialCount: number;
  readonly drawCallEstimate: number;
  readonly nodeCount: number;
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

const COMPONENT_SIZES: Readonly<Record<number, number>> = {
  5120: 1,
  5121: 1,
  5122: 2,
  5123: 2,
  5125: 4,
  5126: 4,
};

const TYPE_COMPONENTS: Readonly<Record<string, number>> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT4: 16,
};

/**
 * Reads a GLB and returns what is actually in it.
 *
 * Everything the manifest claims about a geometry asset is then compared against this,
 * rather than against the number the bake happened to remember.
 */
function inspectGlb(bytes: Uint8Array, locator: string, problems: RawProblem[]): GlbFacts | null {
  let json: Uint8Array;
  let binary: Uint8Array;
  try {
    const unpacked = unpackGlb(bytes, locator);
    json = unpacked.json;
    binary = unpacked.binary;
  } catch (error) {
    problems.push({
      locator,
      reason: `not a readable GLB: ${error instanceof Error ? error.message : String(error)}`,
    });
    return null;
  }

  const document = asRecord(decodeGltfJson(json));
  if (document === null) {
    problems.push({ locator, reason: 'the JSON chunk is not an object' });
    return null;
  }

  const asset = asRecord(document['asset']);
  if (asset === null || asset['version'] !== '2.0') {
    problems.push({ locator, reason: 'asset.version is not "2.0"' });
  }

  const accessors = asArray(document['accessors']) ?? [];
  const bufferViews = asArray(document['bufferViews']) ?? [];
  const buffers = asArray(document['buffers']) ?? [];
  const meshes = asArray(document['meshes']) ?? [];
  const nodes = asArray(document['nodes']) ?? [];
  const materials = asArray(document['materials']) ?? [];

  const buffer0 = asRecord(buffers[0]);
  const declaredBufferBytes = buffer0 === null ? null : asNumber(buffer0['byteLength']);
  if (declaredBufferBytes !== binary.byteLength) {
    problems.push({
      locator,
      reason:
        `buffers[0].byteLength is ${String(declaredBufferBytes)} but the BIN chunk carries ` +
        `${String(binary.byteLength)} bytes`,
    });
  }

  // Every accessor must fit inside its buffer view, and every view inside the buffer.
  for (let index = 0; index < accessors.length; index += 1) {
    const accessor = asRecord(accessors[index]);
    if (accessor === null) {
      problems.push({ locator, reason: `accessors[${String(index)}] is not an object` });
      continue;
    }
    const viewIndex = asNumber(accessor['bufferView']);
    const count = asNumber(accessor['count']);
    const componentType = asNumber(accessor['componentType']);
    const type = accessor['type'];
    if (
      viewIndex === null ||
      count === null ||
      componentType === null ||
      typeof type !== 'string'
    ) {
      problems.push({ locator, reason: `accessors[${String(index)}] is missing required fields` });
      continue;
    }
    const view = asRecord(bufferViews[viewIndex]);
    if (view === null) {
      problems.push({
        locator,
        reason: `accessors[${String(index)}] points at bufferView ${String(viewIndex)}, which does not exist`,
      });
      continue;
    }
    const elementBytes = (COMPONENT_SIZES[componentType] ?? 0) * (TYPE_COMPONENTS[type] ?? 0);
    if (elementBytes === 0) {
      problems.push({
        locator,
        reason: `accessors[${String(index)}] has an unknown componentType/type pair`,
      });
      continue;
    }
    const offset = asNumber(accessor['byteOffset']) ?? 0;
    const viewOffset = asNumber(view['byteOffset']) ?? 0;
    const viewBytes = asNumber(view['byteLength']) ?? 0;
    if (offset + count * elementBytes > viewBytes) {
      problems.push({
        locator,
        reason:
          `accessors[${String(index)}] reads ${String(offset + count * elementBytes)} bytes from a ` +
          `${String(viewBytes)}-byte bufferView`,
      });
    }
    if (viewOffset + viewBytes > binary.byteLength) {
      problems.push({
        locator,
        reason: `bufferViews[${String(viewIndex)}] runs past the end of the BIN chunk`,
      });
    }
  }

  let triangleCount = 0;
  let merged = 0;
  let batched = 0;
  const min: [number, number, number] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ];
  const max: [number, number, number] = [
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];

  for (let index = 0; index < nodes.length; index += 1) {
    const node = asRecord(nodes[index]);
    if (node === null) {
      problems.push({ locator, reason: `nodes[${String(index)}] is not an object` });
      continue;
    }
    const extras = asRecord(node['extras']);
    const bucket = extras === null ? undefined : extras['grandfunBucket'];
    if (bucket === 'merged') merged += 1;
    else if (bucket === 'batched') batched += 1;
    else {
      problems.push({
        locator,
        reason:
          `nodes[${String(index)}].extras.grandfunBucket is ${JSON.stringify(bucket)}; every node ` +
          'must declare "merged" or "batched" — there is no fourth bucket',
      });
    }
    if (bucket === 'batched') {
      const featureId = extras === null ? undefined : extras['grandfunFeatureId'];
      if (!isSourceFeatureId(featureId)) {
        problems.push({
          locator,
          reason:
            `nodes[${String(index)}] is batched but carries no valid extras.grandfunFeatureId; ` +
            'the manifest declares featureIdEncoding "gltf-node-extras"',
        });
      }
    }

    const meshIndex = asNumber(node['mesh']);
    const mesh = meshIndex === null ? null : asRecord(meshes[meshIndex]);
    if (mesh === null) {
      problems.push({ locator, reason: `nodes[${String(index)}] references no valid mesh` });
      continue;
    }
    for (const rawPrimitive of asArray(mesh['primitives']) ?? []) {
      const primitive = asRecord(rawPrimitive);
      if (primitive === null) continue;
      const mode = asNumber(primitive['mode']) ?? 4;
      if (mode !== 4) {
        problems.push({
          locator,
          reason: `nodes[${String(index)}] draws in mode ${String(mode)}, not TRIANGLES`,
        });
      }
      const indicesIndex = asNumber(primitive['indices']);
      const indexAccessor = indicesIndex === null ? null : asRecord(accessors[indicesIndex]);
      const indexCount = indexAccessor === null ? null : asNumber(indexAccessor['count']);
      if (indexCount === null || indexCount % 3 !== 0) {
        problems.push({
          locator,
          reason: `nodes[${String(index)}] has an index count of ${String(indexCount)}, not a multiple of three`,
        });
      } else {
        triangleCount += indexCount / 3;
      }

      const attributes = asRecord(primitive['attributes']);
      const positionIndex = attributes === null ? null : asNumber(attributes['POSITION']);
      const positionAccessor = positionIndex === null ? null : asRecord(accessors[positionIndex]);
      if (positionAccessor === null) {
        problems.push({ locator, reason: `nodes[${String(index)}] has no POSITION accessor` });
        continue;
      }
      const accessorMin = asArray(positionAccessor['min']);
      const accessorMax = asArray(positionAccessor['max']);
      if (accessorMin === null || accessorMax === null) {
        problems.push({
          locator,
          reason: `nodes[${String(index)}]'s POSITION accessor declares no min/max`,
        });
        continue;
      }
      for (let axis = 0; axis < 3; axis += 1) {
        const low = asNumber(accessorMin[axis]);
        const high = asNumber(accessorMax[axis]);
        if (low === null || high === null) {
          problems.push({
            locator,
            reason: `nodes[${String(index)}]'s POSITION min/max is not numeric`,
          });
          continue;
        }
        min[axis] = Math.min(min[axis] ?? low, low);
        max[axis] = Math.max(max[axis] ?? high, high);
      }
    }
  }

  if (merged + batched === 0) {
    problems.push({ locator, reason: 'contains no nodes' });
    return null;
  }

  return {
    triangleCount,
    materialCount: materials.length,
    drawCallEstimate: (merged > 0 ? 1 : 0) + (batched > 0 ? 1 : 0),
    nodeCount: nodes.length,
    min,
    max,
  };
}

interface AssetCheck {
  readonly uri: string;
  readonly byteLength: number;
  readonly sha256: string;
}

/** Verifies a referenced asset exists and matches its declared length and digest. */
function readAsset(bakeDir: string, asset: AssetCheck, problems: RawProblem[]): Uint8Array | null {
  if (!staysInside(asset.uri)) {
    problems.push({ locator: asset.uri, reason: 'uri escapes the bake root' });
    return null;
  }
  const path = join(bakeDir, ...asset.uri.split('/'));
  if (!existsSync(path) || !statSync(path).isFile()) {
    problems.push({ locator: asset.uri, reason: 'referenced but missing from the bake' });
    return null;
  }
  const bytes = new Uint8Array(readFileSync(path));
  if (bytes.byteLength !== asset.byteLength) {
    problems.push({
      locator: asset.uri,
      reason: `declares ${String(asset.byteLength)} bytes but the file is ${String(bytes.byteLength)}`,
    });
  }
  const digest = sha256Hex(bytes);
  if (digest !== asset.sha256) {
    problems.push({
      locator: asset.uri,
      reason: `declares sha256 ${asset.sha256.slice(0, 16)}… but the file hashes to ${digest.slice(0, 16)}…`,
    });
  }
  return bytes;
}

function validateTile(
  bakeDir: string,
  tileset: TileSetManifest,
  entryIndex: number,
  referenced: Set<string>,
  problems: RawProblem[],
): { assets: number } {
  const entry = tileset.tiles[entryIndex];
  if (entry === undefined) return { assets: 0 };
  const locator = entry.manifestUri;

  if (!staysInside(locator)) {
    problems.push({ locator, reason: 'manifestUri escapes the bake root' });
    return { assets: 0 };
  }
  referenced.add(posix.normalize(locator));

  const path = join(bakeDir, ...locator.split('/'));
  if (!existsSync(path)) {
    problems.push({ locator, reason: 'listed in tileset.json but missing from the bake' });
    return { assets: 0 };
  }
  const manifestBytes = new Uint8Array(readFileSync(path));

  let parsed: unknown;
  try {
    parsed = decodeJson(manifestBytes, locator);
  } catch (error) {
    problems.push({
      locator,
      reason: `is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    });
    return { assets: 0 };
  }

  if (!isTileManifest(parsed)) {
    problems.push({ locator, reason: 'does not satisfy isTileManifest' });
    return { assets: 0 };
  }
  const manifest: TileManifest = parsed;

  const geodetic: string[] = [];
  findGeodeticKeys(parsed, '$', geodetic);
  for (const key of geodetic) {
    problems.push({
      locator,
      reason: `${key} looks geodetic; raw latitude and longitude must never reach the runtime`,
    });
  }

  if (manifest.tileId !== entry.tileId) {
    problems.push({
      locator,
      reason: `declares tileId ${manifest.tileId}, indexed as ${entry.tileId}`,
    });
  }
  if (manifest.contractVersion !== CONTRACT_VERSION) {
    problems.push({
      locator,
      reason: `contractVersion ${manifest.contractVersion} differs from the linked ${CONTRACT_VERSION}`,
    });
  }
  if (manifest.tileSizeM !== TILE_SIZE_M) {
    problems.push({
      locator,
      reason: `tileSizeM ${String(manifest.tileSizeM)} is not ${String(TILE_SIZE_M)}`,
    });
  }
  if (manifest.bakeRevision !== tileset.bakeRevision) {
    problems.push({ locator, reason: 'bakeRevision disagrees with tileset.json' });
  }
  if (manifest.bakedAt !== tileset.bakedAt) {
    problems.push({ locator, reason: 'bakedAt disagrees with tileset.json' });
  }
  if (tileIdFromCoord(manifest.coord) !== manifest.tileId) {
    problems.push({ locator, reason: 'coord and tileId disagree' });
  }

  const origin = tileOriginLocal(manifest.coord);
  if (
    manifest.originLocal.x !== origin.x ||
    manifest.originLocal.y !== origin.y ||
    manifest.originLocal.z !== origin.z
  ) {
    problems.push({
      locator,
      reason:
        `originLocal (${String(manifest.originLocal.x)}, ${String(manifest.originLocal.y)}, ` +
        `${String(manifest.originLocal.z)}) is not this tile's grid origin`,
    });
  }

  const footprint = tileFootprint(manifest.coord);
  if (
    manifest.bounds.minX > footprint.minX + BOUNDS_TOLERANCE_M ||
    manifest.bounds.maxX < footprint.maxX - BOUNDS_TOLERANCE_M ||
    manifest.bounds.minZ > footprint.minZ + BOUNDS_TOLERANCE_M ||
    manifest.bounds.maxZ < footprint.maxZ - BOUNDS_TOLERANCE_M
  ) {
    problems.push({ locator, reason: 'bounds do not contain the tile footprint' });
  }

  const rings = manifest.lods.map((lod) => lod.ring);
  if (
    rings.length !== entry.lodRings.length ||
    rings.some((ring, i) => ring !== entry.lodRings[i])
  ) {
    problems.push({ locator, reason: 'lod rings disagree with the tileset entry' });
  }

  let assets = 0;
  let assetBytes = 0;

  for (const lod of manifest.lods) {
    const ringName = `lod ${String(lod.ring)}`;
    referenced.add(posix.normalize(lod.geometry.uri));
    const bytes = readAsset(bakeDir, lod.geometry, problems);
    assets += 1;
    assetBytes += lod.geometry.byteLength;
    if (bytes === null) continue;

    if (lod.geometry.format !== 'glb') {
      problems.push({
        locator: lod.geometry.uri,
        reason: `format is ${lod.geometry.format}, expected glb`,
      });
      continue;
    }
    if (lod.geometry.compression !== 'none') {
      problems.push({
        locator: lod.geometry.uri,
        reason: `declares ${lod.geometry.compression} compression, which this bake does not apply`,
      });
    }

    const facts = inspectGlb(bytes, lod.geometry.uri, problems);
    if (facts === null) continue;

    if (facts.triangleCount !== lod.geometry.triangleCount) {
      problems.push({
        locator: lod.geometry.uri,
        reason:
          `declares ${String(lod.geometry.triangleCount)} triangles; the file contains ` +
          `${String(facts.triangleCount)}`,
      });
    }
    if (facts.materialCount !== lod.geometry.materialCount) {
      problems.push({
        locator: lod.geometry.uri,
        reason:
          `declares ${String(lod.geometry.materialCount)} materials; the file contains ` +
          `${String(facts.materialCount)}`,
      });
    }
    if (facts.drawCallEstimate !== lod.geometry.drawCallEstimate) {
      problems.push({
        locator: lod.geometry.uri,
        reason:
          `declares ${String(lod.geometry.drawCallEstimate)} draw calls; the buckets present imply ` +
          String(facts.drawCallEstimate),
      });
    }

    // Accessor extents are tile-relative; the bounds are absolute.
    const absoluteMin = [
      facts.min[0] + origin.x,
      facts.min[1] + origin.y,
      facts.min[2] + origin.z,
    ] as const;
    const absoluteMax = [
      facts.max[0] + origin.x,
      facts.max[1] + origin.y,
      facts.max[2] + origin.z,
    ] as const;
    const outside =
      absoluteMin[0] < manifest.bounds.minX - BOUNDS_TOLERANCE_M ||
      absoluteMax[0] > manifest.bounds.maxX + BOUNDS_TOLERANCE_M ||
      absoluteMin[1] < manifest.bounds.minY - BOUNDS_TOLERANCE_M ||
      absoluteMax[1] > manifest.bounds.maxY + BOUNDS_TOLERANCE_M ||
      absoluteMin[2] < manifest.bounds.minZ - BOUNDS_TOLERANCE_M ||
      absoluteMax[2] > manifest.bounds.maxZ + BOUNDS_TOLERANCE_M;
    if (outside) {
      problems.push({
        locator: lod.geometry.uri,
        reason: `${ringName} geometry extends outside the bounds the manifest advertises`,
      });
    }

    const triangleLimit = lod.ring === 0 ? TILE_TRIANGLE_BUDGET.ring0 : TILE_TRIANGLE_BUDGET.ring1;
    if (facts.triangleCount > triangleLimit) {
      problems.push({
        locator: lod.geometry.uri,
        reason: `${String(facts.triangleCount)} triangles exceeds the ${ringName} budget of ${String(triangleLimit)}`,
        severity: 'over-budget',
      });
    }
    if (facts.drawCallEstimate > TILE_DRAW_CALL_BUDGET) {
      problems.push({
        locator: lod.geometry.uri,
        reason: `${String(facts.drawCallEstimate)} draw calls exceeds the budget of ${String(TILE_DRAW_CALL_BUDGET)}`,
        severity: 'over-budget',
      });
    }
    if (facts.materialCount > TILE_MATERIAL_BUDGET) {
      problems.push({
        locator: lod.geometry.uri,
        reason: `${String(facts.materialCount)} materials exceeds the budget of ${String(TILE_MATERIAL_BUDGET)}`,
        severity: 'over-budget',
      });
    }
  }

  for (const set of manifest.instanceSets) {
    if (set.kind === 'inline') {
      if (set.placements.length !== set.count) {
        problems.push({
          locator,
          reason: `inline instance set ${set.modelId} declares ${String(set.count)} placements and carries ${String(set.placements.length)}`,
        });
      }
      continue;
    }
    referenced.add(posix.normalize(set.asset.uri));
    assets += 1;
    assetBytes += set.asset.byteLength;
    const bytes = readAsset(bakeDir, set.asset, problems);
    if (bytes === null) continue;
    if (bytes.byteLength !== set.count * 20) {
      problems.push({
        locator: set.asset.uri,
        reason: `${String(bytes.byteLength)} bytes is not ${String(set.count)} × 20`,
      });
    }
  }

  const expectedTotal = assetBytes + manifestBytes.byteLength;
  if (manifest.budget.totalByteLength !== expectedTotal) {
    problems.push({
      locator,
      reason:
        `budget.totalByteLength is ${String(manifest.budget.totalByteLength)} but the assets plus ` +
        `this manifest are ${String(expectedTotal)} bytes`,
    });
  }
  if (manifest.budget.totalByteLength > TILE_BYTE_BUDGET) {
    problems.push({
      locator,
      reason: `${String(manifest.budget.totalByteLength)} bytes exceeds the per-tile budget of ${String(TILE_BYTE_BUDGET)}`,
      severity: 'over-budget',
    });
  }
  if (manifest.budget.textureByteLength !== 0) {
    problems.push({ locator, reason: 'declares texture bytes; this bake ships no textures' });
  }
  const ring0 = manifest.lods.find((lod) => lod.ring === 0);
  if (ring0 !== undefined && manifest.budget.triangleCount !== ring0.geometry.triangleCount) {
    problems.push({
      locator,
      reason: 'budget.triangleCount does not match the ring-0 geometry it is meant to describe',
    });
  }
  if (entry.byteLength !== manifest.budget.totalByteLength) {
    problems.push({
      locator: 'tileset.json',
      reason: `entry for ${entry.tileId} declares ${String(entry.byteLength)} bytes; its manifest says ${String(manifest.budget.totalByteLength)}`,
    });
  }
  if (manifest.dataSources.length === 0) {
    problems.push({ locator, reason: 'carries no provenance records' });
  }

  return { assets };
}

/**
 * Splits the accumulated list into contract violations and performance overruns, defaulting
 * anything that did not declare a severity to `malformed`.
 */
function finish(
  bakeDir: string,
  tileCount: number,
  assetCount: number,
  byteLength: number,
  raw: readonly RawProblem[],
): ValidationResult {
  const graded = raw.map<ValidationProblem>((problem) => ({
    locator: problem.locator,
    reason: problem.reason,
    severity: problem.severity ?? 'malformed',
  }));
  return {
    bakeDir,
    tileCount,
    assetCount,
    byteLength,
    problems: graded.filter((problem) => problem.severity === 'malformed'),
    overruns: graded.filter((problem) => problem.severity === 'over-budget'),
  };
}

/** Validates the bake at `bakeDir`. Never throws for a bad bake; see `assertBakeValid`. */
export function validateBake(bakeDir: string = BAKE_DIR): ValidationResult {
  const problems: RawProblem[] = [];

  if (!existsSync(bakeDir)) {
    problems.push({ locator: bakeDir, reason: 'no such directory; run `pnpm bake` first' });
    return finish(bakeDir, 0, 0, 0, problems);
  }

  const files = listFiles(bakeDir);
  let byteLength = 0;
  for (const file of files) {
    byteLength += statSync(join(bakeDir, ...file.split('/'))).size;
  }

  const tilesetPath = join(bakeDir, 'tileset.json');
  if (!existsSync(tilesetPath)) {
    problems.push({
      locator: 'tileset.json',
      reason: 'missing; it is the only filename the runtime hard-codes',
    });
    return finish(bakeDir, 0, 0, byteLength, problems);
  }

  const tilesetBytes = new Uint8Array(readFileSync(tilesetPath));
  let tilesetParsed: unknown;
  try {
    tilesetParsed = decodeJson(tilesetBytes, 'tileset.json');
  } catch (error) {
    problems.push({
      locator: 'tileset.json',
      reason: `is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    });
    return finish(bakeDir, 0, 0, byteLength, problems);
  }
  if (!isTileSetManifest(tilesetParsed)) {
    problems.push({ locator: 'tileset.json', reason: 'does not satisfy isTileSetManifest' });
    return finish(bakeDir, 0, 0, byteLength, problems);
  }
  const tileset: TileSetManifest = tilesetParsed;

  // `isTileSetManifest` only asks that `tileSizeM` be a positive number and that
  // `contractVersion` be a non-empty string — it cannot know which grid or which contract
  // this runtime was built for. An index announcing a 500 m grid while every manifest under
  // it says 250 would otherwise validate clean and place the whole city at twice its size.
  if (tileset.tileSizeM !== TILE_SIZE_M) {
    problems.push({
      locator: 'tileset.json',
      reason: `tileSizeM ${String(tileset.tileSizeM)} is not ${String(TILE_SIZE_M)}`,
    });
  }
  if (tileset.contractVersion !== CONTRACT_VERSION) {
    problems.push({
      locator: 'tileset.json',
      reason: `contractVersion ${tileset.contractVersion} differs from the linked ${CONTRACT_VERSION}`,
    });
  }
  if (tileset.tiles.length === 0) {
    problems.push({ locator: 'tileset.json', reason: 'indexes no tiles' });
  }
  const seen = new Set<string>();
  for (const entry of tileset.tiles) {
    if (seen.has(entry.tileId)) {
      problems.push({ locator: 'tileset.json', reason: `${entry.tileId} appears twice` });
    }
    seen.add(entry.tileId);
  }

  const referenced = new Set<string>(['tileset.json', 'sources.json']);
  let assetCount = 0;
  for (let index = 0; index < tileset.tiles.length; index += 1) {
    assetCount += validateTile(bakeDir, tileset, index, referenced, problems).assets;
  }

  if (!existsSync(join(bakeDir, 'sources.json'))) {
    problems.push({
      locator: 'sources.json',
      reason: 'missing; every bake must ship the provenance of its inputs',
    });
  }

  for (const file of files) {
    if (!referenced.has(posix.normalize(file))) {
      problems.push({
        locator: file,
        reason: 'present in the bake but referenced by nothing; a stale file from an earlier run',
      });
    }
  }

  return finish(bakeDir, tileset.tiles.length, assetCount, byteLength, problems);
}

/** Validates and throws on the first failure, for callers that want an exit code. */
export function assertBakeValid(bakeDir: string = BAKE_DIR): ValidationResult {
  const result = validateBake(bakeDir);
  if (result.problems.length > 0) {
    const listed = result.problems
      .slice(0, 20)
      .map((problem) => `  ${problem.locator}: ${problem.reason}`)
      .join('\n');
    const more =
      result.problems.length > 20 ? `\n  …and ${String(result.problems.length - 20)} more` : '';
    throw new OutputError(
      `${String(result.problems.length)} validation problem` +
        `${result.problems.length === 1 ? '' : 's'} in ${bakeDir}:\n${listed}${more}`,
    );
  }
  return result;
}

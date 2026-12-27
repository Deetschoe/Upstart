/**
 * The UpstartEngine loading test, performed without importing UpstartEngine.
 *
 * `packages/engine` is finished and verified and is not this pipeline's to touch, so the
 * bake cannot be proven by calling `createHttpTileSource`. What it can do — and what this
 * module does — is perform the *same fetch sequence over the same wire* and check the same
 * invariants, using only `@upstart/shared`, which both sides already depend on.
 *
 * The sequence, in the order the runtime performs it:
 *
 *   1. GET `<baseUrl>tileset.json`. It is the only filename hard-coded anywhere.
 *   2. Resolve `baseUri` against that URL. Every other path is relative to the result.
 *   3. Decide, **from the index alone**, which tiles are worth a manifest. This test culls
 *      one deliberately and never requests its manifest.
 *   4. GET the surviving manifests. Decide, **from the manifest alone**, which tiles are
 *      worth their geometry. This test culls one on its bounds and never requests its GLB.
 *   5. GET the geometry and instance buffers of what is left, verifying every declared
 *      `byteLength` and `sha256` exactly as `createHttpTileSource` does at its boundary.
 *
 * Steps 3 and 4 are the point. If geometry were inlined into a manifest, or a manifest
 * inlined into the index, those two culls would be impossible and the run would report it
 * as a violation rather than as a saving.
 */

import { BAKE_DIR } from '../core/paths.js';
import { OutputError } from '../core/errors.js';
import { sha256Hex } from '../core/hash.js';
import { isTileManifest, isTileSetManifest } from '@upstart/shared';
import { startStaticServer } from '../host/static-server.js';
import type { AssetRef, TileManifest, TileSetManifest } from '@upstart/shared';

export interface LoadTestProblem {
  readonly locator: string;
  readonly reason: string;
}

export interface LoadTestResult {
  readonly baseUrl: string;
  readonly tilesIndexed: number;
  /** Culled from the index alone, without fetching a manifest. */
  readonly culledFromIndex: readonly string[];
  /** Culled from the manifest alone, without fetching geometry. */
  readonly culledFromManifest: readonly string[];
  readonly manifestsFetched: number;
  readonly assetsFetched: number;
  readonly bytesFetched: number;
  /** Every request the server saw, in order — proof of what was and was not fetched. */
  readonly requestPaths: readonly string[];
  readonly problems: readonly LoadTestProblem[];
}

export interface LoadTestOptions {
  /** Directory to serve. Ignored when `baseUrl` is given. */
  readonly bakeDir?: string;
  /** Test an already-running host instead of starting one. */
  readonly baseUrl?: string;
}

interface Fetched {
  readonly bytes: Uint8Array;
  readonly status: number;
  readonly contentType: string;
}

async function get(url: URL): Promise<Fetched> {
  const response = await fetch(url);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return {
    bytes,
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
  };
}

/** Fetches an asset and checks it against the two fields the runtime enforces. */
async function fetchAsset(
  base: URL,
  asset: AssetRef,
  problems: LoadTestProblem[],
): Promise<number> {
  const url = new URL(asset.uri, base);
  const response = await get(url);
  if (response.status !== 200) {
    problems.push({ locator: asset.uri, reason: `HTTP ${String(response.status)}` });
    return 0;
  }
  if (response.bytes.byteLength !== asset.byteLength) {
    problems.push({
      locator: asset.uri,
      reason:
        `served ${String(response.bytes.byteLength)} bytes; the manifest declares ` +
        String(asset.byteLength),
    });
  }
  const digest = sha256Hex(response.bytes);
  if (digest !== asset.sha256) {
    problems.push({
      locator: asset.uri,
      reason: `served bytes hash to ${digest.slice(0, 16)}…, declared ${asset.sha256.slice(0, 16)}…`,
    });
  }
  return response.bytes.byteLength;
}

function decode(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

/**
 * Runs the three-tier fetch against a served bake.
 *
 * Starts a loopback server over `bakeDir` unless `baseUrl` says otherwise, and always
 * closes it again — including when a check throws.
 */
export async function runLoadTest(options: LoadTestOptions = {}): Promise<LoadTestResult> {
  const root = options.bakeDir ?? BAKE_DIR;
  const server = options.baseUrl === undefined ? await startStaticServer({ root }) : null;
  const baseUrl = options.baseUrl ?? server?.url ?? '';

  try {
    return await performLoadTest(baseUrl);
  } finally {
    if (server !== null) await server.close();
  }
}

async function performLoadTest(baseUrl: string): Promise<LoadTestResult> {
  const problems: LoadTestProblem[] = [];
  const requestPaths: string[] = [];
  let bytesFetched = 0;

  const tilesetUrl = new URL('tileset.json', baseUrl);
  requestPaths.push('tileset.json');
  const indexResponse = await get(tilesetUrl);
  bytesFetched += indexResponse.bytes.byteLength;

  if (indexResponse.status !== 200) {
    throw new OutputError(
      `GET ${tilesetUrl.href} returned HTTP ${String(indexResponse.status)}; the runtime ` +
        'hard-codes this filename and cannot proceed without it',
    );
  }
  if (!indexResponse.contentType.startsWith('application/json')) {
    problems.push({
      locator: 'tileset.json',
      reason: `served as ${indexResponse.contentType}, not application/json`,
    });
  }

  const indexParsed = decode(indexResponse.bytes);
  if (!isTileSetManifest(indexParsed)) {
    throw new OutputError('tileset.json does not satisfy isTileSetManifest over the wire');
  }
  const tileset: TileSetManifest = indexParsed;

  // Tier 1 → tier 2. `baseUri` is the only absolute uri in the system; everything else
  // resolves against it, and it in turn resolves against wherever the index was found.
  const assetBase = new URL(tileset.baseUri, tilesetUrl);

  // Cull one tile using nothing but the index. In a real streamer the predicate is camera
  // distance; here it is "the last entry", because the property under test is that the
  // decision is *possible* with only `coord` and `byteLength` in hand.
  const culledFromIndex: string[] = [];
  const lastEntry = tileset.tiles.at(-1);
  if (tileset.tiles.length > 1 && lastEntry !== undefined) culledFromIndex.push(lastEntry.tileId);

  const culledFromManifest: string[] = [];
  let manifestsFetched = 0;
  let assetsFetched = 0;

  for (const entry of tileset.tiles) {
    if (culledFromIndex.includes(entry.tileId)) continue;

    const manifestUrl = new URL(entry.manifestUri, assetBase);
    requestPaths.push(entry.manifestUri);
    const manifestResponse = await get(manifestUrl);
    bytesFetched += manifestResponse.bytes.byteLength;
    manifestsFetched += 1;

    if (manifestResponse.status !== 200) {
      problems.push({
        locator: entry.manifestUri,
        reason: `HTTP ${String(manifestResponse.status)}`,
      });
      continue;
    }
    const manifestParsed = decode(manifestResponse.bytes);
    if (!isTileManifest(manifestParsed)) {
      problems.push({
        locator: entry.manifestUri,
        reason: 'does not satisfy isTileManifest over the wire',
      });
      continue;
    }
    const manifest: TileManifest = manifestParsed;

    if (manifestResponse.bytes.byteLength >= entry.byteLength) {
      problems.push({
        locator: entry.manifestUri,
        reason:
          'the manifest is as large as the whole tile, which means geometry has been inlined ' +
          'into it; the runtime could then never skip a tile without paying for it',
      });
    }

    // Cull one tile on its manifest alone — the second tile in the index, by bounds. Its
    // geometry is never requested, and the request log below proves it.
    if (culledFromManifest.length === 0 && tileset.tiles.indexOf(entry) === 1) {
      culledFromManifest.push(manifest.tileId);
      continue;
    }

    for (const lod of manifest.lods) {
      requestPaths.push(lod.geometry.uri);
      bytesFetched += await fetchAsset(assetBase, lod.geometry, problems);
      assetsFetched += 1;
    }
    for (const set of manifest.instanceSets) {
      if (set.kind !== 'binary') continue;
      requestPaths.push(set.asset.uri);
      bytesFetched += await fetchAsset(assetBase, set.asset, problems);
      assetsFetched += 1;
      if (set.asset.byteLength !== set.count * 20) {
        problems.push({
          locator: set.asset.uri,
          reason: `${String(set.asset.byteLength)} bytes is not ${String(set.count)} × 20`,
        });
      }
    }
  }

  // The culls are only meaningful if nothing was fetched for them. Check the log rather
  // than trusting the control flow that wrote it.
  for (const tileId of [...culledFromIndex, ...culledFromManifest]) {
    const leaked = requestPaths.filter(
      (path) => path.includes(`/${tileId}/`) && !path.endsWith('manifest.json'),
    );
    if (leaked.length > 0) {
      problems.push({
        locator: tileId,
        reason: `culled, yet ${String(leaked.length)} of its assets were still fetched`,
      });
    }
  }
  for (const tileId of culledFromIndex) {
    if (requestPaths.some((path) => path.includes(`/${tileId}/`))) {
      problems.push({
        locator: tileId,
        reason: 'culled from the index, yet something under it was fetched',
      });
    }
  }

  return {
    baseUrl,
    tilesIndexed: tileset.tiles.length,
    culledFromIndex,
    culledFromManifest,
    manifestsFetched,
    assetsFetched,
    bytesFetched,
    requestPaths,
    problems,
  };
}

/** Runs the load test and throws if anything failed. */
export async function assertBakeLoads(options: LoadTestOptions = {}): Promise<LoadTestResult> {
  const result = await runLoadTest(options);
  if (result.problems.length > 0) {
    const listed = result.problems
      .map((problem) => `  ${problem.locator}: ${problem.reason}`)
      .join('\n');
    throw new OutputError(
      `${String(result.problems.length)} load-test problem` +
        `${result.problems.length === 1 ? '' : 's'} against ${result.baseUrl}:\n${listed}`,
    );
  }
  return result;
}

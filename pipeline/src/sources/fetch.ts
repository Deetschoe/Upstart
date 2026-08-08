/**
 * The documented downloader.
 *
 * This is the **only** module in the pipeline that touches the network, and it never runs
 * during a bake. It exists so that "reproducible local data fixture" does not mean
 * "someone once downloaded some files and we hope they were the right ones": each payload
 * is fetched from a request the code builds, hashed, described, and written into
 * `sources.lock.json` alongside the request that produced it.
 *
 * Re-running it without `--relock` is a *verification* pass: it downloads again and fails
 * if upstream no longer matches the pin. That is the check that catches "the bake broke
 * and nobody changed anything".
 */

import { writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { AOI } from '../config/aoi.js';
import { SourceIntegrityError } from '../core/errors.js';
import { requestFingerprint, sha256Hex } from '../core/hash.js';
import { encodeJson } from '../core/json.js';
import { detail, formatBytes, heading, info } from '../core/log.js';
import { SOURCE_LOCK_PATH, ensureDir, writeFileEnsured } from '../core/paths.js';
import { roundTo } from '../core/num.js';
import { CACHE_DIR } from '../core/paths.js';
import type { LockedSource, SourceLock } from './lock.js';
import { SOURCE_LOCK_SCHEMA_VERSION, isSourceLock } from './lock.js';
import { SOURCES } from './registry.js';
import type { SourceDescriptor, SourceRequest } from './registry.js';
import { cachePathFor } from './store.js';
import { existsSync, readFileSync } from 'node:fs';
import { decodeJson } from '../core/json.js';

/**
 * Backoff schedule, in seconds.
 *
 * Overpass is a free service running on donated hardware, and under load it fails in two
 * ways: HTTP 504 from the dispatcher, and — worse — HTTP 200 with an empty element list.
 * The second is why validation lives *inside* the retry loop rather than after it: an
 * empty result is a transient server condition indistinguishable from real data unless
 * something checks, and a bake that treats it as data produces nine empty tiles.
 */
const RETRY_DELAYS_S = Object.freeze([5, 15, 30, 60]);

/**
 * Backoff for the *validation* retry, which re-fetches every part of a source.
 *
 * Separate from the transport schedule because it is a different failure and a different
 * cost. A 504 is one request to repeat; a payload that parses but says "Query run out of
 * memory" means the whole set has to come down again, so the pipeline waits longer and
 * gives up sooner.
 */
const VALIDATION_RETRY_DELAYS_S = Object.freeze([20, 60]);

const REQUEST_TIMEOUT_MS = 240_000;

interface Downloaded {
  readonly bytes: Uint8Array;
  readonly datasetVersion: string;
}

/**
 * One request, retried across its own endpoints until the transport gives up.
 *
 * Only transport-level outcomes are judged here — a status code, a timeout, a dropped
 * socket. Whether the *content* is usable is not knowable one part at a time, because a
 * legitimately empty part (an AOI with no mapped street trees) is indistinguishable from a
 * broken one without seeing the whole set.
 */
async function downloadPart(
  source: SourceDescriptor,
  request: SourceRequest,
  label: string,
): Promise<Uint8Array> {
  const endpoints = [request.url, ...request.fallbackUrls];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_S.length; attempt += 1) {
    // Rotate rather than hammer: a 504 from the Overpass dispatcher means that instance is
    // saturated, and the next attempt is far more likely to succeed somewhere else.
    const endpoint = endpoints[attempt % endpoints.length] ?? request.url;
    try {
      const response = await fetch(endpoint, {
        method: request.method,
        headers: {
          // A contactable user agent is not a courtesy here, it is required: Overpass
          // answers an anonymous client with HTTP 406 before it looks at the query.
          'user-agent': 'GrandFun-GrandCity-Pipeline/0.1 (+https://github.com/grandfun)',
          ...(request.contentType === null ? {} : { 'content-type': request.contentType }),
        },
        ...(request.body === null ? {} : { body: request.body }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new SourceIntegrityError(
          `${source.id} ${label}: HTTP ${String(response.status)} ${response.statusText} from ` +
            endpoint,
        );
      }
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      const wait = RETRY_DELAYS_S[attempt];
      if (wait === undefined) break;
      const reason = error instanceof Error ? error.message : String(error);
      detail(`${label} attempt ${String(attempt + 1)} failed (${reason})`);
      detail(`${label} retrying in ${String(wait)}s`);
      await delay(wait * 1000);
    }
  }
  throw new SourceIntegrityError(
    `${source.id} ${label}: download failed after ${String(RETRY_DELAYS_S.length + 1)} attempts`,
    { cause: lastError },
  );
}

/**
 * Every part of one source, merged, validated, and version-stamped.
 *
 * Canonicalisation and `describe` run inside the retry loop on purpose. Both upstreams fail
 * in ways that look like success: Overpass answers an overloaded dispatcher or an
 * out-of-memory query with HTTP 200 and a `remark`, and an ArcGIS ImageServer under
 * maintenance answers with a JSON error document carrying an `image/tiff` content type.
 * Validating after the loop would turn either into nine empty tiles; validating inside it
 * turns them into another attempt.
 */
async function download(source: SourceDescriptor): Promise<Downloaded> {
  const requests = source.buildRequests(AOI);
  if (requests.length === 0) {
    throw new SourceIntegrityError(`${source.id}: buildRequests returned no requests`);
  }
  if (requests.length > 1 && source.canonicalise === undefined) {
    // Without a canonicaliser there is nothing that could merge the parts, so this is a
    // registry mistake rather than a network condition, and retrying would not help.
    throw new SourceIntegrityError(
      `${source.id}: ${String(requests.length)} requests but no canonicalise() to merge them`,
    );
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt <= VALIDATION_RETRY_DELAYS_S.length; attempt += 1) {
    try {
      const parts: Uint8Array[] = [];
      for (let index = 0; index < requests.length; index += 1) {
        const request = requests[index];
        if (request === undefined) continue;
        const label = requests.length === 1 ? 'request' : `part ${String(index + 1)}`;
        const part = await downloadPart(source, request, label);
        if (requests.length > 1) {
          detail(`${label} ${formatBytes(part.byteLength)}`);
        }
        parts.push(part);
      }

      const bytes =
        source.canonicalise === undefined
          ? (parts[0] ?? new Uint8Array(0))
          : source.canonicalise(parts);
      return { bytes, datasetVersion: source.describe(bytes) };
    } catch (error) {
      lastError = error;
      const wait = VALIDATION_RETRY_DELAYS_S[attempt];
      if (wait === undefined) break;
      const reason = error instanceof Error ? error.message : String(error);
      detail(`payload rejected (${reason})`);
      detail(`refetching every part in ${String(wait)}s`);
      await delay(wait * 1000);
    }
  }
  throw new SourceIntegrityError(
    `${source.id}: no usable payload after ` +
      `${String(VALIDATION_RETRY_DELAYS_S.length + 1)} full attempts`,
    { cause: lastError },
  );
}

function readExistingLock(path: string): SourceLock | null {
  if (!existsSync(path)) return null;
  const parsed = decodeJson(readFileSync(path), path);
  return isSourceLock(parsed) ? parsed : null;
}

export interface FetchOptions {
  /** Accept whatever upstream returns and rewrite the lock, reporting every difference. */
  readonly relock: boolean;
  readonly cacheDir?: string;
  readonly lockPath?: string;
}

/**
 * Downloads every source, writes the cache, and writes or verifies the lock.
 *
 * Ordering matters: everything is downloaded and described *before* the lock is written,
 * so a failure halfway through leaves the previous pin intact rather than a lockfile
 * describing two new sources and two old ones.
 */
export async function fetchSources(options: FetchOptions): Promise<SourceLock> {
  const cacheDir = options.cacheDir ?? CACHE_DIR;
  const lockPath = options.lockPath ?? SOURCE_LOCK_PATH;
  const previous = readExistingLock(lockPath);

  heading('Fetching pinned source data');
  detail(`area          ${AOI.name}`);
  detail(
    `local box     x [${String(AOI.fetchFootprint.minX)}, ${String(AOI.fetchFootprint.maxX)}] ` +
      `z [${String(AOI.fetchFootprint.minZ)}, ${String(AOI.fetchFootprint.maxZ)}] m`,
  );
  detail(
    `geodetic box  ${String(AOI.fetchBounds.minLatitudeDeg)}, ` +
      `${String(AOI.fetchBounds.minLongitudeDeg)} → ${String(AOI.fetchBounds.maxLatitudeDeg)}, ` +
      `${String(AOI.fetchBounds.maxLongitudeDeg)}`,
  );
  detail(`cache         ${cacheDir}`);
  ensureDir(cacheDir);

  const locked: LockedSource[] = [];
  const changes: string[] = [];

  for (const source of SOURCES) {
    heading(source.id);
    const requests = source.buildRequests(AOI);
    for (const request of requests) {
      detail(
        `${request.method} ${request.url.slice(0, 140)}${request.url.length > 140 ? '…' : ''}`,
      );
    }

    // `download` fetches every part, merges them, and *describes* the result inside its
    // retry loop. `describe` is the first real validation gate — it parses the payload and
    // throws a located SourceDataError if this is an error page, an empty result set, or a
    // raster in a format the reader cannot honestly interpret.
    const { bytes, datasetVersion } = await download(source);
    const sha256 = sha256Hex(bytes);
    const path = cachePathFor(source.fileName, cacheDir);
    writeFileEnsured(path, bytes);

    detail(
      `${formatBytes(bytes.byteLength)} (${String(bytes.byteLength)} bytes)  sha256 ${sha256.slice(0, 16)}…`,
    );
    detail(datasetVersion);

    const before = previous?.sources.find((entry) => entry.id === source.id);
    if (before !== undefined && before.sha256 !== sha256) {
      changes.push(
        `${source.id}: ${before.sha256.slice(0, 12)}… → ${sha256.slice(0, 12)}…  ` +
          `(${before.datasetVersion} → ${datasetVersion})`,
      );
    } else if (before === undefined) {
      changes.push(`${source.id}: newly pinned`);
    }

    locked.push({
      id: source.id,
      fileName: source.fileName,
      title: source.title,
      sourceUrl: source.sourceUrl,
      licence: source.licence,
      attribution: source.attribution,
      mediaType: source.mediaType,
      notes: source.notes,
      requests: requests.map((request) => ({
        url: request.url,
        method: request.method,
        fingerprint: requestFingerprint(request.url, request.body),
      })),
      byteLength: bytes.byteLength,
      sha256,
      retrievedAt: new Date().toISOString(),
      datasetVersion,
    });
  }

  const lock: SourceLock = {
    schemaVersion: SOURCE_LOCK_SCHEMA_VERSION,
    area: AOI.name,
    fetchFootprint: {
      minX: roundTo(AOI.fetchFootprint.minX, 3),
      maxX: roundTo(AOI.fetchFootprint.maxX, 3),
      minZ: roundTo(AOI.fetchFootprint.minZ, 3),
      maxZ: roundTo(AOI.fetchFootprint.maxZ, 3),
    },
    sources: locked,
  };

  heading('Pin');
  if (previous !== null && changes.length > 0 && !options.relock) {
    for (const change of changes) {
      detail(change);
    }
    throw new SourceIntegrityError(
      `Upstream data no longer matches ${lockPath}. The cache has been updated but the lock ` +
        'has not: bake output would change without an explicit decision. Review the ' +
        'differences above, then re-run with `--relock` to accept them.',
    );
  }

  if (changes.length === 0) {
    detail('every source matches the existing pin; lock unchanged');
    // Rewriting an identical lock would churn the file's mtime for no reason, and the
    // point of this branch is to be able to say "nothing changed" and mean it.
    return previous ?? lock;
  }

  for (const change of changes) {
    detail(change);
  }
  writeFileSync(lockPath, encodeJson(lock));
  info(`\nWrote ${lockPath}`);
  return lock;
}

/**
 * `sources.lock.json` — the thing that makes "deterministic given pinned input data" true.
 *
 * The cache itself is git-ignored: seven megabytes of somebody else's data does not belong
 * in this repository's history. What is committed is the lock, which records for each
 * source the exact request that produced it, the SHA-256 of the bytes that came back, when
 * they came back, and how the payload version-stamps itself.
 *
 * The bake reads the cache and verifies it against the lock before parsing a single byte.
 * If upstream has moved, the bake **stops** — it does not quietly bake newer data under an
 * old revision number. `pnpm bake:fetch --relock` is the deliberate act that accepts the
 * new data, and it shows a diff of what changed before it does.
 */

import { existsSync, readFileSync } from 'node:fs';
import { SourceIntegrityError } from '../core/errors.js';
import { decodeJson } from '../core/json.js';
import { SOURCE_LOCK_PATH } from '../core/paths.js';

export const SOURCE_LOCK_SCHEMA_VERSION = 1;

export interface LockedRequest {
  /** The request URL, verbatim. Changing it must invalidate the pin. */
  readonly url: string;
  readonly method: string;
  /** SHA-256 of `url + ' ' + body`, so a changed Overpass query is a changed pin. */
  readonly fingerprint: string;
}

export interface LockedSource {
  readonly id: string;
  readonly fileName: string;
  readonly title: string;
  readonly sourceUrl: string;
  readonly licence: string;
  readonly attribution: string | null;
  readonly mediaType: string;
  readonly notes: string;
  /**
   * Every request that contributed to the cached payload, in order.
   *
   * Usually one. OpenStreetMap needs four, because a single Overpass attic query for
   * streets, buildings and street furniture together exhausts the public instance's 2 GB
   * memory limit and comes back HTTP 200 with an empty element list and a `remark`.
   */
  readonly requests: readonly LockedRequest[];
  readonly byteLength: number;
  readonly sha256: string;
  readonly retrievedAt: string;
  /** Version stamp the payload declares about itself, from `SourceDescriptor.describe`. */
  readonly datasetVersion: string;
}

export interface SourceLock {
  readonly schemaVersion: number;
  /** The area every source was fetched for. A lock is only valid for one AOI. */
  readonly area: string;
  /** Local-frame box the sources cover, so a widened AOI invalidates the pin. */
  readonly fetchFootprint: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  };
  readonly sources: readonly LockedSource[];
}

function isLockedSource(value: unknown): value is LockedSource {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const strings = [
    'id',
    'fileName',
    'title',
    'sourceUrl',
    'licence',
    'mediaType',
    'notes',
    'sha256',
    'retrievedAt',
    'datasetVersion',
  ];
  for (const key of strings) {
    if (typeof record[key] !== 'string') return false;
  }
  const attribution = record['attribution'];
  if (attribution !== null && typeof attribution !== 'string') return false;
  const requests = record['requests'];
  if (!Array.isArray(requests) || requests.length === 0) return false;
  for (const request of requests) {
    if (typeof request !== 'object' || request === null) return false;
    const entry = request as Record<string, unknown>;
    if (typeof entry['url'] !== 'string') return false;
    if (typeof entry['method'] !== 'string') return false;
    if (typeof entry['fingerprint'] !== 'string') return false;
  }
  return Number.isInteger(record['byteLength']) && (record['byteLength'] as number) >= 0;
}

export function isSourceLock(value: unknown): value is SourceLock {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record['schemaVersion'] !== SOURCE_LOCK_SCHEMA_VERSION) return false;
  if (typeof record['area'] !== 'string') return false;
  const footprint = record['fetchFootprint'];
  if (typeof footprint !== 'object' || footprint === null) return false;
  for (const key of ['minX', 'maxX', 'minZ', 'maxZ']) {
    if (!Number.isFinite((footprint as Record<string, unknown>)[key])) return false;
  }
  const sources = record['sources'];
  return Array.isArray(sources) && sources.every(isLockedSource);
}

/** Reads and validates the committed lock. Absence is a first-class, explained failure. */
export function readSourceLock(path: string = SOURCE_LOCK_PATH): SourceLock {
  if (!existsSync(path)) {
    throw new SourceIntegrityError(
      `No source lock at ${path}. Run \`pnpm bake:fetch\` to download the pinned datasets ` +
        'and write one.',
    );
  }
  const parsed = decodeJson(readFileSync(path), path);
  if (!isSourceLock(parsed)) {
    throw new SourceIntegrityError(
      `${path} is not a valid source lock (schema version ` +
        `${String(SOURCE_LOCK_SCHEMA_VERSION)} expected). Re-create it with ` +
        '`pnpm bake:fetch --relock`.',
    );
  }
  return parsed;
}

export function lockedSourceById(lock: SourceLock, id: string): LockedSource {
  const found = lock.sources.find((source) => source.id === id);
  if (found === undefined) {
    throw new SourceIntegrityError(
      `Source "${id}" is not in sources.lock.json. Re-run \`pnpm bake:fetch --relock\`.`,
    );
  }
  return found;
}

/**
 * The bake's timestamp, derived from the inputs rather than the clock.
 *
 * `TileManifest.bakedAt` has to be in the output, and `Date.now()` would make every bake
 * produce different bytes — which is exactly the thing the acceptance criteria forbid.
 * The latest source retrieval is the honest answer to "how fresh is this tile": it is the
 * newest fact the tile contains.
 */
export function bakeTimestampOf(lock: SourceLock): string {
  const stamps = lock.sources.map((source) => source.retrievedAt).sort();
  return stamps.at(-1) ?? '1970-01-01T00:00:00Z';
}

/**
 * A revision number that changes when, and only when, the inputs change.
 *
 * `bakeRevision` is documented as incrementing on every re-bake, but a counter stored in a
 * file would break byte-determinism and a counter derived from the clock would break it
 * harder. Deriving it from the pinned data means re-baking unchanged inputs is a no-op and
 * re-baking new inputs is visibly a new revision, which is what the number is *for*: edit
 * deltas record the revision they were authored against so a re-apply can be audited.
 */
export function bakeRevisionOf(lock: SourceLock): number {
  let hash = 0x811c9dc5;
  for (const source of lock.sources) {
    for (const text of [source.id, source.sha256]) {
      for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index) & 0xff;
        hash =
          (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
      }
    }
  }
  // Kept under 2^31 so it stays a comfortable signed integer everywhere downstream.
  return hash % 2_147_483_647;
}

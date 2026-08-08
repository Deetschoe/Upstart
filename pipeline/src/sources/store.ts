/**
 * Reading the pinned cache.
 *
 * This is the only door between the bake and the outside world, and it is a one-way door:
 * nothing in this module can reach the network. That is the design constraint from the
 * brief — "do not depend on live APIs while baking" — expressed as a module boundary
 * rather than a promise, so a future contributor who adds a `fetch` to the bake path has
 * to move a file to do it.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SourceIntegrityError } from '../core/errors.js';
import { sha256Hex } from '../core/hash.js';
import { CACHE_DIR } from '../core/paths.js';
import type { LockedSource, SourceLock } from './lock.js';
import { lockedSourceById } from './lock.js';
import { sourceById } from './registry.js';

export interface CachedSource {
  readonly locked: LockedSource;
  readonly bytes: Uint8Array;
}

export function cachePathFor(fileName: string, cacheDir: string = CACHE_DIR): string {
  return join(cacheDir, fileName);
}

/**
 * Loads one pinned source and proves it is the one the lock describes.
 *
 * Three checks, in increasing cost: the file exists, its length matches, its digest
 * matches. Length first because a truncated download is the common failure and comparing
 * two integers is free.
 */
export function loadPinnedSource(
  lock: SourceLock,
  id: string,
  cacheDir: string = CACHE_DIR,
): CachedSource {
  const locked = lockedSourceById(lock, id);
  const path = cachePathFor(locked.fileName, cacheDir);

  if (!existsSync(path)) {
    throw new SourceIntegrityError(
      `Pinned source "${id}" is missing from the cache (${path}). Run \`pnpm bake:fetch\`; ` +
        'the cache is git-ignored and has to be restored once per checkout.',
    );
  }

  const bytes = new Uint8Array(readFileSync(path));
  if (bytes.byteLength !== locked.byteLength) {
    throw new SourceIntegrityError(
      `Pinned source "${id}" is ${String(bytes.byteLength)} bytes but the lock declares ` +
        `${String(locked.byteLength)}. The cached file is truncated or stale — ` +
        're-run `pnpm bake:fetch`.',
    );
  }

  const digest = sha256Hex(bytes);
  if (digest !== locked.sha256) {
    throw new SourceIntegrityError(
      `Pinned source "${id}" hashes to ${digest} but the lock pins ${locked.sha256}. ` +
        'Upstream data has changed, or the cache was edited. Review the difference, then ' +
        'accept it deliberately with `pnpm bake:fetch --relock`.',
    );
  }

  // The digest proves the bytes are the pinned ones; `describe` proves the pinned ones are
  // still the shape the readers expect, and re-derives the version stamp the lock claims.
  const descriptor = sourceById(id);
  const version = descriptor.describe(bytes);
  if (version !== locked.datasetVersion) {
    throw new SourceIntegrityError(
      `Pinned source "${id}" describes itself as "${version}" but the lock recorded ` +
        `"${locked.datasetVersion}". The reader's interpretation of the bytes has changed ` +
        'even though the bytes have not — re-run `pnpm bake:fetch --relock`.',
    );
  }

  return { locked, bytes };
}

/** Loads every pinned source at once, so a bake fails on integrity before it does work. */
export function loadAllPinnedSources(
  lock: SourceLock,
  cacheDir: string = CACHE_DIR,
): ReadonlyMap<string, CachedSource> {
  const loaded = new Map<string, CachedSource>();
  for (const source of lock.sources) {
    loaded.set(source.id, loadPinnedSource(lock, source.id, cacheDir));
  }
  return loaded;
}

/**
 * Where the pipeline reads and writes.
 *
 * Resolved from `import.meta.url` rather than `process.cwd()` so a bake behaves the same
 * whether it is launched from the repo root, from `pipeline/`, or from CI with a different
 * working directory. A pipeline whose output location depends on where you were standing
 * is not reproducible.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** `<repo>/pipeline/src/core/paths.ts` → `<repo>`. */
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export const PIPELINE_ROOT = join(REPO_ROOT, 'pipeline');

/**
 * Downloaded upstream payloads. Git-ignored on purpose — the repo pins their SHA-256 in
 * `sources.lock.json` instead of carrying 7 MB of somebody else's data in its history.
 */
export const CACHE_DIR = join(PIPELINE_ROOT, '.cache', 'mission16th');

/** The committed pin. Losing this file means the bake is no longer reproducible. */
export const SOURCE_LOCK_PATH = join(PIPELINE_ROOT, 'sources.lock.json');

/** Everything a bake produces. Git-ignored; regenerable from the lock plus a fetch. */
export const OUT_DIR = join(PIPELINE_ROOT, 'out', 'mission16th');

/**
 * The bake root: the directory a static host serves, and the only thing UpstartEngine ever
 * sees. `tileset.json` lives here; nothing above it is part of the contract.
 */
export const BAKE_DIR = join(OUT_DIR, 'bake');

export const TILES_DIR = join(BAKE_DIR, 'tiles');

/** Small hand-written inputs for the tests. Committed; never fetched. */
export const FIXTURES_DIR = join(PIPELINE_ROOT, 'fixtures');

/** Writes `bytes` to `path`, creating parent directories. Returns the byte count written. */
export function writeFileEnsured(path: string, bytes: Uint8Array): number {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  return bytes.byteLength;
}

export function ensureDir(path: string): void {
  mkdirSync(path, { recursive: true });
}

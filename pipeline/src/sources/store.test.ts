import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SourceIntegrityError } from '../core/errors.js';
import { FIXTURE_CACHE_DIR, FIXTURE_LOCK_PATH, readFixture } from '../test-support/fixtures.js';
import { readSourceLock } from './lock.js';
import { cachePathFor, loadAllPinnedSources, loadPinnedSource } from './store.js';
import type { SourceLock } from './lock.js';

const LOCK: SourceLock = readSourceLock(FIXTURE_LOCK_PATH);

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-store-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** A copy of the fixture cache that a test is free to damage. */
function cacheCopy(name: string): string {
  const dir = join(scratch, name);
  mkdirSync(dir, { recursive: true });
  for (const source of LOCK.sources) {
    copyFileSync(join(FIXTURE_CACHE_DIR, source.fileName), join(dir, source.fileName));
  }
  return dir;
}

describe('cachePathFor', () => {
  it('joins the file name onto the cache directory', () => {
    expect(cachePathFor('usgs-3dep.tif', '/tmp/cache')).toBe('/tmp/cache/usgs-3dep.tif');
  });
});

describe('loadPinnedSource', () => {
  it('returns the pinned bytes and the lock entry that describes them', () => {
    const loaded = loadPinnedSource(LOCK, 'usgs-3dep', FIXTURE_CACHE_DIR);
    expect(loaded.locked.fileName).toBe('usgs-3dep.tif');
    expect(loaded.bytes.byteLength).toBe(loaded.locked.byteLength);
    expect([...loaded.bytes]).toEqual([...readFixture('usgs-3dep.tif')]);
  });

  it('reads every source in the fixture lock', () => {
    for (const source of LOCK.sources) {
      expect(loadPinnedSource(LOCK, source.id, FIXTURE_CACHE_DIR).bytes.byteLength).toBe(
        source.byteLength,
      );
    }
  });

  it('explains an absent cache instead of throwing ENOENT', () => {
    // The cache is git-ignored, so this is what every fresh checkout hits first. The
    // message is the only instruction the person gets.
    const empty = join(scratch, 'empty');
    mkdirSync(empty, { recursive: true });
    expect(() => loadPinnedSource(LOCK, 'usgs-3dep', empty)).toThrow(SourceIntegrityError);
    expect(() => loadPinnedSource(LOCK, 'usgs-3dep', empty)).toThrow('is missing from the cache');
    expect(() => loadPinnedSource(LOCK, 'usgs-3dep', empty)).toThrow('pnpm bake:fetch');
  });

  it('catches a truncated download by length before it hashes anything', () => {
    // The common failure, and the cheap check: two integers rather than nine kilobytes of
    // SHA-256. The message says truncated, because that is what it is.
    const dir = cacheCopy('truncated');
    const full = readFixture('usgs-3dep.tif');
    writeFileSync(join(dir, 'usgs-3dep.tif'), full.subarray(0, full.byteLength - 64));
    expect(() => loadPinnedSource(LOCK, 'usgs-3dep', dir)).toThrow(
      `Pinned source "usgs-3dep" is ${String(full.byteLength - 64)} bytes but the lock declares ` +
        `${String(full.byteLength)}`,
    );
  });

  it('catches an edited cache by digest even when the length is unchanged', () => {
    // This is the case the length check cannot see, and the one that would otherwise let a
    // hand-patched DEM into a bake that claims to be reproducible.
    const dir = cacheCopy('edited');
    const edited = new Uint8Array(readFixture('usgs-3dep.tif'));
    edited[edited.byteLength - 1] = (edited[edited.byteLength - 1] ?? 0) ^ 0xff;
    writeFileSync(join(dir, 'usgs-3dep.tif'), edited);

    let thrown: unknown;
    try {
      loadPinnedSource(LOCK, 'usgs-3dep', dir);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(SourceIntegrityError);
    const message = (thrown as Error).message;
    expect(message).toContain('Upstream data has changed, or the cache was edited');
    // Both digests, so the diff is reviewable rather than merely reported.
    expect(message).toContain(
      LOCK.sources.find((source) => source.id === 'usgs-3dep')?.sha256 ?? 'missing',
    );
    expect(message).toContain('pnpm bake:fetch --relock');
  });

  it('catches a reader whose interpretation of unchanged bytes has drifted', () => {
    // The subtle one. The bytes are the pinned bytes — the digest proves it — but the
    // reader now describes them differently, which means the parse changed underneath a
    // lock that still looks valid. Baking on would produce different geometry under the
    // same revision number.
    const drifted: SourceLock = {
      ...LOCK,
      sources: LOCK.sources.map((source) =>
        source.id === 'usgs-3dep'
          ? { ...source, datasetVersion: '48×48 float32, elevation 0.00–1.00 m NAVD88' }
          : source,
      ),
    };
    expect(() => loadPinnedSource(drifted, 'usgs-3dep', FIXTURE_CACHE_DIR)).toThrow(
      "The reader's interpretation of the bytes has changed",
    );
    expect(() => loadPinnedSource(drifted, 'usgs-3dep', FIXTURE_CACHE_DIR)).toThrow(
      'describes itself as "48×48 float32, 19.76 m/px, elevation 13.50–29.33 m NAVD88"',
    );
  });

  it('refuses an id the lock does not pin', () => {
    expect(() => loadPinnedSource(LOCK, 'google-3d-tiles', FIXTURE_CACHE_DIR)).toThrow(
      'Source "google-3d-tiles" is not in sources.lock.json',
    );
  });
});

describe('loadAllPinnedSources', () => {
  it('loads the whole lock, keyed by id', () => {
    const all = loadAllPinnedSources(LOCK, FIXTURE_CACHE_DIR);
    expect([...all.keys()].sort()).toEqual([
      'datasf-buildings',
      'datasf-neighborhoods',
      'datasf-street-trees',
      'osm-overpass',
      'usgs-3dep',
    ]);
    expect(all.get('datasf-buildings')?.bytes.byteLength).toBe(11_538);
  });

  it('fails on integrity before the bake does any work', () => {
    // Loading everything up front is the point: discovering a bad DEM after twenty seconds
    // of building extrusion wastes the run and buries the message in output.
    const dir = cacheCopy('one-bad');
    writeFileSync(join(dir, 'datasf-neighborhoods.geojson'), 'not json, and the wrong length');
    expect(() => loadAllPinnedSources(LOCK, dir)).toThrow(SourceIntegrityError);
    expect(() => loadAllPinnedSources(LOCK, dir)).toThrow('datasf-neighborhoods');
  });

  it('reaches no further than the directory it was given', () => {
    // The module boundary that stands in for "do not depend on live APIs while baking":
    // point it at an empty directory and it fails, rather than quietly fetching.
    const empty = join(scratch, 'sealed');
    mkdirSync(empty, { recursive: true });
    expect(() => loadAllPinnedSources(LOCK, empty)).toThrow('is missing from the cache');
  });
});

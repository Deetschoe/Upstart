import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SourceIntegrityError } from '../core/errors.js';
import { FIXTURE_LOCK_PATH } from '../test-support/fixtures.js';
import {
  SOURCE_LOCK_SCHEMA_VERSION,
  bakeRevisionOf,
  bakeTimestampOf,
  isSourceLock,
  lockedSourceById,
  readSourceLock,
} from './lock.js';
import type { LockedSource, SourceLock } from './lock.js';

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-lock-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Writes a lock-shaped object to a scratch file and returns its path. */
function lockFile(name: string, value: unknown): string {
  const path = join(scratch, name);
  writeFileSync(path, JSON.stringify(value));
  return path;
}

const SOURCE: LockedSource = {
  id: 'usgs-3dep',
  fileName: 'usgs-3dep.tif',
  title: '3D Elevation Program 1/3 arc-second',
  sourceUrl: 'https://elevation.nationalmap.gov/',
  licence: 'public domain (17 U.S.C. §105)',
  attribution: 'U.S. Geological Survey',
  mediaType: 'image/tiff',
  notes: 'NAVD88 metres taken as local y.',
  requests: [{ url: 'https://example.invalid/export', method: 'GET', fingerprint: 'abc' }],
  byteLength: 9_494,
  sha256: '0'.repeat(64),
  retrievedAt: '2026-08-01T00:00:00.000Z',
  datasetVersion: '48×48 float32',
};

const LOCK: SourceLock = {
  schemaVersion: SOURCE_LOCK_SCHEMA_VERSION,
  area: 'mission16th',
  fetchFootprint: { minX: -580, maxX: 330, minZ: 1_170, maxZ: 2_080 },
  sources: [SOURCE],
};

describe('isSourceLock', () => {
  it('accepts the committed fixture lock', () => {
    expect(isSourceLock(LOCK)).toBe(true);
    expect(isSourceLock(readSourceLock(FIXTURE_LOCK_PATH))).toBe(true);
  });

  it('rejects a lock written against a different schema version', () => {
    // The lock's whole job is to be comparable across time. A silently-upgraded shape would
    // make a stale pin look valid.
    expect(isSourceLock({ ...LOCK, schemaVersion: SOURCE_LOCK_SCHEMA_VERSION + 1 })).toBe(false);
    expect(isSourceLock({ ...LOCK, schemaVersion: '1' })).toBe(false);
  });

  it('requires the fetch footprint, so a widened AOI invalidates the pin', () => {
    // Sources are clipped at fetch time. Baking a bigger area against a lock fetched for a
    // smaller one produces a bake that is missing its edges and says nothing about it.
    expect(isSourceLock({ ...LOCK, fetchFootprint: undefined })).toBe(false);
    expect(isSourceLock({ ...LOCK, fetchFootprint: { minX: -580, maxX: 330, minZ: 1_170 } })).toBe(
      false,
    );
    expect(
      isSourceLock({
        ...LOCK,
        fetchFootprint: { ...LOCK.fetchFootprint, maxZ: Number.POSITIVE_INFINITY },
      }),
    ).toBe(false);
  });

  it('requires at least one recorded request per source', () => {
    // A source with no request is a source with no provenance, which is one of the four
    // acceptance criteria rather than a nicety.
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, requests: [] }] })).toBe(false);
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, requests: 'GET' }] })).toBe(false);
    expect(
      isSourceLock({
        ...LOCK,
        sources: [{ ...SOURCE, requests: [{ url: 'https://x.invalid/', method: 'GET' }] }],
      }),
    ).toBe(false);
  });

  it('allows a null attribution but not a missing licence', () => {
    // Public-domain federal data has a licence and no attribution requirement; both facts
    // have to be expressible.
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, attribution: null }] })).toBe(true);
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, attribution: 42 }] })).toBe(false);
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, licence: undefined }] })).toBe(false);
  });

  it('requires a non-negative integer byte length', () => {
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, byteLength: 0 }] })).toBe(true);
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, byteLength: -1 }] })).toBe(false);
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, byteLength: 1.5 }] })).toBe(false);
    expect(isSourceLock({ ...LOCK, sources: [{ ...SOURCE, byteLength: '9494' }] })).toBe(false);
  });

  it('rejects things that are not locks at all', () => {
    for (const value of [null, undefined, 'lock', 42, [], {}]) {
      expect(isSourceLock(value)).toBe(false);
    }
  });
});

describe('readSourceLock', () => {
  it('reads the committed fixture and finds every source', () => {
    const lock = readSourceLock(FIXTURE_LOCK_PATH);
    expect(lock.area).toBe('mission16th');
    expect(lock.sources.map((source) => source.id).sort()).toEqual([
      'datasf-buildings',
      'datasf-neighborhoods',
      'datasf-street-trees',
      'osm-overpass',
      'usgs-3dep',
    ]);
  });

  it('says the fixture bytes are synthetic, loudly', () => {
    // A lock is a claim about provenance. This one's claim is "these are not real data",
    // and it has to be impossible to mistake for the real lock.
    const lock = readSourceLock(FIXTURE_LOCK_PATH);
    for (const source of lock.sources) {
      expect(source.title.startsWith('FIXTURE — ')).toBe(true);
      expect(source.notes).toContain('SYNTHETIC TEST FIXTURE');
      expect(source.notes).toContain('Never ship a bake made from this lock');
      for (const request of source.requests)
        expect(request.url.startsWith('fixture://')).toBe(true);
    }
  });

  it('explains an absent lock instead of throwing ENOENT', () => {
    // This is what a fresh checkout hits, and the message is the only instruction the
    // person gets.
    const missing = join(scratch, 'not-here.json');
    expect(() => readSourceLock(missing)).toThrow(SourceIntegrityError);
    expect(() => readSourceLock(missing)).toThrow(`No source lock at ${missing}`);
    expect(() => readSourceLock(missing)).toThrow('pnpm bake:fetch');
  });

  it('explains a malformed lock and names the way out', () => {
    const path = lockFile('bad.json', { ...LOCK, sources: [{ ...SOURCE, sha256: 7 }] });
    expect(() => readSourceLock(path)).toThrow('is not a valid source lock');
    expect(() => readSourceLock(path)).toThrow('pnpm bake:fetch --relock');
  });
});

describe('lockedSourceById', () => {
  it('finds a source by id', () => {
    expect(lockedSourceById(LOCK, 'usgs-3dep').fileName).toBe('usgs-3dep.tif');
  });

  it('names the source it could not find', () => {
    expect(() => lockedSourceById(LOCK, 'datasf-buildings')).toThrow(
      'Source "datasf-buildings" is not in sources.lock.json',
    );
    expect(() => lockedSourceById(LOCK, 'datasf-buildings')).toThrow(SourceIntegrityError);
  });
});

describe('bakeTimestampOf', () => {
  it('takes the newest retrieval, which is the freshest fact in the tile', () => {
    const lock: SourceLock = {
      ...LOCK,
      sources: [
        { ...SOURCE, id: 'a', retrievedAt: '2026-07-04T11:00:00.000Z' },
        { ...SOURCE, id: 'b', retrievedAt: '2026-08-01T00:00:00.000Z' },
        { ...SOURCE, id: 'c', retrievedAt: '2026-01-15T09:30:00.000Z' },
      ],
    };
    expect(bakeTimestampOf(lock)).toBe('2026-08-01T00:00:00.000Z');
  });

  it('is a function of the lock and not of the clock', () => {
    // `TileManifest.bakedAt` has to be in the output, and `Date.now()` there would make
    // every re-bake produce different bytes.
    expect(bakeTimestampOf(LOCK)).toBe(bakeTimestampOf(LOCK));
    expect(bakeTimestampOf(readSourceLock(FIXTURE_LOCK_PATH))).toBe('2026-08-01T00:00:00.000Z');
  });

  it('has an answer for a lock with no sources', () => {
    expect(bakeTimestampOf({ ...LOCK, sources: [] })).toBe('1970-01-01T00:00:00Z');
  });
});

describe('bakeRevisionOf', () => {
  it('is stable for unchanged inputs', () => {
    // Re-baking unchanged data must be a no-op, byte for byte, and the revision is the one
    // field most tempted to drift.
    expect(bakeRevisionOf(LOCK)).toBe(bakeRevisionOf(LOCK));
    expect(bakeRevisionOf(readSourceLock(FIXTURE_LOCK_PATH))).toBe(
      bakeRevisionOf(readSourceLock(FIXTURE_LOCK_PATH)),
    );
  });

  it('changes when any pinned digest changes', () => {
    const moved: SourceLock = {
      ...LOCK,
      sources: [{ ...SOURCE, sha256: `1${'0'.repeat(63)}` }],
    };
    expect(bakeRevisionOf(moved)).not.toBe(bakeRevisionOf(LOCK));
  });

  it('changes when a source is added, removed or renamed', () => {
    const extra: SourceLock = { ...LOCK, sources: [SOURCE, { ...SOURCE, id: 'osm-overpass' }] };
    const renamed: SourceLock = { ...LOCK, sources: [{ ...SOURCE, id: 'usgs-3dep-v2' }] };
    expect(bakeRevisionOf(extra)).not.toBe(bakeRevisionOf(LOCK));
    expect(bakeRevisionOf(renamed)).not.toBe(bakeRevisionOf(LOCK));
    expect(bakeRevisionOf({ ...LOCK, sources: [] })).not.toBe(bakeRevisionOf(LOCK));
  });

  it('ignores fields that are not the identity of the data', () => {
    // Re-recording the same bytes under a new retrieval timestamp is not a new revision,
    // because nothing an edit delta could have been authored against has moved.
    const relocked: SourceLock = {
      ...LOCK,
      sources: [{ ...SOURCE, retrievedAt: '2027-03-03T03:03:03.000Z', notes: 'reworded' }],
    };
    expect(bakeRevisionOf(relocked)).toBe(bakeRevisionOf(LOCK));
  });

  it('is a non-negative integer that fits a signed 32-bit slot', () => {
    for (const lock of [LOCK, readSourceLock(FIXTURE_LOCK_PATH), { ...LOCK, sources: [] }]) {
      const revision = bakeRevisionOf(lock);
      expect(Number.isInteger(revision)).toBe(true);
      expect(revision).toBeGreaterThanOrEqual(0);
      expect(revision).toBeLessThan(2_147_483_647);
    }
  });
});

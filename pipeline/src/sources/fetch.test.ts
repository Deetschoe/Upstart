import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The backoff schedule is 5–60 seconds and the validation schedule is 20–60. Neither is
// worth waiting for, and neither is what these tests are about; the retry *counts* still
// hold because the mock records every wait it was asked for.
const { waits } = vi.hoisted(() => ({ waits: [] as number[] }));
vi.mock('node:timers/promises', () => ({
  setTimeout: (ms: number): Promise<void> => {
    waits.push(ms);
    return Promise.resolve();
  },
}));

const { AOI } = await import('../config/aoi.js');
const { SourceIntegrityError } = await import('../core/errors.js');
const { sha256Hex } = await import('../core/hash.js');
const { roundTo } = await import('../core/num.js');
const { FIXTURE_LOCK_PATH, readFixture } = await import('../test-support/fixtures.js');
const { isSourceLock, readSourceLock } = await import('./lock.js');
const { SOURCES, sourceById } = await import('./registry.js');
const { fetchSources } = await import('./fetch.js');

const scratch = mkdtempSync(join(tmpdir(), 'grandfun-fetch-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

interface Call {
  readonly url: string;
  readonly method: string;
  readonly userAgent: string | undefined;
  readonly contentType: string | undefined;
}

let calls: Call[] = [];

/**
 * What each source's endpoint returns, keyed by source id.
 *
 * The fixture bytes are what the canonicalisers and `describe` gates already accept, so a
 * happy-path run reproduces the committed fixture lock exactly — which is the strongest
 * available check that the fetcher and the pin agree.
 */
function defaultPayloads(): Map<string, Uint8Array> {
  // The tree canonicaliser wants the bare array Socrata sends, not the `{rowCount, rows}`
  // form it produces, so the fixture is unwrapped back into a response body.
  const trees = JSON.parse(new TextDecoder().decode(readFixture('datasf-street-trees.json'))) as {
    rows: unknown[];
  };
  return new Map<string, Uint8Array>([
    ['osm-overpass', readFixture('osm-overpass.json')],
    ['datasf-buildings', readFixture('datasf-buildings.geojson')],
    ['datasf-neighborhoods', readFixture('datasf-neighborhoods.geojson')],
    ['datasf-street-trees', new TextEncoder().encode(JSON.stringify(trees.rows))],
    ['usgs-3dep', readFixture('usgs-3dep.tif')],
  ]);
}

/**
 * Copies bytes into a plain `ArrayBuffer` so `Response` will accept them.
 *
 * `readFileSync` hands back a `Uint8Array<ArrayBufferLike>`, and `BodyInit` will not take
 * one because `ArrayBufferLike` admits a `SharedArrayBuffer`.
 */
function body(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

/** Maps a request url back to the source that built it. */
function sourceIdFor(url: string): string {
  for (const source of SOURCES) {
    for (const request of source.buildRequests(AOI)) {
      if (request.url === url || request.fallbackUrls.includes(url)) return source.id;
    }
  }
  throw new Error(`no source builds ${url}`);
}

type Responder = (id: string, url: string, attempt: number) => Response | Promise<Response>;

function serve(responder?: Responder): void {
  const payloads = defaultPayloads();
  const seen = new Map<string, number>();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit): Promise<Response> => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({
      url,
      method: init.method ?? 'GET',
      userAgent: headers['user-agent'],
      contentType: headers['content-type'],
    });
    const id = sourceIdFor(url);
    const attempt = (seen.get(url) ?? 0) + 1;
    seen.set(url, attempt);
    if (responder !== undefined) return responder(id, url, attempt);
    return new Response(body(payloads.get(id) ?? new Uint8Array(0)), { status: 200 });
  });
}

function ok(id: string): Response {
  return new Response(body(defaultPayloads().get(id) ?? new Uint8Array(0)), { status: 200 });
}

let run = 0;
function paths(): { cacheDir: string; lockPath: string } {
  run += 1;
  const dir = join(scratch, `run-${String(run)}`);
  return { cacheDir: join(dir, 'cache'), lockPath: join(dir, 'sources.lock.json') };
}

beforeEach(() => {
  calls = [];
  waits.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchSources', () => {
  it('downloads every source, caches it, and pins it', async () => {
    serve();
    const { cacheDir, lockPath } = paths();
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });

    expect(isSourceLock(lock)).toBe(true);
    expect(lock.area).toBe('mission16th');
    expect(lock.sources.map((entry) => entry.id)).toEqual(SOURCES.map((source) => source.id));
    for (const source of SOURCES) {
      const path = join(cacheDir, source.fileName);
      expect(existsSync(path), source.id).toBe(true);
      const entry = lock.sources.find((candidate) => candidate.id === source.id);
      const bytes = new Uint8Array(readFileSync(path));
      // The pin has to describe the bytes on disk, not the bytes that came off the wire.
      expect(entry?.byteLength, source.id).toBe(bytes.byteLength);
      expect(entry?.sha256, source.id).toBe(sha256Hex(bytes));
    }
  });

  it('reproduces the committed fixture pin from the same bytes', async () => {
    // The strongest check available without the network: feed the fetcher the fixture
    // payloads and it should arrive at the digests the fixture lock already records.
    serve();
    const { cacheDir, lockPath } = paths();
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });
    const fixture = readSourceLock(FIXTURE_LOCK_PATH);
    for (const source of SOURCES) {
      const produced = lock.sources.find((entry) => entry.id === source.id);
      const pinned = fixture.sources.find((entry) => entry.id === source.id);
      expect(produced?.sha256, source.id).toBe(pinned?.sha256);
      expect(produced?.datasetVersion, source.id).toBe(pinned?.datasetVersion);
    }
  });

  it('records the verbatim request beside the payload it produced', async () => {
    // "Source/provenance records exist for every input" means re-obtainable, so the lock
    // carries the url and a fingerprint over url plus body — the query is in the body for
    // Overpass, and a lock that recorded only the url could not tell two bakes apart.
    serve();
    const { cacheDir, lockPath } = paths();
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });
    const osm = lock.sources.find((entry) => entry.id === 'osm-overpass');
    expect(osm?.requests).toHaveLength(3);
    expect(new Set(osm?.requests.map((request) => request.url)).size).toBe(1);
    expect(new Set(osm?.requests.map((request) => request.fingerprint)).size).toBe(3);
    for (const request of osm?.requests ?? []) {
      expect(request.method).toBe('POST');
      expect(request.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('identifies itself, because Overpass rejects an anonymous client', async () => {
    // HTTP 406 before it even looks at the query. The content type goes out on the POST and
    // must not go out on the GETs.
    serve();
    const { cacheDir, lockPath } = paths();
    await fetchSources({ relock: false, cacheDir, lockPath });
    expect(calls).toHaveLength(7);
    for (const call of calls) {
      expect(call.userAgent).toMatch(/^GrandFun-GrandCity-Pipeline\//);
      expect(call.userAgent).toContain('+https://');
      if (call.method === 'POST')
        expect(call.contentType).toBe('application/x-www-form-urlencoded');
      else expect(call.contentType).toBeUndefined();
    }
  });

  it('writes the cache before the lock, so a mid-run failure leaves the old pin intact', async () => {
    // Ordering matters: everything is downloaded and described before anything is written,
    // so a lockfile can never describe two new sources and three old ones.
    const { cacheDir, lockPath } = paths();
    serve((id) => {
      if (id === 'usgs-3dep') return new Response('gone', { status: 500 });
      return ok(id);
    });
    await expect(fetchSources({ relock: false, cacheDir, lockPath })).rejects.toThrow(
      SourceIntegrityError,
    );
    expect(existsSync(lockPath)).toBe(false);
  });
});

describe('fetchSources, against a flaky upstream', () => {
  it('retries a 504 and rotates to the mirror rather than hammering one host', async () => {
    // A 504 from the Overpass dispatcher means that instance is saturated; the next attempt
    // is far more likely to succeed somewhere else.
    const { cacheDir, lockPath } = paths();
    const primary = 'https://overpass-api.de/api/interpreter';
    let refusals = 0;
    serve((id, url) => {
      if (id === 'osm-overpass' && url === primary && refusals < 3) {
        refusals += 1;
        return new Response('gateway timeout', { status: 504 });
      }
      return ok(id);
    });
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });
    expect(lock.sources).toHaveLength(5);
    // Each of the three Overpass parts hits the saturated primary once and completes on the
    // mirror, so the whole source costs three 5-second waits rather than climbing the
    // schedule — the rotation is what keeps the backoff shallow.
    expect(calls.filter((call) => call.url.includes('kumi.systems'))).toHaveLength(3);
    expect(waits).toEqual([5_000, 5_000, 5_000]);
  });

  it('gives up with a named error rather than baking an empty city', async () => {
    const { cacheDir, lockPath } = paths();
    serve((id) => (id === 'osm-overpass' ? new Response('', { status: 504 }) : ok(id)));
    const error = await fetchSources({ relock: false, cacheDir, lockPath }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(SourceIntegrityError);
    // The summary names the source; the cause names the part and the status. A transport
    // failure is wrapped by the validation loop, so the operator needs both links.
    expect((error as Error).message).toBe('osm-overpass: no usable payload after 3 full attempts');
    const cause = (error as { cause?: { message?: string; cause?: { message?: string } } }).cause;
    expect(cause?.message).toBe('osm-overpass part 1: download failed after 5 attempts');
    expect(cause?.cause?.message).toContain('HTTP 504');
    // 3 validation attempts × 5 transport attempts on part 1, and it never reaches part 2.
    expect(calls).toHaveLength(15);
  });

  it('re-fetches everything when a 200 turns out to be a failure', async () => {
    // Overpass answers an out-of-memory query with HTTP 200 and a `remark`. That is not a
    // transport failure, so the transport loop cannot see it; the validation loop refetches
    // every part, twice, before giving up.
    const { cacheDir, lockPath } = paths();
    const remark = new TextEncoder().encode(
      JSON.stringify({ version: 0.6, elements: [], remark: 'runtime error: out of memory' }),
    );
    serve((id) => (id === 'osm-overpass' ? new Response(remark, { status: 200 }) : ok(id)));
    await expect(fetchSources({ relock: false, cacheDir, lockPath })).rejects.toThrow(
      'osm-overpass: no usable payload after 3 full attempts',
    );
    // Three full attempts at three parts each, and no transport retries — every response
    // was a clean 200.
    expect(calls.filter((call) => call.url.includes('interpreter'))).toHaveLength(9);
    expect(waits).toEqual([20_000, 60_000]);
  });

  it('names the upstream failure in the cause chain, not just "it failed"', async () => {
    const { cacheDir, lockPath } = paths();
    const remark = new TextEncoder().encode(
      JSON.stringify({ version: 0.6, elements: [], remark: 'runtime error: out of memory' }),
    );
    serve((id) => (id === 'osm-overpass' ? new Response(remark, { status: 200 }) : ok(id)));
    const error = await fetchSources({ relock: false, cacheDir, lockPath }).catch(
      (caught: unknown) => caught,
    );
    // `tools/run.mjs` prints the chain, so the actionable sentence has to survive to the
    // second link rather than being flattened into the summary.
    const cause = (error as { cause?: { message?: string } }).cause;
    expect(cause?.message).toContain('Overpass reported: runtime error: out of memory');
  });

  it('refuses a well-formed empty result, which upstream also returns under load', async () => {
    const { cacheDir, lockPath } = paths();
    const empty = new TextEncoder().encode(JSON.stringify({ version: 0.6, elements: [] }));
    serve((id) => (id === 'osm-overpass' ? new Response(empty, { status: 200 }) : ok(id)));
    const error = await fetchSources({ relock: false, cacheDir, lockPath }).catch(
      (caught: unknown) => caught,
    );
    expect((error as { cause?: { message?: string } }).cause?.message).toContain(
      'check aoi.fetchBounds',
    );
  });

  it('rejects a TIFF that is really a JSON error document', async () => {
    // An ArcGIS ImageServer under maintenance answers with a JSON error carrying an
    // `image/tiff` content type. The describe gate reads the raster rather than the header,
    // which is the only reading that catches it.
    const { cacheDir, lockPath } = paths();
    const maintenance = new TextEncoder().encode(
      JSON.stringify({ error: { code: 503, message: 'Service unavailable' } }),
    );
    serve((id) => (id === 'usgs-3dep' ? new Response(maintenance, { status: 200 }) : ok(id)));
    await expect(fetchSources({ relock: false, cacheDir, lockPath })).rejects.toThrow(
      'usgs-3dep: no usable payload after 3 full attempts',
    );
  });
});

describe('fetchSources, run a second time', () => {
  async function pinOnce(): Promise<{ cacheDir: string; lockPath: string }> {
    serve();
    const where = paths();
    await fetchSources({ relock: false, ...where });
    vi.unstubAllGlobals();
    calls = [];
    return where;
  }

  it('verifies rather than rewrites when upstream has not moved', async () => {
    // This is the check that catches "the bake broke and nobody changed anything". It has to
    // leave the file alone: rewriting an identical lock churns the mtime for no reason.
    const where = await pinOnce();
    const before = statSync(where.lockPath).mtimeMs;
    const bytes = readFileSync(where.lockPath);
    serve();
    const lock = await fetchSources({ relock: false, ...where });
    expect(lock.sources).toHaveLength(5);
    expect(readFileSync(where.lockPath)).toEqual(bytes);
    expect(statSync(where.lockPath).mtimeMs).toBe(before);
  });

  it('refuses to move the pin on its own when upstream has changed', async () => {
    // Bake output would change without anyone deciding to let it. The cache is updated so
    // the difference can be inspected, but the lock is not.
    const where = await pinOnce();
    const pinned = readFileSync(where.lockPath);
    const drifted = JSON.parse(
      new TextDecoder().decode(readFixture('datasf-neighborhoods.geojson')),
    ) as { features: Record<string, unknown>[] };
    const first = drifted.features[0];
    if (first !== undefined) first['properties'] = { nhood: 'Renamedville' };
    const changed = new TextEncoder().encode(JSON.stringify(drifted));

    serve((id) =>
      id === 'datasf-neighborhoods' ? new Response(changed, { status: 200 }) : ok(id),
    );
    await expect(fetchSources({ relock: false, ...where })).rejects.toThrow(
      'Upstream data no longer matches',
    );
    await expect(fetchSources({ relock: false, ...where })).rejects.toThrow('`--relock`');
    expect(readFileSync(where.lockPath)).toEqual(pinned);
    // The new bytes are on disk, so the difference is inspectable rather than merely
    // asserted.
    expect(
      new Uint8Array(readFileSync(join(where.cacheDir, 'datasf-neighborhoods.geojson'))),
    ).toEqual(changed);
  });

  it('accepts the change when someone asks for it explicitly', async () => {
    const where = await pinOnce();
    const drifted = JSON.parse(
      new TextDecoder().decode(readFixture('datasf-neighborhoods.geojson')),
    ) as { features: Record<string, unknown>[] };
    const first = drifted.features[0];
    if (first !== undefined) first['properties'] = { nhood: 'Renamedville' };
    const changed = new TextEncoder().encode(JSON.stringify(drifted));

    serve((id) =>
      id === 'datasf-neighborhoods' ? new Response(changed, { status: 200 }) : ok(id),
    );
    const lock = await fetchSources({ relock: true, ...where });
    const entry = lock.sources.find((candidate) => candidate.id === 'datasf-neighborhoods');
    expect(entry?.sha256).toBe(sha256Hex(changed));
    expect(entry?.datasetVersion).toBe('1 boundaries: Renamedville');
    // And it is on disk, not merely returned.
    expect(readSourceLock(where.lockPath).sources).toEqual(lock.sources);
  });

  it('leaves the other four digests exactly as they were', async () => {
    const where = await pinOnce();
    const before = readSourceLock(where.lockPath);
    const drifted = JSON.parse(
      new TextDecoder().decode(readFixture('datasf-neighborhoods.geojson')),
    ) as { features: Record<string, unknown>[] };
    const first = drifted.features[0];
    if (first !== undefined) first['properties'] = { nhood: 'Renamedville' };
    serve((id) =>
      id === 'datasf-neighborhoods'
        ? new Response(new TextEncoder().encode(JSON.stringify(drifted)), { status: 200 })
        : ok(id),
    );
    const after = await fetchSources({ relock: true, ...where });
    for (const source of SOURCES) {
      if (source.id === 'datasf-neighborhoods') continue;
      const wasEntry = before.sources.find((entry) => entry.id === source.id);
      const isEntry = after.sources.find((entry) => entry.id === source.id);
      expect(isEntry?.sha256, source.id).toBe(wasEntry?.sha256);
      expect(isEntry?.datasetVersion, source.id).toBe(wasEntry?.datasetVersion);
    }
    // `retrievedAt` is deliberately not asserted: a relock redownloads all five and restamps
    // every one of them, so the field records when the bytes were last seen, not when they
    // last changed. Provenance for "these bytes" is `sha256`; the timestamp is the fetch.
  });
});

describe('the fetched lock', () => {
  it('records the fetch box, so a later bake can tell the AOI moved', async () => {
    serve();
    const { cacheDir, lockPath } = paths();
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });
    expect(lock.fetchFootprint).toEqual({
      minX: roundTo(AOI.fetchFootprint.minX, 3),
      maxX: roundTo(AOI.fetchFootprint.maxX, 3),
      minZ: roundTo(AOI.fetchFootprint.minZ, 3),
      maxZ: roundTo(AOI.fetchFootprint.maxZ, 3),
    });
  });

  it('carries the licence text forward from the registry, not from the response', async () => {
    // The obligation is a property of the dataset, and nothing upstream sends it. Copying it
    // from the descriptor is what makes the bake's source manifest checkable.
    serve();
    const { cacheDir, lockPath } = paths();
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });
    const osm = lock.sources.find((entry) => entry.id === 'osm-overpass');
    expect(osm?.licence).toBe('ODbL-1.0');
    expect(osm?.attribution).toBe('© OpenStreetMap contributors');
    expect(osm?.notes).toBe(sourceById('osm-overpass').notes);
  });

  it('stamps a retrieval instant that the bake will later reuse verbatim', async () => {
    // `retrievedAt` is the one field taken from the clock, and it is the field every
    // manifest's `submittedAt` is copied from — so the bake stays a function of the pin
    // rather than of when it ran.
    serve();
    const { cacheDir, lockPath } = paths();
    const lock = await fetchSources({ relock: false, cacheDir, lockPath });
    for (const entry of lock.sources) {
      expect(entry.retrievedAt, entry.id).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    }
  });
});

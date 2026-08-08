import { PROVENANCE_SCHEMA_VERSION } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { AOI } from '../config/aoi.js';
import { SourceDataError } from '../core/errors.js';
import { readSourceLock } from './lock.js';
import { FIXTURE_LOCK_PATH, readFixture } from '../test-support/fixtures.js';
import {
  DEM_METRES_PER_PIXEL,
  OSM_SNAPSHOT_ISO,
  PIPELINE_AUTHOR,
  SOURCES,
  provenanceFor,
  sourceById,
} from './registry.js';
import type { SourceDescriptor } from './registry.js';

const encoder = new TextEncoder();
const encode = (value: unknown): Uint8Array => encoder.encode(JSON.stringify(value));
const decode = (bytes: Uint8Array): Record<string, unknown> =>
  JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;

const OSM = sourceById('osm-overpass');
const TREES = sourceById('datasf-street-trees');

/**
 * The `$where` predicate of a Socrata source's only request.
 *
 * Read back through `URLSearchParams` rather than `decodeURIComponent`, which leaves the
 * `+` that encodes a space in a query string.
 */
function soqlWhere(id: string): string {
  const url = sourceById(id).buildRequests(AOI)[0]?.url ?? '';
  return new URL(url).searchParams.get('$where') ?? '';
}

/** A minimal Overpass response, in the shape the real server returns. */
function overpassResponse(elements: unknown[], extra: Record<string, unknown> = {}): Uint8Array {
  return encode({
    version: 0.6,
    generator: 'Overpass API 0.7.62.7 0866tfd7',
    osm3s: { timestamp_osm_base: '2026-08-08T13:42:11Z' },
    elements,
    ...extra,
  });
}

describe('SOURCES', () => {
  it('is the four datasets the brief named, plus the neighbourhood boundary', () => {
    // OSM, DataSF footprints and USGS terrain are the three inputs the brief specifies.
    // Neighbourhoods and street trees are DataSF too, fetched rather than hard-coded so
    // every field in a manifest has a provenance record behind it.
    expect(SOURCES.map((source) => source.id)).toEqual([
      'osm-overpass',
      'datasf-buildings',
      'datasf-neighborhoods',
      'datasf-street-trees',
      'usgs-3dep',
    ]);
    expect(Object.isFrozen(SOURCES)).toBe(true);
  });

  it('records origin, date and licence for every input, with no gaps', () => {
    // The acceptance criterion is "source/provenance records exist for every input", so the
    // check is over all of them rather than over one representative.
    for (const source of SOURCES) {
      expect(source.title.length, source.id).toBeGreaterThan(10);
      expect(source.sourceUrl, source.id).toMatch(/^https:\/\//);
      expect(source.licence, source.id).toMatch(/^(ODbL-1\.0|public-domain)$/);
      expect(source.mediaType.length, source.id).toBeGreaterThan(0);
      // Notes carry the obligation, not just the name of the licence.
      expect(source.notes.length, source.id).toBeGreaterThan(80);
    }
  });

  it('attributes the one source that requires it, and says why in its notes', () => {
    // ODbL is the only share-alike licence here and the only one with a standing obligation
    // wherever the derived geometry is displayed.
    const attributed = SOURCES.filter((source) => source.attribution !== null);
    expect(attributed).toHaveLength(SOURCES.length);
    expect(OSM.attribution).toBe('© OpenStreetMap contributors');
    expect(OSM.notes).toContain('Attribution is required');
    expect(OSM.notes).toContain('ODbL');
  });

  it('names its cache file after itself, so a stray file in .cache is obvious', () => {
    for (const source of SOURCES) {
      expect(source.fileName.startsWith(source.id), source.id).toBe(true);
      expect(source.fileName).not.toContain('/');
    }
  });

  it('agrees with the committed lock, which is the thing that makes the pin real', () => {
    // If a descriptor were renamed without re-fetching, the bake would look for a cache file
    // the lock never pinned.
    const lock = readSourceLock(FIXTURE_LOCK_PATH);
    expect(lock.sources.map((entry) => entry.id)).toEqual(SOURCES.map((source) => source.id));
    for (const source of SOURCES) {
      const entry = lock.sources.find((candidate) => candidate.id === source.id);
      expect(entry?.fileName, source.id).toBe(source.fileName);
      expect(entry?.licence, source.id).toBe(source.licence);
      // The fixture lock prefixes every title with "FIXTURE — " so nobody mistakes a
      // synthetic payload for a download; the rest of the title has to match.
      expect(entry?.title, source.id).toContain(source.title);
    }
  });

  it('lets a source with no canonicaliser issue exactly one request', () => {
    // `canonicalise` is also where multiple responses are merged back into one payload, so a
    // multi-request source without one would cache only its last response.
    for (const source of SOURCES) {
      const requests = source.buildRequests(AOI);
      expect(requests.length, source.id).toBeGreaterThan(0);
      if (source.canonicalise === undefined) expect(requests, source.id).toHaveLength(1);
    }
  });
});

describe('sourceById', () => {
  it('finds a source by the key that appears in errors and in the lock', () => {
    expect(sourceById('usgs-3dep').fileName).toBe('usgs-3dep.tif');
  });

  it('names the missing id rather than returning undefined', () => {
    expect(() => sourceById('datasf-parcels')).toThrow(SourceDataError);
    expect(() => sourceById('datasf-parcels')).toThrow(
      'datasf-parcels: registry — no such source is registered',
    );
  });
});

describe('buildRequests', () => {
  it('is a pure function of the AOI, which is what makes the cache key stable', () => {
    // The request is fingerprinted into the lock. A timestamp, a nonce or a random mirror
    // choice in here would invalidate the pin on every fetch.
    for (const source of SOURCES) {
      expect(source.buildRequests(AOI), source.id).toEqual(source.buildRequests(AOI));
    }
  });

  it('asks every host over TLS', () => {
    for (const source of SOURCES) {
      for (const request of source.buildRequests(AOI)) {
        expect(request.url, source.id).toMatch(/^https:\/\//);
        for (const fallback of request.fallbackUrls) expect(fallback).toMatch(/^https:\/\//);
      }
    }
  });

  it('carries the pinned AOI box into every query', () => {
    // Every one of them is bounded, in the units and axis order that host wants. A source
    // that forgot its predicate would download the whole city and still validate.
    const bodies = OSM.buildRequests(AOI).map((request) => decodeURIComponent(request.body ?? ''));
    for (const body of bodies) {
      // Overpass: south,west,north,east.
      expect(body).toContain('(37.7605597,-122.4258829,37.7687587,-122.4155546)');
    }
    // Socrata WKT: longitude first, the opposite order, which is the trap this pins.
    expect(soqlWhere('datasf-buildings')).toBe(
      "intersects(shape,'POLYGON((-122.4258829 37.7605597, -122.4155546 37.7605597, " +
        "-122.4155546 37.7687587, -122.4258829 37.7687587, -122.4258829 37.7605597))')",
    );
    // The tree inventory has no geometry column — its `location` field is Socrata's legacy
    // lat/lon record rather than a Point — so it gets a numeric box instead.
    expect(soqlWhere('datasf-street-trees')).toBe(
      'latitude between 37.7605597 and 37.7687587 and ' +
        'longitude between -122.4258829 and -122.4155546',
    );
  });

  it('pins OpenStreetMap to an attic snapshot rather than to "now"', () => {
    // Without this the bake is only as reproducible as the last edit to Valencia Street.
    expect(OSM_SNAPSHOT_ISO).toBe('2026-08-01T00:00:00Z');
    const bodies = OSM.buildRequests(AOI).map((request) => decodeURIComponent(request.body ?? ''));
    expect(bodies).toHaveLength(3);
    for (const body of bodies) expect(body).toContain(`[date:"${OSM_SNAPSHOT_ISO}"]`);
    expect(OSM.notes).toContain(OSM_SNAPSHOT_ISO);
  });

  it('splits Overpass into one statement per request, which is the only form that completes', () => {
    // A single union of the three answers "Query run out of memory using about 2048 MB" —
    // with HTTP 200 and an empty element list, which is why the remark check exists.
    const bodies = OSM.buildRequests(AOI).map((request) => decodeURIComponent(request.body ?? ''));
    expect(bodies[0]).toContain('way["highway"]');
    expect(bodies[1]).toContain('way["building"]');
    expect(bodies[2]).toContain('node["highway"="street_lamp"]');
    for (const body of bodies) {
      expect(body.split(';').filter((part) => part.trim().length > 0)).toHaveLength(3);
      expect(body).not.toContain('natural"="tree');
    }
  });

  it('offers Overpass a mirror, and nothing else one', () => {
    // The public dispatcher answers 504 under load often enough that waiting is not a
    // strategy. Both hosts run full-history instances, which `[date:]` requires; the DataSF
    // and USGS endpoints have no equivalent and must not gain a guessed one.
    for (const request of OSM.buildRequests(AOI)) {
      expect(request.fallbackUrls).toEqual(['https://overpass.kumi.systems/api/interpreter']);
    }
    for (const source of SOURCES) {
      if (source.id === 'osm-overpass') continue;
      for (const request of source.buildRequests(AOI)) {
        expect(request.fallbackUrls, source.id).toEqual([]);
      }
    }
  });

  it('sizes the DEM request from the fetch footprint, not from a guess', () => {
    const request = sourceById('usgs-3dep').buildRequests(AOI)[0];
    const width = (AOI.fetchFootprint.maxX - AOI.fetchFootprint.minX) / DEM_METRES_PER_PIXEL;
    const height = (AOI.fetchFootprint.maxZ - AOI.fetchFootprint.minZ) / DEM_METRES_PER_PIXEL;
    expect([width, height]).toEqual([455, 455]);
    expect(decodeURIComponent(request?.url ?? '')).toContain('size=455,455');
    // Float samples with an explicit nodata value: an 8-bit hillshade would quantise 30 m of
    // relief into steps a metre high, and an unset nodata would read the sea as 0 m ground.
    expect(request?.url).toContain('pixelType=F32');
    expect(request?.url).toContain('noData=-999999');
    // 2 m per pixel against a 15.6 m terrain grid: oversampled on purpose, so the grid is
    // the limit rather than the source.
    expect(DEM_METRES_PER_PIXEL).toBeLessThan(15.625 / 4);
  });

  it('sends a body only where the protocol takes one', () => {
    for (const source of SOURCES) {
      for (const request of source.buildRequests(AOI)) {
        if (request.method === 'GET') {
          expect(request.body, source.id).toBeNull();
          expect(request.contentType, source.id).toBeNull();
        } else {
          expect(typeof request.body, source.id).toBe('string');
          expect(request.contentType, source.id).toBe('application/x-www-form-urlencoded');
        }
      }
    }
  });
});

describe('describe', () => {
  it('version-stamps every fixture payload, and the stamp is what the lock recorded', () => {
    // The same call runs at fetch time and again at bake time, so a stamp that drifted would
    // be a cache file that is no longer the file that was pinned.
    const lock = readSourceLock(FIXTURE_LOCK_PATH);
    const stamps = SOURCES.map((source) => source.describe(readFixture(source.fileName)));
    expect(stamps).toEqual([
      'attic 2026-08-01T00:00:00Z, 18 ways, 2 nodes',
      '35 footprints, data_as_of 2026-01-15, median height 16.47 m',
      '1 boundaries: Testville',
      '41 rows, 39 of plant type Tree, 2 species, median dbh 11.0 in',
      '48×48 float32, 19.76 m/px, elevation 13.50–29.33 m NAVD88',
    ]);
    expect(lock.sources.map((entry) => entry.datasetVersion)).toEqual(stamps);
  });

  it('rejects a captive portal page before any geometry is built', () => {
    // The specific failure this gate exists for: a hotel wifi or a proxy answering 200 with
    // HTML. Without it the first symptom is a triangulator dereferencing null.
    //
    // It has to be a SourceDataError and not an OutputError, because `tools/run.mjs` prints
    // the class name: telling an operator their bake is broken when a proxy served them a
    // login page sends them to the wrong file.
    const html = encoder.encode('<!doctype html><title>Sign in</title>');
    for (const source of SOURCES) {
      expect(() => source.describe(html), source.id).toThrow(SourceDataError);
      expect(() => source.describe(html), source.id).toThrow(source.id);
    }
    expect(() => OSM.describe(html)).toThrow(
      'osm-overpass: $ — payload is not valid JSON; it begins ' +
        '"<!doctype html><title>Sign in</title>"',
    );
  });

  it('rejects a well-formed response that is empty, which is not a valid answer here', () => {
    // Overpass reports out-of-memory as an empty element list with HTTP 200. For this AOI
    // "no streets and no buildings" is a wrong bounding box, never a fact.
    expect(() => OSM.describe(overpassResponse([]))).toThrow(
      'Overpass returned no elements for the area of interest — check aoi.fetchBounds',
    );
    expect(() => sourceById('datasf-buildings').describe(encode({ features: [] }))).toThrow(
      'no building footprints in the area',
    );
    expect(() => sourceById('datasf-neighborhoods').describe(encode({ features: [] }))).toThrow(
      'the area of interest is in no neighborhood',
    );
    expect(() => TREES.describe(encode({ rows: [] }))).toThrow('no street trees in the area');
  });

  it('names the field it could not read, not just the file', () => {
    expect(() =>
      sourceById('datasf-buildings').describe(encode({ type: 'FeatureCollection' })),
    ).toThrow('datasf-buildings: $.features — missing or not an array');
    expect(() => TREES.describe(encode({ rowCount: 3 }))).toThrow(
      'datasf-street-trees: $.rows — missing or not an array',
    );
  });
});

describe('the Overpass canonicaliser', () => {
  it('drops the header that changes when the data does not', () => {
    // Overpass stamps every response with the database's *current* base timestamp even for a
    // fixed attic query. Keeping it would break the pin on every re-fetch, and a pin that
    // cries wolf is a pin nobody re-runs.
    const a = overpassResponse([{ type: 'node', id: 1, lat: 37.76, lon: -122.42, tags: {} }]);
    const b = overpassResponse([{ type: 'node', id: 1, lat: 37.76, lon: -122.42, tags: {} }], {
      osm3s: { timestamp_osm_base: '2026-08-09T00:00:00Z' },
    });
    const canonical = OSM.canonicalise?.([a]);
    expect(canonical).toEqual(OSM.canonicalise?.([b]));
    const parsed = decode(canonical ?? new Uint8Array(0));
    expect(Object.keys(parsed)).toEqual(['atticSnapshot', 'elementCount', 'elements']);
    expect(parsed['atticSnapshot']).toBe(OSM_SNAPSHOT_ISO);
  });

  it('merges the three responses and counts a shared way once', () => {
    // A pedestrian arcade tagged both `highway` and `building` comes back from two of the
    // three queries. Counting it twice would make elementCount a lie.
    const way = {
      type: 'way',
      id: 24_601,
      tags: { highway: 'footway', building: 'yes' },
      geometry: [
        { lat: 37.765, lon: -122.42 },
        { lat: 37.766, lon: -122.42 },
      ],
    };
    const canonical = OSM.canonicalise?.([overpassResponse([way]), overpassResponse([way])]);
    const parsed = decode(canonical ?? new Uint8Array(0));
    expect(parsed['elementCount']).toBe(1);
    expect((parsed['elements'] as unknown[]).length).toBe(1);
  });

  it('sorts by type then id, so the bytes do not depend on which query answered first', () => {
    const node = (id: number): unknown => ({ type: 'node', id, lat: 37.76, lon: -122.42 });
    const way = (id: number): unknown => ({
      type: 'way',
      id,
      geometry: [{ lat: 37.76, lon: -122.42 }],
    });
    const forward = OSM.canonicalise?.([overpassResponse([way(9), node(3), way(2), node(11)])]);
    const reverse = OSM.canonicalise?.([overpassResponse([node(11), way(2), node(3), way(9)])]);
    expect(forward).toEqual(reverse);
    const elements = decode(forward ?? new Uint8Array(0))['elements'] as Record<string, unknown>[];
    expect(
      elements.map((element) => `${String(element['type'])}/${String(element['id'])}`),
    ).toEqual(['node/3', 'node/11', 'way/2', 'way/9']);
  });

  it('sorts tags too, because tag order is not a fact about the data', () => {
    const first = overpassResponse([
      { type: 'node', id: 1, lat: 37.76, lon: -122.42, tags: { highway: 'street_lamp', ref: '7' } },
    ]);
    const second = overpassResponse([
      { type: 'node', id: 1, lat: 37.76, lon: -122.42, tags: { ref: '7', highway: 'street_lamp' } },
    ]);
    expect(OSM.canonicalise?.([first])).toEqual(OSM.canonicalise?.([second]));
  });

  it('rounds coordinates to 11 mm, finer than anything a 250 m tile expresses', () => {
    const canonical = OSM.canonicalise?.([
      overpassResponse([
        { type: 'node', id: 1, lat: 37.765123456789, lon: -122.4212345678, tags: {} },
      ]),
    ]);
    const element = (
      decode(canonical ?? new Uint8Array(0))['elements'] as Record<string, unknown>[]
    )[0];
    expect(element?.['lat']).toBe(37.7651235);
    expect(element?.['lon']).toBe(-122.4212346);
  });

  it('turns a 200 OK that is really a failure into a named error', () => {
    // The `remark` field is how Overpass reports out-of-memory, timeout and dispatcher
    // overload. Read here, the failure names itself instead of arriving three layers later
    // as "the server was probably busy".
    const body = overpassResponse([], { remark: 'runtime error: Query run out of memory' });
    expect(() => OSM.canonicalise?.([body])).toThrow(SourceDataError);
    expect(() => OSM.canonicalise?.([body])).toThrow(
      'osm-overpass: $[0].remark — Overpass reported: runtime error: Query run out of memory',
    );
  });

  it('points at which of the three responses was bad', () => {
    const good = overpassResponse([{ type: 'node', id: 1, lat: 37.76, lon: -122.42 }]);
    expect(() => OSM.canonicalise?.([good, good, encode({ version: 0.6 })])).toThrow(
      '$[2].elements — missing or not an array',
    );
  });

  it('refuses a coordinate that is not a number rather than baking a NaN', () => {
    const body = overpassResponse([{ type: 'node', id: 1, lat: null, lon: -122.42 }]);
    expect(() => OSM.canonicalise?.([body])).toThrow('coordinate is not finite');
  });

  it('is idempotent, so re-canonicalising a cache file is a no-op', () => {
    // The canonical form is itself a valid input shape. If a second pass changed the bytes,
    // `pnpm bake:fetch` could not be used as a verification pass against an existing cache.
    const once = OSM.canonicalise?.([readFixture(OSM.fileName)]);
    const twice = OSM.canonicalise?.([once ?? new Uint8Array(0)]);
    expect(twice).toEqual(once);
    expect(once).toEqual(readFixture(OSM.fileName));
  });
});

describe('the street-tree canonicaliser', () => {
  it('keeps only the columns the bake places a tree from', () => {
    const canonical = TREES.canonicalise?.([
      encode([
        {
          treeid: '41',
          planttype: 'Tree',
          qspecies: 'Platanus x hispanica',
          dbh: '11',
          latitude: '37.7651234567',
          longitude: '-122.4212345678',
          address: '1234 Valencia St',
          permit_notes: 'irrelevant',
        },
      ]),
    ]);
    const rows = decode(canonical ?? new Uint8Array(0))['rows'] as Record<string, unknown>[];
    expect(Object.keys(rows[0] ?? {})).toEqual([
      'treeid',
      'planttype',
      'qspecies',
      'dbh',
      'latitude',
      'longitude',
    ]);
    expect(rows[0]?.['latitude']).toBe(37.7651235);
    expect(rows[0]?.['dbh']).toBe(11);
  });

  it('drops a row it could not place, at fetch time rather than downstream', () => {
    // The cached payload is then exactly the set of trees the bake will consider, so the
    // row count in the lock is the number a reader can check against the report.
    const canonical = TREES.canonicalise?.([
      encode([
        { treeid: '1', latitude: '37.765', longitude: '-122.421' },
        { treeid: '2', latitude: '37.765' },
        { latitude: '37.765', longitude: '-122.421' },
        { treeid: '4', latitude: 'unknown', longitude: '-122.421' },
      ]),
    ]);
    const parsed = decode(canonical ?? new Uint8Array(0));
    expect(parsed['rowCount']).toBe(1);
  });

  it('re-sorts numerically, because Socrata orders treeid as text', () => {
    // `$order=treeid` on a text column puts 100 before 20. Sorting locally makes the bytes a
    // function of the row set rather than of the warehouse's collation.
    const row = (id: string): unknown => ({
      treeid: id,
      latitude: '37.765',
      longitude: '-122.421',
    });
    const canonical = TREES.canonicalise?.([encode([row('100'), row('20'), row('3')])]);
    const rows = decode(canonical ?? new Uint8Array(0))['rows'] as Record<string, unknown>[];
    expect(rows.map((entry) => entry['treeid'])).toEqual(['3', '20', '100']);
  });

  it('is deterministic, though unlike Overpass it does not round-trip its own output', () => {
    // The canonical tree payload is `{rowCount, rows}`, which `readSodaRows` rejects: it
    // wants the bare array Socrata sends. That is fine — `pnpm bake:fetch` verifies by
    // re-downloading and re-canonicalising the raw response, never by re-reading the cache —
    // but it is a real asymmetry with the Overpass canonicaliser, so it is pinned rather
    // than assumed.
    const raw = encode([
      { treeid: '7', latitude: '37.765', longitude: '-122.421', planttype: 'Tree', dbh: '9' },
    ]);
    expect(TREES.canonicalise?.([raw])).toEqual(TREES.canonicalise?.([raw]));
    expect(() => TREES.canonicalise?.([readFixture(TREES.fileName)])).toThrow(
      'datasf-street-trees: $ — payload is an object, not rows',
    );
  });
});

describe('provenanceFor', () => {
  it('stamps the retrieval instant from the lock, never the current clock', () => {
    // The manifest has to be a function of the pinned inputs and nothing else, or two bakes
    // of the same data differ in bytes and the determinism claim evaporates.
    const record = provenanceFor(OSM, '2026-08-01T00:00:00.000Z');
    expect(record).toEqual({
      schemaVersion: PROVENANCE_SCHEMA_VERSION,
      title: OSM.title,
      sourceUrl: OSM.sourceUrl,
      licence: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
      rightsDeclared: true,
      submittedBy: PIPELINE_AUTHOR,
      submittedAt: '2026-08-01T00:00:00.000Z',
      optimization: null,
    });
  });

  it('declares rights for every source, which is a claim the notes have to back', () => {
    // `rightsDeclared: true` is the pipeline asserting it read the licence. It is only
    // defensible because every descriptor above carries the obligation in its notes.
    for (const source of SOURCES) {
      const record = provenanceFor(source, '2026-08-01T00:00:00.000Z');
      expect(record.rightsDeclared, source.id).toBe(true);
      expect(record.submittedBy, source.id).toBe(PIPELINE_AUTHOR);
      expect(record.optimization, source.id).toBeNull();
    }
  });

  it('does not claim an optimization the pipeline did not perform', () => {
    // Compression and mesh optimisation happen in the bake, to geometry the pipeline made.
    // Nothing is done to the upstream payloads, so there is nothing to declare.
    const empty: SourceDescriptor = sourceById('usgs-3dep');
    expect(provenanceFor(empty, '2026-08-01T00:00:00.000Z').optimization).toBeNull();
  });
});

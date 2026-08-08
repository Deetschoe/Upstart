#!/usr/bin/env node
/**
 * Writes the synthetic source fixtures the test suite bakes against.
 *
 * The real cache is seven megabytes of somebody else's data, it is git-ignored, and it
 * cannot be a test input: a checkout with no cache would have no tests, and a test that
 * downloads is not a test. So `pipeline/fixtures/` holds a complete, tiny, *fake* AOI —
 * five payloads in exactly the shapes the five real sources produce, plus a lock that pins
 * them the same way `pnpm bake:fetch` pins the real ones.
 *
 * The fixtures are committed rather than generated at test time, because the lock's whole
 * job is to prove that some specific bytes were the input. Generating them in `beforeAll`
 * would make the digests circular and the determinism test meaningless. This script is
 * committed alongside them so they can be regenerated and reviewed:
 *
 *     node pipeline/tools/make-fixtures.mjs
 *
 * Re-running it rewrites both the payloads and the lock, so the two cannot drift. The
 * output is deterministic — no clock, no randomness beyond a fixed-seed LCG — so a run that
 * changes nothing produces no diff.
 *
 * ## What the fake AOI contains, and why each piece is there
 *
 *  - A street grid of eight ways, spanning the tile block so ribbons cross tile seams.
 *    Two are `secondary` (they survive into ring 1), five `residential`, one `footway`.
 *  - Two ways that must NOT become roads: `highway=proposed` (unrendered class) and a
 *    `highway=pedestrian` + `area=yes` plaza. Both are counted as `roadsUnclassified`.
 *  - Thirty-two DataSF footprints with LiDAR heights, of which six also exist as OSM
 *    building ways and therefore take an `osm:way/…` id, and one has a null geometry.
 *  - One footprint with neither an OSM match nor an `sf16_bldgid`, which must be dropped
 *    rather than given an array-position id.
 *  - One OSM-only building, tagged `building:levels`, which exercises the height fallback.
 *  - Forty street trees, two of them `planttype: "Landscaping"`, and one outside the block.
 *  - Two street lamps.
 *  - One neighbourhood polygon covering the whole block, named "Testville" — deliberately
 *    not "Mission", so a test can tell a fixture bake from a real one at a glance.
 *  - A 48 × 48 float32 DEM over the fetch bounds with a metre of margin, sloping about
 *    20 m across the area so terrain shading and road draping have something to do.
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith('./') || specifier.startsWith('../');
    if (relative && specifier.endsWith('.js') && context.parentURL) {
      const candidate = new URL(`${specifier.slice(0, -3)}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) {
        return { url: candidate.href, format: 'module-typescript', shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const here = dirname(fileURLToPath(import.meta.url));
const pipelineRoot = join(here, '..');

const { AOI } = await import('../src/config/aoi.ts');
const { SOURCES } = await import('../src/sources/registry.ts');
const { requestFingerprint, sha256Hex } = await import('../src/core/hash.ts');
const { encodeJson } = await import('../src/core/json.ts');
const { roundTo } = await import('../src/core/num.ts');
const { localToGeodetic } = await import('../../packages/shared/src/index.ts');

const FIXTURE_DIR = join(pipelineRoot, 'fixtures');
const CACHE_DIR = join(FIXTURE_DIR, 'mission16th');
const LOCK_PATH = join(FIXTURE_DIR, 'sources.lock.json');

/**
 * The instant the fixtures claim to have been retrieved.
 *
 * Fixed, not `new Date()`. It flows into `TileManifest.bakedAt` through `bakeTimestampOf`,
 * so a clock reading here would make every regeneration produce a different bake and the
 * determinism test would be testing the wall clock.
 */
const RETRIEVED_AT = '2026-08-01T00:00:00.000Z';

const encoder = new TextEncoder();
const utf8 = (text) => encoder.encode(text);

/**
 * Deterministic pseudo-randomness: a 32-bit linear congruential generator with the
 * constants from Numerical Recipes. Fixed seed, so the fixture is a function of this file
 * alone.
 */
function lcg(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Local metres → a `[longitude, latitude]` pair rounded the way the canonicalisers round. */
function geo(x, z) {
  const position = localToGeodetic({ x, y: 0, z });
  return [roundTo(position.longitudeDeg, 7), roundTo(position.latitudeDeg, 7)];
}

const block = AOI.footprint;
const spanX = block.maxX - block.minX;
const spanZ = block.maxZ - block.minZ;

// ---------------------------------------------------------------------------
// OpenStreetMap
// ---------------------------------------------------------------------------

/** An Overpass `out body geom` way, as the server writes it before canonicalisation. */
function osmWay(id, tags, points) {
  return {
    type: 'way',
    id,
    tags,
    geometry: points.map(([x, z]) => {
      const [lon, lat] = geo(x, z);
      return { lat, lon };
    }),
  };
}

/** Four street lines each way, inset from the block edge so ribbons stay in the AOI. */
const STREET_OFFSETS_M = [90, 270, 450, 630];

const highwayWays = [];
{
  let id = 1000;
  for (let index = 0; index < STREET_OFFSETS_M.length; index += 1) {
    const offset = STREET_OFFSETS_M[index];
    // The two middle streets are the arterials, so ring 1 keeps a cross rather than an edge.
    const highway = index === 1 || index === 2 ? 'secondary' : 'residential';
    highwayWays.push(
      osmWay(id, { highway, name: `${String(index)}th Street` }, [
        [block.minX + offset, block.minZ + 10],
        [block.minX + offset, block.minZ + spanZ / 2],
        [block.minX + offset, block.maxZ - 10],
      ]),
    );
    id += 1;
    highwayWays.push(
      osmWay(id, { highway, name: `Avenue ${String(index)}` }, [
        [block.minX + 10, block.minZ + offset],
        [block.minX + spanX / 2, block.minZ + offset],
        [block.maxX - 10, block.minZ + offset],
      ]),
    );
    id += 1;
  }

  // A footway, so the `path` class is exercised and ring 1 has something to drop.
  highwayWays.push(
    osmWay(2000, { highway: 'footway' }, [
      [block.minX + 90, block.minZ + 90],
      [block.minX + 270, block.minZ + 270],
    ]),
  );
  // Neither of these may become a road. Both must be counted as unclassified.
  highwayWays.push(
    osmWay(2001, { highway: 'proposed' }, [
      [block.minX + 300, block.minZ + 40],
      [block.minX + 300, block.minZ + 120],
    ]),
  );
  highwayWays.push(
    osmWay(2002, { highway: 'pedestrian', area: 'yes' }, [
      [block.minX + 500, block.minZ + 500],
      [block.minX + 540, block.minZ + 500],
      [block.minX + 540, block.minZ + 540],
      [block.minX + 500, block.minZ + 540],
      [block.minX + 500, block.minZ + 500],
    ]),
  );
}

/**
 * Where the buildings go: two per block cell, inset from the streets.
 *
 * Returned as local-metre rectangles so both the DataSF footprints and the matching OSM
 * ways can be generated from one list and therefore actually overlap — a match that only
 * happens by coincidence is not a test of the matcher.
 */
function buildingRects() {
  const random = lcg(0x5f3759df);
  const rects = [];
  for (let cellX = 0; cellX < 4; cellX += 1) {
    for (let cellZ = 0; cellZ < 4; cellZ += 1) {
      if (rects.length >= 32) break;
      const baseX = block.minX + 40 + cellX * 180;
      const baseZ = block.minZ + 40 + cellZ * 180;
      for (let slot = 0; slot < 2; slot += 1) {
        if (rects.length >= 32) break;
        const width = 16 + Math.round(random() * 14);
        const depth = 14 + Math.round(random() * 12);
        const x = baseX + slot * 60 + Math.round(random() * 8);
        const z = baseZ + Math.round(random() * 8);
        rects.push({
          minX: x,
          maxX: x + width,
          minZ: z,
          maxZ: z + depth,
          heightM: roundTo(6 + random() * 18, 2),
        });
      }
    }
  }
  return rects;
}

const RECTS = buildingRects();

/** Closed ring, in the order GeoJSON wants: first position repeated last. */
function rectRing(rect) {
  return [
    [rect.minX, rect.minZ],
    [rect.maxX, rect.minZ],
    [rect.maxX, rect.maxZ],
    [rect.minX, rect.maxZ],
    [rect.minX, rect.minZ],
  ];
}

const buildingWays = [];
{
  // The first six footprints also exist in OSM, so they inherit an `osm:way/…` id. The ways
  // are drawn two metres larger all round: a real traced outline never matches the LiDAR
  // footprint exactly, and the matcher works on centroid containment, not on equality.
  for (let index = 0; index < 6; index += 1) {
    const rect = RECTS[index];
    buildingWays.push(
      osmWay(
        3000 + index,
        index === 0 ? { building: 'yes', height: '11 m' } : { building: 'residential' },
        rectRing({
          minX: rect.minX - 2,
          maxX: rect.maxX + 2,
          minZ: rect.minZ - 2,
          maxZ: rect.maxZ + 2,
        }),
      ),
    );
  }
  // An OSM building with no DataSF counterpart, sized from its storey count.
  buildingWays.push(
    osmWay(3100, { building: 'apartments', 'building:levels': '4' }, [
      [block.minX + 700, block.minZ + 700],
      [block.minX + 726, block.minZ + 700],
      [block.minX + 726, block.minZ + 722],
      [block.minX + 700, block.minZ + 722],
      [block.minX + 700, block.minZ + 700],
    ]),
  );
}

const lampNodes = [
  { x: block.minX + 92, z: block.minZ + 180 },
  { x: block.minX + 272, z: block.minZ + 360 },
].map((point, index) => {
  const [lon, lat] = geo(point.x, point.z);
  return { type: 'node', id: 4000 + index, tags: { highway: 'street_lamp' }, lat, lon };
});

/** The three raw Overpass responses, in the order `buildRequests` issues them. */
const osmParts = [
  utf8(JSON.stringify({ version: 0.6, generator: 'fixture', elements: highwayWays })),
  utf8(JSON.stringify({ version: 0.6, generator: 'fixture', elements: buildingWays })),
  utf8(JSON.stringify({ version: 0.6, generator: 'fixture', elements: lampNodes })),
];

// ---------------------------------------------------------------------------
// DataSF building footprints
// ---------------------------------------------------------------------------

function buildingsGeoJson() {
  const features = RECTS.map((rect, index) => ({
    type: 'Feature',
    properties: {
      sf16_bldgid: `FIX${String(index).padStart(5, '0')}`,
      hgt_median_m: rect.heightM,
      gnd_min_m: 12,
      median_1st_m: 12 + rect.heightM,
      data_as_of: '2026-01-15T00:00:00.000',
    },
    geometry: { type: 'Polygon', coordinates: [rectRing(rect).map(([x, z]) => geo(x, z))] },
  }));

  // A row with no shape. DataSF publishes these; they must be skipped and counted, never
  // fatal.
  features.push({
    type: 'Feature',
    properties: { sf16_bldgid: 'FIXNULL', hgt_median_m: 9, data_as_of: '2026-01-15T00:00:00.000' },
    geometry: null,
  });

  // A row with no persistent id and no OSM way over it. It has to be dropped, because the
  // only remaining candidate for an id would be its position in this array.
  features.push({
    type: 'Feature',
    properties: { hgt_median_m: 7.5, data_as_of: '2026-01-15T00:00:00.000' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        rectRing({
          minX: block.minX + 620,
          maxX: block.minX + 640,
          minZ: block.minZ + 60,
          maxZ: block.minZ + 78,
        }).map(([x, z]) => geo(x, z)),
      ],
    },
  });

  // A two-part footprint under one id: a main block and a rear cottage. One building, one
  // height, one delta target — the case that must not be split into two ids.
  features.push({
    type: 'Feature',
    properties: {
      sf16_bldgid: 'FIXMULTI',
      hgt_median_m: 8.4,
      data_as_of: '2026-01-15T00:00:00.000',
    },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          rectRing({
            minX: block.minX + 400,
            maxX: block.minX + 424,
            minZ: block.minZ + 620,
            maxZ: block.minZ + 642,
          }).map(([x, z]) => geo(x, z)),
        ],
        [
          rectRing({
            minX: block.minX + 400,
            maxX: block.minX + 414,
            minZ: block.minZ + 650,
            maxZ: block.minZ + 662,
          }).map(([x, z]) => geo(x, z)),
        ],
      ],
    },
  });

  return utf8(JSON.stringify({ type: 'FeatureCollection', features }));
}

// ---------------------------------------------------------------------------
// DataSF analysis neighborhoods
// ---------------------------------------------------------------------------

function neighborhoodsGeoJson() {
  const pad = 200;
  const ring = rectRing({
    minX: block.minX - pad,
    maxX: block.maxX + pad,
    minZ: block.minZ - pad,
    maxZ: block.maxZ + pad,
  }).map(([x, z]) => geo(x, z));
  return utf8(
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { nhood: 'Testville' },
          geometry: { type: 'Polygon', coordinates: [ring] },
        },
      ],
    }),
  );
}

// ---------------------------------------------------------------------------
// DataSF street trees
// ---------------------------------------------------------------------------

/** The raw SODA response: a bare array of rows whose values are all strings. */
function treeRows() {
  const random = lcg(0x1d872b41);
  const rows = [];
  for (let index = 0; index < 40; index += 1) {
    const x = block.minX + 20 + random() * (spanX - 40);
    const z = block.minZ + 20 + random() * (spanZ - 40);
    const [lon, lat] = geo(x, z);
    rows.push({
      treeid: String(50_000 + index),
      // Two rows are not trees. They must be counted and skipped, not planted.
      planttype: index === 7 || index === 23 ? 'Landscaping' : 'Tree',
      qspecies: index % 3 === 0 ? 'Platanus x hispanica :: Sycamore' : 'Tristaniopsis laurina',
      // One row has no recorded diameter, so the id-hash fallback gets exercised.
      dbh: index === 11 ? '' : String(2 + Math.round(random() * 26)),
      latitude: String(lat),
      longitude: String(lon),
    });
  }
  // One tree outside the tile block but inside the fetch pad: it must be dropped and
  // counted, which is how `outsideAoi` stops being a number nobody has ever seen non-zero.
  const [outsideLon, outsideLat] = geo(block.maxX + 40, block.maxZ + 40);
  rows.push({
    treeid: '50999',
    planttype: 'Tree',
    qspecies: 'Tristaniopsis laurina',
    dbh: '9',
    latitude: String(outsideLat),
    longitude: String(outsideLon),
  });
  return utf8(JSON.stringify(rows));
}

// ---------------------------------------------------------------------------
// USGS 3DEP
// ---------------------------------------------------------------------------

const DEM_SIZE_PX = 48;

/**
 * A classic little-endian TIFF: one uncompressed 32-bit float band in a single strip.
 *
 * Written by hand because the pipeline has no npm dependencies and the reader it feeds is
 * equally hand-written — a fixture produced by GDAL would test the reader against a file
 * the pipeline can never actually receive, which is the wrong way round.
 *
 * The geo-transform covers `AOI.fetchBounds` plus one pixel of margin on every side, so the
 * lattice's outermost nodes land inside the raster rather than on its edge. The edge
 * tolerance in `heightfield.ts` has its own unit test; this fixture should not depend on it.
 */
function demTiff() {
  const bounds = AOI.fetchBounds;
  const innerWidthDeg = bounds.maxLongitudeDeg - bounds.minLongitudeDeg;
  const innerHeightDeg = bounds.maxLatitudeDeg - bounds.minLatitudeDeg;
  const scaleX = innerWidthDeg / (DEM_SIZE_PX - 2);
  const scaleY = innerHeightDeg / (DEM_SIZE_PX - 2);
  const westLongitudeDeg = bounds.minLongitudeDeg - scaleX;
  const northLatitudeDeg = bounds.maxLatitudeDeg + scaleY;

  const samples = new Float32Array(DEM_SIZE_PX * DEM_SIZE_PX);
  for (let row = 0; row < DEM_SIZE_PX; row += 1) {
    for (let column = 0; column < DEM_SIZE_PX; column += 1) {
      const u = column / (DEM_SIZE_PX - 1);
      const v = row / (DEM_SIZE_PX - 1);
      // A ridge running north-east, about 20 m of relief. Smooth on purpose: a DEM with
      // holes in it belongs in the despike test, not in the fixture every other test reads.
      samples[row * DEM_SIZE_PX + column] =
        11 + 14 * u + 6 * Math.sin(Math.PI * v) + 2.5 * Math.cos(2 * Math.PI * (u + v));
    }
  }

  const pixelBytes = samples.byteLength;
  const noDataText = '-999999\0';

  // Out-of-line values, laid out after the IFD. Order here fixes their offsets.
  const pixelScale = [scaleX, scaleY, 0];
  const tiepoint = [0, 0, 0, westLongitudeDeg, northLatitudeDeg, 0];
  // One GeoKey: GTRasterTypeGeoKey (1025) = RasterPixelIsArea (1). The header is
  // (directoryVersion, revision, minorRevision, numberOfKeys).
  const geoKeys = [1, 1, 0, 1, 1025, 0, 1, 1];

  const entries = [
    { tag: 256, type: 4, count: 1, values: [DEM_SIZE_PX] },
    { tag: 257, type: 4, count: 1, values: [DEM_SIZE_PX] },
    { tag: 258, type: 3, count: 1, values: [32] },
    { tag: 259, type: 3, count: 1, values: [1] },
    { tag: 273, type: 4, count: 1, values: [0], stripOffset: true },
    { tag: 277, type: 3, count: 1, values: [1] },
    { tag: 278, type: 4, count: 1, values: [DEM_SIZE_PX] },
    { tag: 279, type: 4, count: 1, values: [pixelBytes] },
    { tag: 284, type: 3, count: 1, values: [1] },
    { tag: 339, type: 3, count: 1, values: [3] },
    { tag: 33550, type: 12, count: 3, values: pixelScale },
    { tag: 33922, type: 12, count: 6, values: tiepoint },
    { tag: 34735, type: 3, count: 8, values: geoKeys },
    { tag: 42113, type: 2, count: noDataText.length, ascii: noDataText },
  ];

  const typeSize = { 2: 1, 3: 2, 4: 4, 12: 8 };
  const ifdOffset = 8;
  const ifdBytes = 2 + entries.length * 12 + 4;
  let cursor = ifdOffset + ifdBytes;
  for (const entry of entries) {
    const size = typeSize[entry.type] * entry.count;
    if (size > 4) {
      entry.valueOffset = cursor;
      cursor += size + (size % 2); // TIFF wants word-aligned value offsets.
    }
  }
  const stripOffset = cursor;
  const total = stripOffset + pixelBytes;

  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);

  view.setUint16(0, 0x4949, false); // "II"
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);
  view.setUint16(ifdOffset, entries.length, true);
  view.setUint32(ifdOffset + 2 + entries.length * 12, 0, true); // no next IFD

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const base = ifdOffset + 2 + index * 12;
    view.setUint16(base, entry.tag, true);
    view.setUint16(base + 2, entry.type, true);
    view.setUint32(base + 4, entry.count, true);

    const size = typeSize[entry.type] * entry.count;
    const at = size > 4 ? entry.valueOffset : base + 8;
    if (size > 4) view.setUint32(base + 8, entry.valueOffset, true);

    if (entry.ascii !== undefined) {
      bytes.set(utf8(entry.ascii), at);
      continue;
    }
    const values = entry.stripOffset === true ? [stripOffset] : entry.values;
    for (let slot = 0; slot < entry.count; slot += 1) {
      const value = values[slot];
      if (entry.type === 3) view.setUint16(at + slot * 2, value, true);
      else if (entry.type === 4) view.setUint32(at + slot * 4, value, true);
      else view.setFloat64(at + slot * 8, value, true);
    }
  }

  for (let index = 0; index < samples.length; index += 1) {
    view.setFloat32(stripOffset + index * 4, samples[index], true);
  }
  return bytes;
}

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

/** The payload each source's fixture cache file holds, keyed by source id. */
const PAYLOADS = {
  'osm-overpass': { parts: osmParts },
  'datasf-buildings': { bytes: buildingsGeoJson() },
  'datasf-neighborhoods': { bytes: neighborhoodsGeoJson() },
  'datasf-street-trees': { parts: [treeRows()] },
  'usgs-3dep': { bytes: demTiff() },
};

mkdirSync(CACHE_DIR, { recursive: true });

const locked = [];
for (const source of SOURCES) {
  const payload = PAYLOADS[source.id];
  if (payload === undefined) throw new Error(`no fixture payload for ${source.id}`);

  // Canonicalise with the production code, so a fixture cannot be in a shape the real cache
  // could never hold. `describe` is the same gate the bake applies on every read.
  const bytes = payload.bytes ?? source.canonicalise(payload.parts);
  const datasetVersion = source.describe(bytes);

  writeFileSync(join(CACHE_DIR, source.fileName), bytes);

  locked.push({
    id: source.id,
    fileName: source.fileName,
    title: `FIXTURE — ${source.title}`,
    sourceUrl: source.sourceUrl,
    licence: source.licence,
    attribution: source.attribution,
    mediaType: source.mediaType,
    notes:
      'SYNTHETIC TEST FIXTURE. These bytes were generated by ' +
      'pipeline/tools/make-fixtures.mjs and contain no data from the named source. They ' +
      'exist so the test suite can bake without a network or a populated cache. Never ship ' +
      'a bake made from this lock.',
    // Fixture request URLs, not the real endpoints. Recording the upstream URL beside bytes
    // that never came from it would be a provenance lie in the one file whose entire job is
    // provenance.
    requests: (payload.parts ?? [null]).map((_part, index) => {
      const url = `fixture://${source.id}?part=${String(index + 1)}`;
      return { url, method: 'GET', fingerprint: requestFingerprint(url, null) };
    }),
    byteLength: bytes.byteLength,
    sha256: sha256Hex(bytes),
    retrievedAt: RETRIEVED_AT,
    datasetVersion,
  });

  process.stdout.write(
    `${source.id.padEnd(22)} ${String(bytes.byteLength).padStart(8)} bytes  ${datasetVersion}\n`,
  );
}

writeFileSync(
  LOCK_PATH,
  encodeJson({
    schemaVersion: 1,
    area: AOI.name,
    fetchFootprint: {
      minX: roundTo(AOI.fetchFootprint.minX, 3),
      maxX: roundTo(AOI.fetchFootprint.maxX, 3),
      minZ: roundTo(AOI.fetchFootprint.minZ, 3),
      maxZ: roundTo(AOI.fetchFootprint.maxZ, 3),
    },
    sources: locked,
  }),
);

process.stdout.write(`\nWrote ${CACHE_DIR}\nWrote ${LOCK_PATH}\n`);

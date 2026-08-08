/**
 * The four upstream datasets, and everything the bake is allowed to know about them.
 *
 * Each descriptor owns three things that must not drift apart: how the request is built,
 * how the response is version-stamped, and what the licence record says. Keeping them in
 * one object is what makes "source/provenance records exist for every input" checkable
 * rather than aspirational — a new source cannot be added without also writing its
 * `AssetProvenance`, because the type will not let you.
 *
 * Nothing here runs during a bake. `pnpm bake:fetch` uses these to fill `pipeline/.cache`
 * once; the bake reads the cache and would fail if the network came back.
 */

import { PROVENANCE_SCHEMA_VERSION } from '@grandfun/shared';
import type { AssetLicence, AssetProvenance, AuthorId } from '@grandfun/shared';
import { SourceDataError } from '../core/errors.js';
import { decodeSourceJson } from '../core/json.js';
import { median } from '../core/num.js';
import { readGeoTiff } from '../dem/geotiff.js';
import { numericField, readSodaRows, textField } from '../geo/soda.js';
import type { AreaOfInterest } from '../config/aoi.js';

/**
 * The bake's author id, for `AssetProvenance.submittedBy`.
 *
 * These records are declarations about datasets the project has *chosen* to depend on
 * under a licence it has read, and the pipeline is the thing that made the choice.
 */
export const PIPELINE_AUTHOR = 'grandcity-pipeline' as AuthorId;

/**
 * The OpenStreetMap snapshot every bake is pinned to.
 *
 * Overpass "attic" queries (`[date:...]`) return the database as it stood at an instant,
 * so two people baking a week apart get the same buildings. Without this the pipeline is
 * only as reproducible as the last edit somebody made to Valencia Street.
 */
export const OSM_SNAPSHOT_ISO = '2026-08-01T00:00:00Z';

/** Metres per DEM pixel requested from 3DEP. The terrain grid is 10 m; 2 m is ample. */
export const DEM_METRES_PER_PIXEL = 2;

export interface SourceRequest {
  readonly url: string;
  readonly method: 'GET' | 'POST';
  readonly body: string | null;
  readonly contentType: string | null;
  /**
   * Equivalent endpoints to rotate through when the primary fails.
   *
   * Only meaningful for Overpass, where the public dispatcher answers HTTP 504 under load
   * often enough that waiting is not a strategy. A mirror serving the same attic snapshot
   * returns the same OSM data, and canonicalisation makes it return the same *bytes*, so
   * which host answered is not a property of the pinned payload. `url` is what the lock
   * records; these are retry targets, not alternative pins.
   */
  readonly fallbackUrls: readonly string[];
}

export interface SourceDescriptor {
  /** Stable key. Appears in the lockfile, in error messages, and in the source manifest. */
  readonly id: string;
  /** File name inside `pipeline/.cache/mission16th/`. */
  readonly fileName: string;
  readonly title: string;
  readonly sourceUrl: string;
  readonly licence: AssetLicence;
  readonly attribution: string | null;
  readonly mediaType: string;
  /** Licence obligations and known caveats, copied into the bake's source manifest. */
  readonly notes: string;
  buildRequests(aoi: AreaOfInterest): readonly SourceRequest[];
  /**
   * Rewrites the downloaded payload into the form that gets cached and pinned.
   *
   * Optional, and used for exactly one thing: removing content that changes when the data
   * does not. Overpass stamps every response with the database's *current* base timestamp
   * even when the query is a fixed attic snapshot, so two downloads of the same immutable
   * snapshot differ in bytes and the pin fails for no reason. Canonicalising kills that
   * class of false alarm, and without it `pnpm bake:fetch` could never be a verification
   * pass — which is the only thing that makes the pin worth having.
   *
   * It is also where a multi-request source is merged back into one payload. A source
   * without a canonicaliser must issue exactly one request.
   */
  canonicalise?(parts: readonly Uint8Array[]): Uint8Array;
  /**
   * Extracts a version string from the canonical payload and, in doing so, proves the
   * payload is the kind of thing it claims to be. Called at fetch time and again at bake
   * time, so a cache file that is HTML from a captive portal fails before any geometry is
   * built.
   */
  describe(bytes: Uint8Array): string;
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

/** `south,west,north,east`, the order Overpass wants. */
function overpassBbox(aoi: AreaOfInterest): string {
  const bounds = aoi.fetchBounds;
  return [
    bounds.minLatitudeDeg,
    bounds.minLongitudeDeg,
    bounds.maxLatitudeDeg,
    bounds.maxLongitudeDeg,
  ].join(',');
}

/**
 * The AOI as a closed WKT polygon in longitude-latitude order, for Socrata's
 * `intersects(shape, …)`. Socrata reads WKT as `x y`, i.e. longitude first — the opposite
 * of Overpass, which is exactly the sort of thing worth writing down once.
 */
function socrataPolygon(aoi: AreaOfInterest): string {
  const b = aoi.fetchBounds;
  const ring = [
    [b.minLongitudeDeg, b.minLatitudeDeg],
    [b.maxLongitudeDeg, b.minLatitudeDeg],
    [b.maxLongitudeDeg, b.maxLatitudeDeg],
    [b.minLongitudeDeg, b.maxLatitudeDeg],
    [b.minLongitudeDeg, b.minLatitudeDeg],
  ]
    .map(([longitude, latitude]) => `${String(longitude)} ${String(latitude)}`)
    .join(', ');
  return `POLYGON((${ring}))`;
}

/**
 * A SoQL bounding-box predicate over plain numeric latitude/longitude columns.
 *
 * Used where a Socrata dataset has no geospatial column to run `intersects` against — the
 * street tree inventory is tabular, and its `location` field is Socrata's legacy
 * lat/lon/human-address record rather than a Point, so a spatial predicate fails with
 * "no such column: shape".
 */
function socrataLatLonBox(aoi: AreaOfInterest, latitude: string, longitude: string): string {
  const b = aoi.fetchBounds;
  return (
    `${latitude} between ${String(b.minLatitudeDeg)} and ${String(b.maxLatitudeDeg)} and ` +
    `${longitude} between ${String(b.minLongitudeDeg)} and ${String(b.maxLongitudeDeg)}`
  );
}

function featureArrayOf(bytes: Uint8Array, sourceId: string): readonly Record<string, unknown>[] {
  const parsed = decodeSourceJson(bytes, sourceId);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new SourceDataError(sourceId, '$', 'payload is not a JSON object');
  }
  const features = (parsed as Record<string, unknown>)['features'];
  if (!Array.isArray(features)) {
    throw new SourceDataError(sourceId, '$.features', 'missing or not an array');
  }
  return features as readonly Record<string, unknown>[];
}

// ---------------------------------------------------------------------------
// The sources
// ---------------------------------------------------------------------------

const OSM_OVERPASS: SourceDescriptor = {
  id: 'osm-overpass',
  fileName: 'osm-overpass.json',
  title: 'OpenStreetMap — Mission District streets, buildings and street furniture',
  sourceUrl: 'https://www.openstreetmap.org/copyright',
  licence: 'ODbL-1.0',
  attribution: '© OpenStreetMap contributors',
  mediaType: 'application/json',
  notes:
    'Open Database Licence 1.0. Attribution is required wherever the derived geometry is ' +
    'displayed, and the derived database must be offered under ODbL if distributed. Used ' +
    'here for the street network, for stable way ids on buildings, and for mapped street ' +
    `furniture. Pinned to the Overpass attic snapshot at ${OSM_SNAPSHOT_ISO}. Fetched as ` +
    'three separate bounded queries and merged locally — a single union of all three ' +
    "exhausts the public instance's 2 GB limit and returns HTTP 200 with an empty result. " +
    'The cached copy is canonicalised at fetch time: elements deduplicated and sorted by ' +
    '(type, id), coordinates rounded to 7 decimals, and the server-generated header ' +
    'dropped. Every verbatim request is recorded in sources.lock.json so the raw responses ' +
    'can be re-obtained.',

  buildRequests(aoi) {
    const bbox = overpassBbox(aoi);
    // One statement per request. Splitting them is not an optimisation, it is the only way
    // the query completes: as a single union, Overpass answers "Query run out of memory
    // using about 2048 MB of RAM" — with status 200 and a `remark`, which is exactly the
    // kind of successful-looking failure the describe gate exists to catch.
    //
    // Street trees are deliberately absent. `node["natural"="tree"]` at an attic date blows
    // the same 2 GB limit no matter how the bbox is expressed — the tag is common enough
    // globally that resolving it historically is the expensive part, and the bounding box
    // is applied after. Measured: the tag-then-bbox form, the `[bbox:]` settings form and
    // the fetch-then-filter form all return the identical out-of-memory remark. SF trees
    // come from the DataSF street tree inventory instead, which is the better source
    // regardless: 2,656 trees in this AOI against a handful mapped in OSM.
    const statements = [
      `way["highway"](${bbox});`,
      `way["building"](${bbox});`,
      `node["highway"="street_lamp"](${bbox});`,
    ];
    return statements.map((statement) => {
      const query = [
        `[out:json][timeout:180][date:"${OSM_SNAPSHOT_ISO}"];`,
        statement,
        'out body geom qt;',
      ].join('\n');
      return {
        url: 'https://overpass-api.de/api/interpreter',
        method: 'POST' as const,
        body: `data=${encodeURIComponent(query)}`,
        contentType: 'application/x-www-form-urlencoded',
        // Both hosts run a full-history instance, which is what `[date:]` requires; a
        // snapshot-only mirror would silently answer with present-day data instead of
        // failing, so this list must not be extended without checking that first.
        fallbackUrls: ['https://overpass.kumi.systems/api/interpreter'],
      };
    });
  },

  canonicalise(parts) {
    const round7 = (value: unknown): number => {
      const numeric = typeof value === 'number' ? value : Number.NaN;
      if (!Number.isFinite(numeric)) {
        throw new SourceDataError(this.id, '$.elements[].geometry', 'coordinate is not finite');
      }
      // 7 decimals is ~11 mm, finer than OSM's own storage precision and far finer than
      // anything a 250 m tile can express.
      return Math.round(numeric * 1e7) / 1e7;
    };

    // Keyed by `${type}/${id}` so a way that satisfies two of the four queries — a
    // pedestrian arcade tagged both `highway` and `building`, say — is stored once. Last
    // writer wins, and since every query returns the same attic snapshot the two copies are
    // identical anyway; the map is about the *count* being truthful, not about conflict.
    const merged = new Map<string, Record<string, unknown>>();

    for (let part = 0; part < parts.length; part += 1) {
      const bytes = parts[part] ?? new Uint8Array(0);
      const at = `$[${String(part)}]`;
      const parsed = decodeSourceJson(bytes, this.id);
      if (typeof parsed !== 'object' || parsed === null) {
        throw new SourceDataError(this.id, at, 'payload is not a JSON object');
      }
      const root = parsed as Record<string, unknown>;

      // Overpass reports runtime failures — out of memory, timeout, dispatcher overload —
      // inside a 200 OK body, as a `remark` beside an empty element list. Reading it here
      // means the failure names itself instead of surfacing three layers later as "the
      // server was probably busy".
      const remark = root['remark'];
      if (typeof remark === 'string' && remark.length > 0) {
        throw new SourceDataError(this.id, `${at}.remark`, `Overpass reported: ${remark}`);
      }

      const raw = root['elements'];
      if (!Array.isArray(raw)) {
        throw new SourceDataError(this.id, `${at}.elements`, 'missing or not an array');
      }

      for (const element of raw) {
        if (typeof element !== 'object' || element === null) continue;
        const record = element as Record<string, unknown>;
        const type = record['type'];
        const id = record['id'];
        if ((type !== 'way' && type !== 'node') || typeof id !== 'number') continue;

        // Tag order is not guaranteed by Overpass and is not meaningful; sorting makes the
        // serialised bytes a function of the tag *set*.
        const tags: Record<string, string> = {};
        const rawTags = record['tags'];
        if (typeof rawTags === 'object' && rawTags !== null) {
          for (const key of Object.keys(rawTags as Record<string, unknown>).sort()) {
            const value = (rawTags as Record<string, unknown>)[key];
            if (typeof value === 'string') tags[key] = value;
          }
        }

        if (type === 'way') {
          const geometry = record['geometry'];
          if (!Array.isArray(geometry)) continue;
          const points: { lat: number; lon: number }[] = [];
          for (const point of geometry) {
            if (typeof point !== 'object' || point === null) continue;
            const node = point as Record<string, unknown>;
            points.push({ lat: round7(node['lat']), lon: round7(node['lon']) });
          }
          merged.set(`way/${String(id)}`, { type, id, tags, geometry: points });
        } else {
          merged.set(`node/${String(id)}`, {
            type,
            id,
            tags,
            lat: round7(record['lat']),
            lon: round7(record['lon']),
          });
        }
      }
    }

    const canonical = [...merged.values()];
    canonical.sort((a, b) => {
      const typeOrder = String(a['type']).localeCompare(String(b['type']));
      return typeOrder !== 0 ? typeOrder : Number(a['id']) - Number(b['id']);
    });

    // Compact rather than indented: this is a 700 KB machine-read cache file, and the
    // committed artefact is the lock, not the payload.
    return new TextEncoder().encode(
      JSON.stringify({
        atticSnapshot: OSM_SNAPSHOT_ISO,
        elementCount: canonical.length,
        elements: canonical,
      }),
    );
  },

  describe(bytes) {
    const parsed = decodeSourceJson(bytes, this.id);
    if (typeof parsed !== 'object' || parsed === null) {
      throw new SourceDataError(this.id, '$', 'payload is not a JSON object');
    }
    const root = parsed as Record<string, unknown>;
    const elements = root['elements'];
    if (!Array.isArray(elements)) {
      throw new SourceDataError(this.id, '$.elements', 'missing or not an array');
    }
    if (elements.length === 0) {
      // Every known server-side failure carries a `remark`, which the canonicaliser turns
      // into a named error. Reaching here means four clean responses that between them held
      // no streets, no buildings and no trees, which for this AOI means the bounding box is
      // wrong rather than the network. Either way, baking an empty city is not an option.
      throw new SourceDataError(
        this.id,
        '$.elements',
        'Overpass returned no elements for the area of interest — check aoi.fetchBounds',
      );
    }
    const snapshot = root['atticSnapshot'];
    let ways = 0;
    let nodes = 0;
    for (const element of elements) {
      if (typeof element !== 'object' || element === null) continue;
      if ((element as Record<string, unknown>)['type'] === 'way') ways += 1;
      else nodes += 1;
    }
    return (
      `attic ${typeof snapshot === 'string' ? snapshot : 'unknown'}, ` +
      `${String(ways)} ways, ${String(nodes)} nodes`
    );
  },
};

const DATASF_BUILDINGS: SourceDescriptor = {
  id: 'datasf-buildings',
  fileName: 'datasf-buildings.geojson',
  title: 'DataSF — Building Footprints (ynuv-fyni)',
  sourceUrl: 'https://data.sfgov.org/Housing-and-Buildings/Building-Footprints/ynuv-fyni',
  licence: 'public-domain',
  attribution: 'City and County of San Francisco (DataSF)',
  mediaType: 'application/geo+json',
  notes:
    'San Francisco open data, published without restriction. Carries the LiDAR-derived ' +
    'height fields hgt_median_m, gnd_min_m, median_1st_m and peak_1st_m in metres, plus ' +
    'the persistent identifier sf16_bldgid. This is the authoritative height source for ' +
    'the bake; OpenStreetMap height tags are used only where a footprint has no DataSF ' +
    'match. Roofs are flat — no LiDAR roof reconstruction is attempted.',

  buildRequests(aoi) {
    const query = new URLSearchParams({
      $limit: '20000',
      $order: 'sf16_bldgid',
      $where: `intersects(shape,'${socrataPolygon(aoi)}')`,
    });
    return [
      {
        url: `https://data.sfgov.org/resource/ynuv-fyni.geojson?${query.toString()}`,
        method: 'GET',
        body: null,
        contentType: null,
        fallbackUrls: [],
      },
    ];
  },

  describe(bytes) {
    const features = featureArrayOf(bytes, this.id);
    if (features.length === 0) {
      throw new SourceDataError(this.id, '$.features', 'no building footprints in the area');
    }
    const stamps = new Set<string>();
    const heights: number[] = [];
    for (const feature of features) {
      const properties = feature['properties'];
      if (typeof properties !== 'object' || properties === null) continue;
      const record = properties as Record<string, unknown>;
      const asOf = record['data_as_of'];
      if (typeof asOf === 'string') stamps.add(asOf.slice(0, 10));
      const height = Number(record['hgt_median_m']);
      if (Number.isFinite(height)) heights.push(height);
    }
    const asOf = [...stamps].sort().at(-1) ?? 'unknown';
    return (
      `${String(features.length)} footprints, data_as_of ${asOf}, ` +
      `median height ${median(heights).toFixed(2)} m`
    );
  },
};

const DATASF_NEIGHBORHOODS: SourceDescriptor = {
  id: 'datasf-neighborhoods',
  fileName: 'datasf-neighborhoods.geojson',
  title: 'DataSF — Analysis Neighborhoods (ajp5-b2md)',
  sourceUrl:
    'https://data.sfgov.org/Geographic-Locations-and-Boundaries/Analysis-Neighborhoods/ajp5-b2md',
  licence: 'public-domain',
  attribution: 'City and County of San Francisco (DataSF)',
  mediaType: 'application/geo+json',
  notes:
    'San Francisco open data. Supplies TileManifest.neighborhood. Fetched rather than ' +
    'hard-coded so the field is sourced like everything else — writing "Mission" by hand ' +
    'is a guess the moment the tile block moves one street east.',

  buildRequests(aoi) {
    const query = new URLSearchParams({
      $limit: '200',
      $order: 'nhood',
      $where: `intersects(the_geom,'${socrataPolygon(aoi)}')`,
    });
    return [
      {
        url: `https://data.sfgov.org/resource/ajp5-b2md.geojson?${query.toString()}`,
        method: 'GET',
        body: null,
        contentType: null,
        fallbackUrls: [],
      },
    ];
  },

  describe(bytes) {
    const features = featureArrayOf(bytes, this.id);
    if (features.length === 0) {
      throw new SourceDataError(
        this.id,
        '$.features',
        'the area of interest is in no neighborhood',
      );
    }
    const names: string[] = [];
    for (const feature of features) {
      const properties = feature['properties'];
      if (typeof properties !== 'object' || properties === null) continue;
      const name = (properties as Record<string, unknown>)['nhood'];
      if (typeof name === 'string') names.push(name);
    }
    return `${String(features.length)} boundaries: ${names.sort().join(', ')}`;
  },
};

/** Columns kept from the tree inventory. Everything else is address and permit admin. */
const TREE_COLUMNS = ['treeid', 'planttype', 'qspecies', 'dbh', 'latitude', 'longitude'] as const;

const DATASF_STREET_TREES: SourceDescriptor = {
  id: 'datasf-street-trees',
  fileName: 'datasf-street-trees.json',
  title: 'DataSF — Street Tree List (tkzw-k3nq)',
  sourceUrl: 'https://data.sfgov.org/City-Infrastructure/Street-Tree-List/tkzw-k3nq',
  licence: 'public-domain',
  attribution: 'City and County of San Francisco (DataSF)',
  mediaType: 'application/json',
  notes:
    'San Francisco open data, published without restriction. The maintained inventory of ' +
    'street trees, with the persistent identifier treeid and trunk diameter dbh in inches. ' +
    "This is the bake's InstancedMesh population and replaces OpenStreetMap's " +
    'natural=tree, which cannot be fetched at an attic date without exhausting the public ' +
    "Overpass instance's memory limit, and which covers a small fraction of the same " +
    'trees. Tabular rather than GeoJSON: the dataset has no geospatial column, so it is ' +
    'fetched with a latitude/longitude box predicate and canonicalised locally.',

  buildRequests(aoi) {
    const query = new URLSearchParams({
      $limit: '20000',
      $order: 'treeid',
      $select: TREE_COLUMNS.join(','),
      $where: socrataLatLonBox(aoi, 'latitude', 'longitude'),
    });
    return [
      {
        url: `https://data.sfgov.org/resource/tkzw-k3nq.json?${query.toString()}`,
        method: 'GET',
        body: null,
        contentType: null,
        fallbackUrls: [],
      },
    ];
  },

  canonicalise(parts) {
    const rows = readSodaRows(parts[0] ?? new Uint8Array(0), this.id);
    const canonical: Record<string, unknown>[] = [];
    for (const row of rows) {
      const treeid = textField(row, 'treeid');
      const latitude = numericField(row, 'latitude');
      const longitude = numericField(row, 'longitude');
      // A row with no id cannot be placed under a stable feature id, and a row with no
      // coordinates cannot be placed at all. Both are dropped here rather than downstream,
      // so the cached payload is exactly the set of trees the bake will consider.
      if (treeid === null || latitude === null || longitude === null) continue;
      canonical.push({
        treeid,
        planttype: textField(row, 'planttype'),
        qspecies: textField(row, 'qspecies'),
        dbh: numericField(row, 'dbh'),
        latitude: Math.round(latitude * 1e7) / 1e7,
        longitude: Math.round(longitude * 1e7) / 1e7,
      });
    }

    // Socrata's `$order=treeid` sorts a text column, and whether it happens to look numeric
    // is not a guarantee anyone made. Re-sorting locally makes the cached bytes a function
    // of the row set alone, so the pin cannot break because the warehouse changed its
    // collation.
    canonical.sort((a, b) => {
      const left = String(a['treeid']);
      const right = String(b['treeid']);
      const numeric = Number(left) - Number(right);
      if (Number.isFinite(numeric) && numeric !== 0) return numeric;
      return left < right ? -1 : left > right ? 1 : 0;
    });

    return new TextEncoder().encode(
      JSON.stringify({ rowCount: canonical.length, rows: canonical }),
    );
  },

  describe(bytes) {
    const parsed = decodeSourceJson(bytes, this.id);
    if (typeof parsed !== 'object' || parsed === null) {
      throw new SourceDataError(this.id, '$', 'payload is not a JSON object');
    }
    const rows = (parsed as Record<string, unknown>)['rows'];
    if (!Array.isArray(rows)) {
      throw new SourceDataError(this.id, '$.rows', 'missing or not an array');
    }
    if (rows.length === 0) {
      throw new SourceDataError(this.id, '$.rows', 'no street trees in the area of interest');
    }
    const species = new Set<string>();
    const diameters: number[] = [];
    let trees = 0;
    for (const row of rows) {
      if (typeof row !== 'object' || row === null) continue;
      const record = row as Record<string, unknown>;
      if (record['planttype'] === 'Tree') trees += 1;
      const name = record['qspecies'];
      if (typeof name === 'string') species.add(name);
      const dbh = record['dbh'];
      if (typeof dbh === 'number') diameters.push(dbh);
    }
    return (
      `${String(rows.length)} rows, ${String(trees)} of plant type Tree, ` +
      `${String(species.size)} species, median dbh ${median(diameters).toFixed(1)} in`
    );
  },
};

const USGS_3DEP: SourceDescriptor = {
  id: 'usgs-3dep',
  fileName: 'usgs-3dep.tif',
  title: 'USGS 3D Elevation Program — bare-earth DEM',
  sourceUrl: 'https://www.usgs.gov/3d-elevation-program',
  licence: 'public-domain',
  attribution: 'U.S. Geological Survey, 3D Elevation Program',
  mediaType: 'image/tiff',
  notes:
    'US federal government work, public domain. Bare-earth elevation in metres above the ' +
    'NAVD88 vertical datum, resampled bilinearly to ' +
    `${String(DEM_METRES_PER_PIXEL)} m per pixel. The local frame treats NAVD88 metres as ` +
    'its +y axis, so y = 0 is mean sea level rather than the WGS84 ellipsoid — see the ' +
    'vertical-datum note in pipeline/README.md.',

  buildRequests(aoi) {
    const bounds = aoi.fetchBounds;
    const footprint = aoi.fetchFootprint;
    const widthPx = Math.round((footprint.maxX - footprint.minX) / DEM_METRES_PER_PIXEL);
    const heightPx = Math.round((footprint.maxZ - footprint.minZ) / DEM_METRES_PER_PIXEL);
    const query = new URLSearchParams({
      bbox: [
        bounds.minLongitudeDeg,
        bounds.minLatitudeDeg,
        bounds.maxLongitudeDeg,
        bounds.maxLatitudeDeg,
      ].join(','),
      bboxSR: '4326',
      imageSR: '4326',
      size: `${String(widthPx)},${String(heightPx)}`,
      format: 'tiff',
      pixelType: 'F32',
      noData: '-999999',
      noDataInterpretation: 'esriNoDataMatchAny',
      interpolation: 'RSP_BilinearInterpolation',
      f: 'image',
    });
    return [
      {
        url:
          'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/' +
          `exportImage?${query.toString()}`,
        method: 'GET',
        body: null,
        contentType: null,
        fallbackUrls: [],
      },
    ];
  },

  describe(bytes) {
    const raster = readGeoTiff(bytes, this.id);
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (const value of raster.values) {
      if (raster.noData !== null && value === raster.noData) continue;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    if (!Number.isFinite(low) || !Number.isFinite(high)) {
      throw new SourceDataError(this.id, 'raster', 'every sample is nodata');
    }
    const metresPerPixel = raster.pixelWidthDeg * 111_320 * Math.cos((37.765 * Math.PI) / 180);
    return (
      `${String(raster.width)}×${String(raster.height)} float32, ` +
      `${metresPerPixel.toFixed(2)} m/px, ` +
      `elevation ${low.toFixed(2)}–${high.toFixed(2)} m NAVD88`
    );
  },
};

/** Every source, in the order the fetcher walks them and the lockfile records them. */
export const SOURCES: readonly SourceDescriptor[] = Object.freeze([
  OSM_OVERPASS,
  DATASF_BUILDINGS,
  DATASF_NEIGHBORHOODS,
  DATASF_STREET_TREES,
  USGS_3DEP,
]);

export function sourceById(id: string): SourceDescriptor {
  const found = SOURCES.find((source) => source.id === id);
  if (found === undefined) {
    throw new SourceDataError(id, 'registry', 'no such source is registered');
  }
  return found;
}

/**
 * The provenance record for one source, as it appears in every tile manifest.
 *
 * `submittedAt` is the retrieval instant from the lockfile rather than the current clock:
 * the manifest must be a function of the pinned inputs and nothing else, or two bakes of
 * the same data produce different bytes and the whole determinism claim evaporates.
 */
export function provenanceFor(source: SourceDescriptor, retrievedAt: string): AssetProvenance {
  return {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    title: source.title,
    sourceUrl: source.sourceUrl,
    licence: source.licence,
    attribution: source.attribution,
    rightsDeclared: true,
    submittedBy: PIPELINE_AUTHOR,
    submittedAt: retrievedAt,
    optimization: null,
  };
}

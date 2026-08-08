/**
 * The whole area of interest, in the local frame, before it is cut into tiles.
 *
 * Every source is read exactly once here and turned into the four populations the tiler
 * consumes: a heightfield, a building set, a road list and a prop set. Doing it per tile
 * instead would re-parse three megabytes of GeoJSON nine times and, worse, would let two
 * tiles disagree about a building that straddles their boundary — the DataSF footprint on
 * one side and the OSM way on the other, because the match depends on which candidates
 * happened to be in scope.
 *
 * Nothing in this module knows what a tile is. Tile assignment happens inside
 * `buildBuildingSet` and `buildPropSet` (both of which need it for their own bookkeeping)
 * and is otherwise the tiler's problem. Roads are deliberately *not* assigned to a tile:
 * a way crosses several and is clipped into each, so there is no single owner to record.
 *
 * ## Order
 *
 * The heightfield must exist before props, because a placement is draped on it. Buildings
 * must exist before nothing in particular, but they are built first anyway so that an
 * integrity failure in the largest dataset surfaces before the DEM is resampled.
 */

import type { AssetProvenance, SourceFeatureId } from '@grandfun/shared';
import { RING1, ROAD_SIMPLIFY_TOLERANCE_M } from '../config/budgets.js';
import { AOI, isInsideAoi } from '../config/aoi.js';
import { SourceIntegrityError } from '../core/errors.js';
import { readGeoTiff } from '../dem/geotiff.js';
import { buildHeightfield } from '../dem/heightfield.js';
import { readPolygonFeatures } from '../geo/geojson.js';
import { readOsmExtract } from '../geo/osm.js';
import { ringBounds, simplifyPolyline } from '../geo/polygon.js';
import { projectPositions } from '../geo/project.js';
import { readRowsDocument } from '../geo/soda.js';
import { buildBuildingSet } from './buildings.js';
import { buildNeighborhoodIndex } from './neighborhoods.js';
import { buildPropSet } from './props.js';
import { classifyRoad, compareRoadDrawOrder } from './roads.js';
import { bakeRevisionOf, bakeTimestampOf, readSourceLock } from '../sources/lock.js';
import { loadAllPinnedSources } from '../sources/store.js';
import { provenanceFor, sourceById } from '../sources/registry.js';
import type { BuildingSet } from './buildings.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { NeighborhoodIndex } from './neighborhoods.js';
import type { Point2, Rect } from '../geo/polygon.js';
import type { PropSet } from './props.js';
import type { RoadKind } from './roads.js';
import type { SourceLock } from '../sources/lock.js';

/** One OSM way, classified, projected and simplified. Not yet clipped to any tile. */
export interface RoadSegment {
  readonly featureId: SourceFeatureId;
  readonly kind: RoadKind;
  /** Local-frame centreline, open polyline, in the way's own node order. */
  readonly centreline: readonly Point2[];
  readonly bounds: Rect;
  readonly lengthM: number;
  /** Whether this segment survives into the distant ring. See {@link RING1}. */
  readonly inRing1: boolean;
}

/** Numbers the bake report quotes. Measured while reading, never re-derived later. */
export interface SceneStats {
  readonly osmWays: number;
  readonly osmWaysWithoutGeometry: number;
  readonly osmNodes: number;
  /** Highway ways whose `highway` value is not one this bake renders. */
  readonly roadsUnclassified: number;
  /** Highway ways that projected to fewer than two distinct points. */
  readonly roadsDegenerate: number;
  readonly roadCount: number;
  readonly roadCentrelineLengthM: number;
  readonly roadRing1Count: number;
  readonly treeRows: number;
  readonly demNodeCount: number;
  /** Lattice nodes replaced as DEM holes. Non-zero is normal; large is a source problem. */
  readonly demDespikedNodeCount: number;
  readonly demMinHeightM: number;
  readonly demMaxHeightM: number;
}

export interface Scene {
  readonly lock: SourceLock;
  /** Derived from the pinned bytes, never from the clock. See `sources/lock.ts`. */
  readonly bakeRevision: number;
  readonly bakedAt: string;
  readonly heightfield: Heightfield;
  readonly buildings: BuildingSet;
  /** In draw order: widest first, ties broken by feature id. */
  readonly roads: readonly RoadSegment[];
  readonly props: PropSet;
  readonly neighborhoods: NeighborhoodIndex;
  /** One record per pinned source, in registry order. Copied into every tile manifest. */
  readonly provenance: readonly AssetProvenance[];
  readonly stats: SceneStats;
}

export interface SceneOptions {
  /** Overridden by the tests, which read committed fixtures instead of the real cache. */
  readonly cacheDir?: string;
  readonly lockPath?: string;
}

/**
 * Refuses a lock that was fetched for a different area.
 *
 * The cache is keyed by file name, not by bounding box, so widening `AOI_TILE_RADIUS`
 * without re-fetching leaves a lock that verifies perfectly and covers two thirds of the
 * tiles. The symptom would be a column of empty tiles at the east edge, which is a
 * miserable thing to debug and a trivial thing to prevent.
 */
function assertLockMatchesAoi(lock: SourceLock): void {
  if (lock.area !== AOI.name) {
    throw new SourceIntegrityError(
      `sources.lock.json was fetched for area "${lock.area}" but the pipeline is baking ` +
        `"${AOI.name}". Re-run \`pnpm bake:fetch --relock\`.`,
    );
  }
  const want = AOI.fetchFootprint;
  const have = lock.fetchFootprint;
  const drift = Math.max(
    Math.abs(want.minX - have.minX),
    Math.abs(want.maxX - have.maxX),
    Math.abs(want.minZ - have.minZ),
    Math.abs(want.maxZ - have.maxZ),
  );
  if (drift > 0.5) {
    throw new SourceIntegrityError(
      'sources.lock.json covers a different footprint from the current area of interest ' +
        `(largest edge difference ${drift.toFixed(1)} m). The cached sources do not reach ` +
        'the whole tile block. Re-run `pnpm bake:fetch --relock`.',
    );
  }
}

export function buildScene(options: SceneOptions = {}): Scene {
  const lock = readSourceLock(options.lockPath ?? undefined);
  assertLockMatchesAoi(lock);
  const cached = loadAllPinnedSources(lock, options.cacheDir ?? undefined);

  const bytesOf = (id: string): Uint8Array => {
    const source = cached.get(id);
    if (source === undefined) {
      throw new SourceIntegrityError(
        `Source "${id}" is pinned by the registry but absent from the lock. Re-run ` +
          '`pnpm bake:fetch --relock`.',
      );
    }
    return source.bytes;
  };

  // --- Buildings -----------------------------------------------------------
  const osm = readOsmExtract(bytesOf('osm-overpass'), 'osm-overpass');
  const footprints = readPolygonFeatures(bytesOf('datasf-buildings'), 'datasf-buildings');
  const buildings = buildBuildingSet(footprints, osm.ways, isInsideAoi);

  // --- Terrain -------------------------------------------------------------
  const raster = readGeoTiff(bytesOf('usgs-3dep'), 'usgs-3dep');
  const heightfield = buildHeightfield(raster, AOI.fetchFootprint, 'usgs-3dep');

  // --- Roads ---------------------------------------------------------------
  const roads: RoadSegment[] = [];
  let roadsUnclassified = 0;
  let roadsDegenerate = 0;
  let roadCentrelineLengthM = 0;

  for (const way of osm.ways) {
    if (way.tags['highway'] === undefined) continue;
    const kind = classifyRoad(way);
    if (kind === null) {
      roadsUnclassified += 1;
      continue;
    }
    const centreline = simplifyPolyline(projectPositions(way.geometry), ROAD_SIMPLIFY_TOLERANCE_M);
    if (centreline.length < 2) {
      roadsDegenerate += 1;
      continue;
    }
    const bounds = ringBounds(centreline);
    // Whole-way rejection against the tile block, not the padded fetch box: a way that only
    // touches the pad contributes nothing but is still ribboned and clipped nine times.
    if (
      bounds.maxX < AOI.footprint.minX ||
      bounds.minX > AOI.footprint.maxX ||
      bounds.maxZ < AOI.footprint.minZ ||
      bounds.minZ > AOI.footprint.maxZ
    ) {
      continue;
    }

    let lengthM = 0;
    for (let index = 0; index + 1 < centreline.length; index += 1) {
      const a = centreline[index];
      const b = centreline[index + 1];
      if (a === undefined || b === undefined) continue;
      lengthM += Math.hypot(b.x - a.x, b.z - a.z);
    }
    roadCentrelineLengthM += lengthM;

    roads.push({
      featureId: way.featureId,
      kind,
      centreline,
      bounds,
      lengthM,
      inRing1: (RING1.roadClasses as readonly string[]).includes(kind.roadClass),
    });
  }
  roads.sort(compareRoadDrawOrder);

  // --- Props ---------------------------------------------------------------
  const treeRows = readRowsDocument(bytesOf('datasf-street-trees'), 'datasf-street-trees');
  const props = buildPropSet(osm.nodes, treeRows, heightfield, isInsideAoi);

  // --- Neighbourhoods ------------------------------------------------------
  const boundaries = readPolygonFeatures(bytesOf('datasf-neighborhoods'), 'datasf-neighborhoods');
  const neighborhoods = buildNeighborhoodIndex(boundaries.features, 'datasf-neighborhoods');

  // --- Provenance ----------------------------------------------------------
  // Registry order rather than lock order, so the array in every manifest is a property of
  // the pipeline rather than of whatever sequence the fetcher happened to write.
  const provenance = lock.sources
    .map((locked) => provenanceFor(sourceById(locked.id), locked.retrievedAt))
    .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));

  return {
    lock,
    bakeRevision: bakeRevisionOf(lock),
    bakedAt: bakeTimestampOf(lock),
    heightfield,
    buildings,
    roads,
    props,
    neighborhoods,
    provenance,
    stats: {
      osmWays: osm.ways.length,
      osmWaysWithoutGeometry: osm.waysWithoutGeometry,
      osmNodes: osm.nodes.length,
      roadsUnclassified,
      roadsDegenerate,
      roadCount: roads.length,
      roadCentrelineLengthM,
      roadRing1Count: roads.filter((road) => road.inRing1).length,
      treeRows: treeRows.length,
      demNodeCount: heightfield.nodeCount,
      demDespikedNodeCount: heightfield.despikedNodeCount,
      demMinHeightM: heightfield.minHeightM,
      demMaxHeightM: heightfield.maxHeightM,
    },
  };
}

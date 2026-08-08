/**
 * Building identity, geometry and height.
 *
 * Three questions, answered in this order, because the answers depend on each other:
 *
 *  1. **What is a building?** A DataSF footprint. It is LiDAR-derived, it covers every
 *     structure in the city rather than the subset someone has traced, and it is the only
 *     one of the two sources that carries a surveyed height.
 *  2. **What is it called?** An OpenStreetMap way id where one exists, because that is the
 *     id a human editor will reach for and the id the rest of the world uses. Otherwise the
 *     DataSF persistent id. Never an array position — the whole point of a stable id is
 *     that it survives the upstream reordering its rows one day.
 *  3. **How tall is it?** DataSF's LiDAR height, falling back to OSM tags, falling back to
 *     a storey estimate. Which one was used is recorded per building and counted in the
 *     report, so "authoritative height data" is a measurable claim.
 *
 * OSM buildings with no DataSF counterpart are kept, with their own geometry. They are
 * mostly new construction that post-dates the LiDAR flight, and dropping them would leave
 * holes on exactly the blocks that have changed most.
 *
 * ## Why a building has rings, plural
 *
 * A DataSF MultiPolygon is one row, one persistent id, one height — a building in two
 * disjoint pieces, typically a main block and a rear cottage on the same parcel. The
 * tempting move is to emit each part as its own building with a suffixed id, and it is
 * wrong twice: `packages/shared`'s id grammar admits no suffix on an `osm:` id at all
 * (`OSM_LOCAL_ID_PATTERN` is `(node|way|relation)/[1-9][0-9]*` and nothing else), and more
 * importantly a suffix would invent a second delta target for something the city considers
 * one building. So the parts stay together under one id.
 */

import {
  osmFeatureId,
  sourceFeatureId,
  tileCoordFromLocal,
  tileIdFromCoord,
} from '@grandfun/shared';
import type { SourceFeatureId, TileId } from '@grandfun/shared';
import { BUILDING_HEIGHT, FOOTPRINT_SIMPLIFY } from '../config/budgets.js';
import { clamp } from '../core/num.js';
import { projectPositions } from '../geo/project.js';
import {
  dedupeRing,
  limitRingVertices,
  pointInRing,
  rectsOverlap,
  ringArea,
  ringBounds,
  ringCentroid,
  simplifyRing,
} from '../geo/polygon.js';
import type { PolygonFeature } from '../geo/geojson.js';
import type { OsmWay } from '../geo/osm.js';
import type { Point2, Rect } from '../geo/polygon.js';

/** Where a building's height came from. Counted in the bake report. */
export type HeightSource = 'datasf-lidar' | 'osm-height' | 'osm-levels' | 'default-storeys';

export interface Building {
  readonly featureId: SourceFeatureId;
  /**
   * One or more simplified outer rings in local metres, deduplicated, no closing repeat.
   * Almost always exactly one; see the note above.
   */
  readonly rings: readonly (readonly Point2[])[];
  /** Area-weighted centroid across all parts. */
  readonly centroid: Point2;
  readonly footprintAreaM2: number;
  readonly heightM: number;
  readonly heightSource: HeightSource;
  /** The tile that owns this building: the one containing its centroid. */
  readonly tileId: TileId;
  readonly bounds: Rect;
}

export interface BuildingSet {
  readonly buildings: readonly Building[];
  readonly heightSourceCounts: Readonly<Record<HeightSource, number>>;
  /** Footprint parts rejected for being smaller than `FOOTPRINT_SIMPLIFY.minAreaM2`. */
  readonly rejectedTiny: number;
  /** Footprint parts that collapsed to fewer than three distinct vertices. */
  readonly rejectedDegenerate: number;
  /** Rows dropped because nothing in them could serve as a stable id. */
  readonly rejectedUnnameable: number;
  /** DataSF footprints that inherited an OSM way id. */
  readonly osmMatched: number;
  /** OSM building ways with no DataSF footprint, kept on their own geometry. */
  readonly osmOnly: number;
  /** Interior rings discarded across all footprints. */
  readonly droppedHoles: number;
  readonly skippedNullGeometry: number;
  /** Buildings made of more than one disjoint part. */
  readonly multiPart: number;
}

/** Metres per storey, for the last-resort height estimate. */
const STOREY_HEIGHT_M = 3.4;
/** Storeys assumed when nothing at all is known. Mission median is two over a shopfront. */
const DEFAULT_STOREYS = 2;

function numberFrom(properties: Readonly<Record<string, unknown>>, key: string): number | null {
  const raw = properties[key];
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

/**
 * Parses an OSM height tag: metres by default, feet when suffixed, and `12'6"` because
 * that form appears in San Francisco data often enough to matter.
 */
function parseOsmHeight(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();

  const feetInches = /^(\d+(?:\.\d+)?)\s*'\s*(\d+(?:\.\d+)?)?\s*"?$/.exec(trimmed);
  if (feetInches !== null) {
    const feet = Number(feetInches[1]);
    const inches = feetInches[2] === undefined ? 0 : Number(feetInches[2]);
    if (Number.isFinite(feet) && Number.isFinite(inches)) return feet * 0.3048 + inches * 0.0254;
  }
  const withUnit = /^(\d+(?:\.\d+)?)\s*(m|ft|feet|metres|meters)?$/i.exec(trimmed);
  if (withUnit !== null) {
    const value = Number(withUnit[1]);
    if (!Number.isFinite(value)) return null;
    const unit = withUnit[2]?.toLowerCase();
    return unit === 'ft' || unit === 'feet' ? value * 0.3048 : value;
  }
  return null;
}

function parseOsmLevels(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const value = Number(raw.trim());
  return Number.isFinite(value) && value > 0 && value < 200 ? value : null;
}

interface HeightPick {
  readonly heightM: number;
  readonly source: HeightSource;
}

/**
 * DataSF's height, if the row has a usable one.
 *
 * `hgt_median_m` is the median LiDAR return height above ground for the footprint — the
 * right choice over `peak_1st_m`, which is the tallest return and picks up the lift
 * overrun, the parapet and occasionally a tree overhanging the roof edge. Where the median
 * field is absent the difference between the first-return median and the minimum ground
 * elevation reconstructs the same quantity.
 */
function dataSfHeight(properties: Readonly<Record<string, unknown>>): number | null {
  const median = numberFrom(properties, 'hgt_median_m');
  if (median !== null && median > 0) return median;

  const firstReturn = numberFrom(properties, 'median_1st_m');
  const ground = numberFrom(properties, 'gnd_min_m');
  if (firstReturn !== null && ground !== null && firstReturn - ground > 0) {
    return firstReturn - ground;
  }
  return null;
}

function pickHeight(
  dataSfProperties: Readonly<Record<string, unknown>> | null,
  osmTags: Readonly<Record<string, string>> | null,
): HeightPick {
  if (dataSfProperties !== null) {
    const lidar = dataSfHeight(dataSfProperties);
    if (lidar !== null) return { heightM: lidar, source: 'datasf-lidar' };
  }
  if (osmTags !== null) {
    const tagged = parseOsmHeight(osmTags['height']) ?? parseOsmHeight(osmTags['building:height']);
    if (tagged !== null && tagged > 0) return { heightM: tagged, source: 'osm-height' };

    const levels = parseOsmLevels(osmTags['building:levels']);
    if (levels !== null) return { heightM: levels * STOREY_HEIGHT_M, source: 'osm-levels' };
  }
  return { heightM: DEFAULT_STOREYS * STOREY_HEIGHT_M, source: 'default-storeys' };
}

/** Dedupe → simplify → vertex-cap. Returns null if nothing usable survives. */
function conditionRing(raw: readonly Point2[]): Point2[] | null {
  const deduped = dedupeRing(raw);
  if (deduped.length < 3) return null;
  const simplified = simplifyRing(deduped, FOOTPRINT_SIMPLIFY.toleranceM);
  const capped = limitRingVertices(dedupeRing(simplified), FOOTPRINT_SIMPLIFY.maxVertices);
  return capped.length < 3 ? null : capped;
}

interface OsmBuildingCandidate {
  readonly way: OsmWay;
  readonly ring: readonly Point2[];
  readonly bounds: Rect;
  readonly areaM2: number;
}

function tileOf(centroid: Point2): TileId {
  return tileIdFromCoord(tileCoordFromLocal({ x: centroid.x, y: 0, z: centroid.z }));
}

/** Counters mutated while walking the two sources. */
interface Tally {
  rejectedTiny: number;
  rejectedDegenerate: number;
  rejectedUnnameable: number;
  multiPart: number;
}

/**
 * Conditions every part of a footprint, dropping the ones that do not survive.
 *
 * Returns the surviving rings together with their combined area and area-weighted
 * centroid, or null when nothing is left.
 */
function conditionParts(
  parts: readonly (readonly Point2[])[],
  tally: Tally,
): { rings: Point2[][]; areaM2: number; centroid: Point2; bounds: Rect } | null {
  const rings: Point2[][] = [];
  let areaM2 = 0;
  let weightedX = 0;
  let weightedZ = 0;

  for (const part of parts) {
    const ring = conditionRing(part);
    if (ring === null) {
      tally.rejectedDegenerate += 1;
      continue;
    }
    const area = ringArea(ring);
    if (area < FOOTPRINT_SIMPLIFY.minAreaM2) {
      tally.rejectedTiny += 1;
      continue;
    }
    const centre = ringCentroid(ring);
    rings.push(ring);
    areaM2 += area;
    weightedX += centre.x * area;
    weightedZ += centre.z * area;
  }

  const first = rings[0];
  if (first === undefined || areaM2 <= 0) return null;
  if (rings.length > 1) tally.multiPart += 1;

  let bounds = ringBounds(first);
  for (let index = 1; index < rings.length; index += 1) {
    const ring = rings[index];
    if (ring === undefined) continue;
    const part = ringBounds(ring);
    bounds = {
      minX: Math.min(bounds.minX, part.minX),
      maxX: Math.max(bounds.maxX, part.maxX),
      minZ: Math.min(bounds.minZ, part.minZ),
      maxZ: Math.max(bounds.maxZ, part.maxZ),
    };
  }

  return { rings, areaM2, centroid: { x: weightedX / areaM2, z: weightedZ / areaM2 }, bounds };
}

/**
 * Builds the full building set for the area of interest.
 *
 * `insideAoi` decides whether a centroid belongs to the bake at all; footprints outside it
 * are dropped silently, because the fetch box is deliberately padded beyond the tile block
 * and the overhang is not a data problem.
 */
export function buildBuildingSet(
  dataSf: { readonly features: readonly PolygonFeature[]; readonly skippedNullGeometry: number },
  osmWays: readonly OsmWay[],
  insideAoi: (x: number, z: number) => boolean,
): BuildingSet {
  const candidates: OsmBuildingCandidate[] = [];
  for (const way of osmWays) {
    if (way.tags['building'] === undefined) continue;
    if (!way.closed) continue;
    const ring = dedupeRing(projectPositions(way.geometry));
    if (ring.length < 3) continue;
    candidates.push({ way, ring, bounds: ringBounds(ring), areaM2: ringArea(ring) });
  }
  // Smallest first, then lowest way id. A DataSF centroid inside two nested OSM ways —
  // a block outline traced around individual addresses — should take the address, and the
  // tie-break keeps the choice independent of the order Overpass happened to return.
  candidates.sort((a, b) => (a.areaM2 !== b.areaM2 ? a.areaM2 - b.areaM2 : a.way.id - b.way.id));

  const claimed = new Set<number>();
  const buildings: Building[] = [];
  const heightSourceCounts: Record<HeightSource, number> = {
    'datasf-lidar': 0,
    'osm-height': 0,
    'osm-levels': 0,
    'default-storeys': 0,
  };
  const tally: Tally = {
    rejectedTiny: 0,
    rejectedDegenerate: 0,
    rejectedUnnameable: 0,
    multiPart: 0,
  };
  let osmMatched = 0;
  let droppedHoles = 0;

  for (const feature of dataSf.features) {
    droppedHoles += feature.droppedHoles;

    const projected = feature.rings.map((ring) => projectPositions(ring));
    const rough = ringCentroid(projected[0] ?? []);
    if (!insideAoi(rough.x, rough.z)) continue;

    const conditioned = conditionParts(projected, tally);
    if (conditioned === null) continue;

    let matched: OsmBuildingCandidate | null = null;
    for (const candidate of candidates) {
      if (claimed.has(candidate.way.id)) continue;
      if (!rectsOverlap(candidate.bounds, conditioned.bounds)) continue;
      if (!pointInRing(conditioned.centroid, candidate.ring)) continue;
      matched = candidate;
      break;
    }

    const sf16 = feature.properties['sf16_bldgid'];
    let featureId: SourceFeatureId;
    if (matched !== null) {
      claimed.add(matched.way.id);
      featureId = matched.way.featureId;
      osmMatched += 1;
    } else if (typeof sf16 === 'string' && sf16.trim() !== '') {
      featureId = sourceFeatureId('datasf', `building/${sf16.trim()}`);
    } else {
      // No OSM way and no persistent DataSF id. Falling back to the row index would be
      // exactly the array-position identity the brief forbids, so the footprint is
      // dropped instead: an unnameable building cannot carry a human edit delta, and a
      // building that cannot be edited is worse than a building that is not there.
      tally.rejectedUnnameable += 1;
      continue;
    }

    const pick = pickHeight(feature.properties, matched?.way.tags ?? null);
    heightSourceCounts[pick.source] += 1;
    buildings.push({
      featureId,
      rings: conditioned.rings,
      centroid: conditioned.centroid,
      footprintAreaM2: conditioned.areaM2,
      heightM: clamp(pick.heightM, BUILDING_HEIGHT.minM, BUILDING_HEIGHT.maxM),
      heightSource: pick.source,
      tileId: tileOf(conditioned.centroid),
      bounds: conditioned.bounds,
    });
  }

  let osmOnly = 0;
  for (const candidate of candidates) {
    if (claimed.has(candidate.way.id)) continue;
    const rough = ringCentroid(candidate.ring);
    if (!insideAoi(rough.x, rough.z)) continue;

    const conditioned = conditionParts([candidate.ring], tally);
    if (conditioned === null) continue;

    const pick = pickHeight(null, candidate.way.tags);
    heightSourceCounts[pick.source] += 1;
    osmOnly += 1;
    buildings.push({
      featureId: osmFeatureId('way', candidate.way.id),
      rings: conditioned.rings,
      centroid: conditioned.centroid,
      footprintAreaM2: conditioned.areaM2,
      heightM: clamp(pick.heightM, BUILDING_HEIGHT.minM, BUILDING_HEIGHT.maxM),
      heightSource: pick.source,
      tileId: tileOf(conditioned.centroid),
      bounds: conditioned.bounds,
    });
  }

  // Sort by id so the emitted order is a property of the data, not of the loops above.
  buildings.sort((a, b) => (a.featureId < b.featureId ? -1 : a.featureId > b.featureId ? 1 : 0));

  return {
    buildings,
    heightSourceCounts,
    rejectedTiny: tally.rejectedTiny,
    rejectedDegenerate: tally.rejectedDegenerate,
    rejectedUnnameable: tally.rejectedUnnameable,
    osmMatched,
    osmOnly,
    droppedHoles,
    skippedNullGeometry: dataSf.skippedNullGeometry,
    multiPart: tally.multiPart,
  };
}

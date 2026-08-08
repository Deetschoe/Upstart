/**
 * Which OSM ways become roads, and how wide.
 *
 * OSM's `highway` tag is a functional classification, not a width, so the widths here are
 * a judgement about San Francisco specifically: a "residential" street in the Mission is a
 * 7.5 m carriageway between parked cars, not the 5.5 m a European village would get.
 * Where OSM carries an explicit `width` or a `lanes` count, that wins over the class
 * default — those are surveyed facts and the class default is a guess.
 *
 * Footways and cycleways are included but narrow and kerbless. They are what stops the
 * block reading as buildings floating in a field, and they cost very little.
 */

import { SIDEWALK_COLOUR } from '../config/palette.js';
import { clamp } from '../core/num.js';
import type { OsmWay } from '../geo/osm.js';

export type RoadClass = 'arterial' | 'street' | 'service' | 'path';

export interface RoadKind {
  readonly roadClass: RoadClass;
  readonly widthM: number;
  readonly kerbWidthM: number;
  /** Whether a car can drive on it. Recorded so a later phase can build a routing graph. */
  readonly drivable: boolean;
}

interface ClassDefaults {
  readonly roadClass: RoadClass;
  /** Carriageway width per lane, in metres. */
  readonly laneWidthM: number;
  readonly defaultLanes: number;
  readonly kerbWidthM: number;
  readonly drivable: boolean;
}

/**
 * The `highway` values worth rendering, and what each one is.
 *
 * Anything not listed is skipped entirely — `highway=proposed`, `highway=construction`,
 * `highway=elevator` and the rest are either not there or not a surface.
 */
const CLASSES: ReadonlyMap<string, ClassDefaults> = new Map([
  [
    'motorway',
    { roadClass: 'arterial', laneWidthM: 3.7, defaultLanes: 4, kerbWidthM: 0, drivable: true },
  ],
  [
    'motorway_link',
    { roadClass: 'arterial', laneWidthM: 3.7, defaultLanes: 1, kerbWidthM: 0, drivable: true },
  ],
  [
    'trunk',
    { roadClass: 'arterial', laneWidthM: 3.6, defaultLanes: 4, kerbWidthM: 2, drivable: true },
  ],
  [
    'trunk_link',
    { roadClass: 'arterial', laneWidthM: 3.6, defaultLanes: 1, kerbWidthM: 1.5, drivable: true },
  ],
  [
    'primary',
    { roadClass: 'arterial', laneWidthM: 3.5, defaultLanes: 4, kerbWidthM: 3, drivable: true },
  ],
  [
    'primary_link',
    { roadClass: 'arterial', laneWidthM: 3.5, defaultLanes: 1, kerbWidthM: 2, drivable: true },
  ],
  [
    'secondary',
    { roadClass: 'street', laneWidthM: 3.4, defaultLanes: 3, kerbWidthM: 3, drivable: true },
  ],
  [
    'secondary_link',
    { roadClass: 'street', laneWidthM: 3.4, defaultLanes: 1, kerbWidthM: 2, drivable: true },
  ],
  [
    'tertiary',
    { roadClass: 'street', laneWidthM: 3.3, defaultLanes: 2, kerbWidthM: 3, drivable: true },
  ],
  [
    'tertiary_link',
    { roadClass: 'street', laneWidthM: 3.3, defaultLanes: 1, kerbWidthM: 2, drivable: true },
  ],
  [
    'residential',
    { roadClass: 'street', laneWidthM: 3.75, defaultLanes: 2, kerbWidthM: 2.6, drivable: true },
  ],
  [
    'unclassified',
    { roadClass: 'street', laneWidthM: 3.5, defaultLanes: 2, kerbWidthM: 2.4, drivable: true },
  ],
  [
    'living_street',
    { roadClass: 'street', laneWidthM: 3.2, defaultLanes: 2, kerbWidthM: 1.8, drivable: true },
  ],
  [
    'service',
    { roadClass: 'service', laneWidthM: 3, defaultLanes: 1, kerbWidthM: 0, drivable: true },
  ],
  [
    'pedestrian',
    { roadClass: 'path', laneWidthM: 6, defaultLanes: 1, kerbWidthM: 0, drivable: false },
  ],
  [
    'footway',
    { roadClass: 'path', laneWidthM: 2.2, defaultLanes: 1, kerbWidthM: 0, drivable: false },
  ],
  ['path', { roadClass: 'path', laneWidthM: 1.8, defaultLanes: 1, kerbWidthM: 0, drivable: false }],
  [
    'cycleway',
    { roadClass: 'path', laneWidthM: 2.2, defaultLanes: 1, kerbWidthM: 0, drivable: false },
  ],
  ['steps', { roadClass: 'path', laneWidthM: 2, defaultLanes: 1, kerbWidthM: 0, drivable: false }],
]);

/** Parses an OSM width value, which may carry a unit. Returns null if unusable. */
function parseWidth(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  const feet = /^([\d.]+)\s*(?:ft|')$/.exec(trimmed);
  if (feet !== null) {
    const value = Number(feet[1]);
    return Number.isFinite(value) ? value * 0.3048 : null;
  }
  const metres = /^([\d.]+)\s*m?$/.exec(trimmed);
  if (metres !== null) {
    const value = Number(metres[1]);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

function parseLanes(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const value = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(value) && value > 0 && value <= 12 ? value : null;
}

/**
 * Classifies a way, or returns null if it should not be rendered.
 *
 * Ways tagged `area=yes` are rejected: `highway=pedestrian` with `area=yes` is a plaza
 * polygon, and running a ribbon along its outline draws a loop around the square instead
 * of filling it.
 */
export function classifyRoad(way: OsmWay): RoadKind | null {
  const highway = way.tags['highway'];
  if (highway === undefined) return null;
  if (way.tags['area'] === 'yes') return null;

  const defaults = CLASSES.get(highway);
  if (defaults === undefined) return null;

  const explicitWidth = parseWidth(way.tags['width']);
  const lanes = parseLanes(way.tags['lanes']) ?? defaults.defaultLanes;
  const widthM = clamp(explicitWidth ?? lanes * defaults.laneWidthM, 1.2, 40);

  // A one-way street tagged with a lane count already reflects its real width; nothing to
  // adjust. But an untagged one-way at the class default would be drawn twice as wide as
  // it is, which on the Mission's one-way alleys is very visible.
  const oneWay = way.tags['oneway'] === 'yes';
  const adjusted =
    oneWay && explicitWidth === null && parseLanes(way.tags['lanes']) === null
      ? Math.max(1.2, widthM / 2)
      : widthM;

  return {
    roadClass: defaults.roadClass,
    widthM: adjusted,
    kerbWidthM: defaults.kerbWidthM,
    drivable: defaults.drivable,
  };
}

/** Total painted footprint of a road, used when sorting so wide roads draw first. */
export function totalWidthM(kind: RoadKind): number {
  return kind.widthM + kind.kerbWidthM * 2;
}

/**
 * Draw order.
 *
 * Wider first, then by feature id. Ribbons overlap at junctions and the later one wins the
 * depth fight at equal height, so drawing the arterial first and the alley last means the
 * alley's asphalt sits on top of Valencia's — which is the wrong way round. Sorting wide
 * first and relying on the kerb/roadway lift difference gets the common case right, and
 * the tie-break on id keeps it deterministic.
 */
export function compareRoadDrawOrder(
  a: { readonly kind: RoadKind; readonly featureId: string },
  b: { readonly kind: RoadKind; readonly featureId: string },
): number {
  const widthDifference = totalWidthM(b.kind) - totalWidthM(a.kind);
  if (widthDifference !== 0) return widthDifference;
  return a.featureId < b.featureId ? -1 : a.featureId > b.featureId ? 1 : 0;
}

/** Re-exported so the scene builder does not need to reach into the palette for kerbs. */
export const KERB_COLOUR = SIDEWALK_COLOUR;

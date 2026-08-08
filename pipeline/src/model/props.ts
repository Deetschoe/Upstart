/**
 * Street furniture, as instance placements.
 *
 * This is the bake's `InstancedMesh` bucket. Nothing here contributes a triangle to the
 * tile's own geometry: the pipeline emits *placements*, and the mesh they refer to is a
 * runtime model registered under a `ModelId`. That split is the whole reason the bucket
 * exists — thousands of street trees are one draw call precisely because the geometry is
 * uploaded once and the placements are 20 bytes each.
 *
 * Only mapped objects are placed. There is no procedural scattering, no "a lamp every
 * 30 metres along every street" — the brief rules out procedural population, and inventing
 * street furniture the city does not have would put unverifiable content in a bake whose
 * entire claim is provenance.
 *
 * The two populations come from different sources on purpose. Lamps are OpenStreetMap
 * `highway=street_lamp`; trees are the DataSF street tree inventory, because OSM's
 * `natural=tree` cannot be fetched at an attic date without exhausting the public Overpass
 * instance and covers a small fraction of the same trees anyway.
 */

import { modelId, sourceFeatureId, tileCoordFromLocal, tileIdFromCoord } from '@grandfun/shared';
import type { ModelId, SourceFeatureId, TileId } from '@grandfun/shared';
import { clamp, fnv1a32, roundTo } from '../core/num.js';
import { projectLatLon, projectPosition } from '../geo/project.js';
import { numericField, textField } from '../geo/soda.js';
import type { SodaRow } from '../geo/soda.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { OsmNode } from '../geo/osm.js';

/** The two models the bake places. Both must exist in the runtime model registry. */
export const STREET_LAMP_MODEL: ModelId = modelId('streetlamp');
export const STREET_TREE_MODEL: ModelId = modelId('streettree');

/**
 * Trunk diameter, in inches, that the tree model is authored at.
 *
 * The inventory's own median for this area of interest — measured, not chosen: of the 2,652
 * trees in the Mission AOI, 1,978 carry a recorded diameter and their median is 7 inches.
 * Anchoring here means the common case renders at scale 1 and the deviations are genuinely
 * deviations.
 */
export const REFERENCE_TREE_DBH_IN = 7;

/**
 * Below and above these, a scaled tree stops reading as a tree.
 *
 * The range is set from the same distribution: the tenth percentile is 2 inches and the
 * ninetieth is 17, with a long tail to a single 100-inch specimen. These bounds clamp
 * roughly the bottom tenth and the top three per cent, which is where a square-root scale
 * would otherwise produce a shrub and a redwood.
 */
const MIN_TREE_SCALE = 0.5;
const MAX_TREE_SCALE = 2;

export interface PropPlacement {
  readonly featureId: SourceFeatureId;
  readonly modelId: ModelId;
  readonly tileId: TileId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly scale: number;
}

export interface PropSet {
  readonly placements: readonly PropPlacement[];
  readonly countsByModel: ReadonlyMap<ModelId, number>;
  /** Objects dropped for falling outside the area of interest. */
  readonly outsideAoi: number;
  /** Inventory rows whose plant type is not a tree — planters, shrubs, landscaping. */
  readonly nonTreeRows: number;
  /** Trees sized from recorded trunk diameter rather than from the id hash. */
  readonly treesSizedFromDbh: number;
}

/**
 * Yaw and a fallback scale from the feature id.
 *
 * Deterministic pseudo-variation, not randomness: the same lamp gets the same rotation in
 * every bake on every machine, because the input is a stable id and the hash is fixed. A
 * `Math.random()` here would break byte-identical re-bakes, which is the one property the
 * whole pipeline is built around.
 */
function jitterFor(featureId: string): { yawRad: number; scale: number } {
  const hash = fnv1a32(featureId);
  const yawRad = ((hash % 3600) / 3600) * Math.PI * 2;
  // ±6% of nominal size. Enough to break the stamped-out look, small enough that nothing
  // reads as the wrong object.
  const scale = 0.94 + ((hash >>> 12) % 121) / 1000;
  return { yawRad: roundTo(yawRad, 5), scale: roundTo(scale, 4) };
}

/**
 * Tree scale from recorded trunk diameter.
 *
 * Square root rather than linear: a tree's canopy spread grows roughly with the square root
 * of its trunk diameter, so a 28-inch veteran plane tree is about twice the size of a
 * 7-inch one rather than sixteen times. Straight proportionality would put the AOI's
 * 100-inch palm through the top of the frustum.
 */
function scaleFromDbh(dbhInches: number): number {
  return roundTo(
    clamp(Math.sqrt(dbhInches / REFERENCE_TREE_DBH_IN), MIN_TREE_SCALE, MAX_TREE_SCALE),
    4,
  );
}

function placementAt(
  featureId: SourceFeatureId,
  model: ModelId,
  x: number,
  z: number,
  heightfield: Heightfield,
  yawRad: number,
  scale: number,
): PropPlacement {
  return {
    featureId,
    modelId: model,
    tileId: tileIdFromCoord(tileCoordFromLocal({ x, y: 0, z })),
    x,
    y: roundTo(heightfield.heightAt(x, z), 4),
    z,
    yawRad,
    scale,
  };
}

/**
 * Turns mapped objects into placements, draped on the heightfield.
 *
 * `lampNodes` is the raw OSM node list; anything that is not tagged `highway=street_lamp` is
 * skipped rather than guessed at, because the Overpass query asks for exactly that tag and
 * anything else arriving here means a query change nobody propagated.
 */
export function buildPropSet(
  lampNodes: readonly OsmNode[],
  treeRows: readonly SodaRow[],
  heightfield: Heightfield,
  insideAoi: (x: number, z: number) => boolean,
): PropSet {
  const placements: PropPlacement[] = [];
  const countsByModel = new Map<ModelId, number>();
  let outsideAoi = 0;
  let nonTreeRows = 0;
  let treesSizedFromDbh = 0;

  const record = (placement: PropPlacement): void => {
    placements.push(placement);
    countsByModel.set(placement.modelId, (countsByModel.get(placement.modelId) ?? 0) + 1);
  };

  for (const node of lampNodes) {
    if (node.tags['highway'] !== 'street_lamp') continue;
    const point = projectPosition(node.position);
    if (!insideAoi(point.x, point.z)) {
      outsideAoi += 1;
      continue;
    }
    const { yawRad, scale } = jitterFor(node.featureId);
    record(
      placementAt(node.featureId, STREET_LAMP_MODEL, point.x, point.z, heightfield, yawRad, scale),
    );
  }

  for (const row of treeRows) {
    // 'Tree' against 'Landscaping', 'Planting', and a handful of other maintenance
    // categories the inventory tracks in the same table. Placing a tree model on a planter
    // box would be a fabricated object, which is the one thing this module refuses to do.
    if (textField(row, 'planttype') !== 'Tree') {
      nonTreeRows += 1;
      continue;
    }
    const treeId = textField(row, 'treeid');
    const latitude = numericField(row, 'latitude');
    const longitude = numericField(row, 'longitude');
    // The canonicaliser already dropped rows missing any of these, so reaching this branch
    // means the cache was hand-edited. Skipping is still correct; there is nothing to place.
    if (treeId === null || latitude === null || longitude === null) continue;

    const point = projectLatLon(latitude, longitude);
    if (!insideAoi(point.x, point.z)) {
      outsideAoi += 1;
      continue;
    }

    const featureId = sourceFeatureId('datasf', `tree/${treeId}`);
    const { yawRad, scale: fallbackScale } = jitterFor(featureId);
    const dbh = numericField(row, 'dbh');
    const measured = dbh !== null && dbh > 0;
    if (measured) treesSizedFromDbh += 1;
    record(
      placementAt(
        featureId,
        STREET_TREE_MODEL,
        point.x,
        point.z,
        heightfield,
        yawRad,
        measured && dbh !== null ? scaleFromDbh(dbh) : fallbackScale,
      ),
    );
  }

  // Stable emission order: model, then feature id. The binary instance buffer's byte
  // content depends on this ordering, so it cannot be left to the input's whim.
  placements.sort((a, b) => {
    if (a.modelId !== b.modelId) return a.modelId < b.modelId ? -1 : 1;
    return a.featureId < b.featureId ? -1 : a.featureId > b.featureId ? 1 : 0;
  });

  return { placements, countsByModel, outsideAoi, nonTreeRows, treesSizedFromDbh };
}

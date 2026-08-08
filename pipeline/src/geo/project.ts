/**
 * The one place geography becomes geometry.
 *
 * Every coordinate in the bake passes through this module, and nothing downstream of it
 * knows what a latitude is. That is not tidiness — it is the hard rule that raw lat/lon
 * must never reach anything the runtime reads, and a single choke point is the only way to
 * make that claim checkable rather than hopeful.
 *
 * `geodeticToLocal` comes from `packages/shared`, so the pipeline and the engine share one
 * definition of the frame. Re-deriving the tangent-plane maths here would be a second
 * definition, and two definitions of a coordinate system is one too many.
 *
 * Ground features are projected at `ellipsoidHeightM: 0` and their heights come from the
 * heightfield afterwards. Feeding the DEM elevation in at projection time instead would
 * make x and z depend on y through the curvature term, which is both wrong and a very
 * confusing bug to find later.
 */

import { geodeticToLocal } from '@grandfun/shared';
import { roundTo } from '../core/num.js';
import type { GeoPosition } from './geojson.js';
import type { Point2 } from './polygon.js';

/**
 * Projects one `[longitude, latitude]` pair into the local ground plane.
 *
 * Output is quantised to a tenth of a millimetre. Bit-identical re-bakes need the
 * projection to be a pure function of the input, and `Math.sin` is not required by ECMA-262
 * to be correctly rounded — implementations may differ in the last ulp. Quantising well
 * above that noise floor makes the pipeline's determinism a property of the code rather
 * than of the libm that happened to be linked.
 */
export function projectPosition(position: GeoPosition): Point2 {
  const local = geodeticToLocal({
    longitudeDeg: position[0],
    latitudeDeg: position[1],
    ellipsoidHeightM: 0,
  });
  return { x: roundTo(local.x, 4), z: roundTo(local.z, 4) };
}

/** Projects a ring or polyline. */
export function projectPositions(positions: readonly GeoPosition[]): Point2[] {
  return positions.map(projectPosition);
}

/** Projects an OSM `{lat, lon}` node record. */
export function projectLatLon(latitudeDeg: number, longitudeDeg: number): Point2 {
  return projectPosition([longitudeDeg, latitudeDeg]);
}

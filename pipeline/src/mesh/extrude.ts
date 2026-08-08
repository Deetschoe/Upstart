/**
 * Building extrusion: a footprint ring plus a height becomes walls and a flat roof.
 *
 * No floors, no interiors, no roof detail. The brief rules LiDAR roof reconstruction out
 * until basic geometry works, and a flat cap is what "basic" means here.
 *
 * ## Sitting on the ground
 *
 * The base of every wall is the *minimum* heightfield sample under the footprint, less a
 * sink of a few centimetres. Using the per-corner terrain height instead would let the base
 * ring follow the slope, which is wrong twice over: real buildings have level foundations,
 * and a sloped base ring makes the wall quads non-planar so flat shading splits each of
 * them into two visibly different greys. Taking the minimum and sinking guarantees no
 * corner floats, at the cost of the downhill side being slightly buried — which is exactly
 * how a building on a Mission grade actually looks.
 *
 * Roof height is measured from the *ground under the building*, not from the sunken base,
 * so a 12 m building is 12 m tall regardless of how much of the base got buried.
 */

import {
  AO_GROUND_FACTOR,
  AO_HEIGHT_M,
  ROOF_COLOUR,
  shadeColour,
  shadeFor,
} from '../config/palette.js';
import { BUILDING_HEIGHT } from '../config/budgets.js';
import { clamp } from '../core/num.js';
import { orientRing } from '../geo/polygon.js';
import { type MeshBuilder } from './mesh.js';
import { triangulateRing } from './triangulate.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { Point2 } from '../geo/polygon.js';
import type { Rgb } from '../config/palette.js';

export interface ExtrudeResult {
  readonly triangleCount: number;
  /** Local-frame y of the roof plane, in metres. */
  readonly roofY: number;
  /** Local-frame y of the base ring. */
  readonly baseY: number;
  /** True when the roof had to be fan-triangulated because the ring self-intersects. */
  readonly approximateRoof: boolean;
}

/** Samples the ground under a ring and returns the lowest value found. */
function groundUnder(ring: readonly Point2[], heightfield: Heightfield): number {
  let lowest = Number.POSITIVE_INFINITY;
  for (const point of ring) {
    const height = heightfield.heightAt(point.x, point.z);
    if (height < lowest) lowest = height;
  }
  // Also sample the centroid-ish midpoints of each edge: a long wall crossing a dip has
  // its lowest ground between two corners, not at either of them.
  for (let index = 0; index < ring.length; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % ring.length];
    if (a === undefined || b === undefined) continue;
    const height = heightfield.heightAt((a.x + b.x) / 2, (a.z + b.z) / 2);
    if (height < lowest) lowest = height;
  }
  return Number.isFinite(lowest) ? lowest : 0;
}

export interface ExtrudeOptions {
  /**
   * Whether tall walls are split horizontally at the ambient-occlusion line.
   *
   * True doubles a tall building's wall triangles to give it a contact gradient. The
   * distant LOD turns it off: at 750 m the gradient is under a pixel and the second row of
   * quads is pure cost. Off, the whole wall takes the blended tone the short-building path
   * already computes, so the building does not suddenly brighten as the ring changes.
   */
  readonly splitWalls: boolean;
}

const DEFAULT_EXTRUDE_OPTIONS: ExtrudeOptions = { splitWalls: true };

/**
 * Appends one building to `builder`.
 *
 * `ring` must be deduplicated and simplified; `heightM` must already be clamped to the
 * plausible range by the caller, which owns the decision about what a missing height means.
 */
export function extrudeBuilding(
  builder: MeshBuilder,
  ring: readonly Point2[],
  heightM: number,
  facade: Rgb,
  heightfield: Heightfield,
  options: ExtrudeOptions = DEFAULT_EXTRUDE_OPTIONS,
): ExtrudeResult {
  if (ring.length < 3) {
    return { triangleCount: 0, roofY: 0, baseY: 0, approximateRoof: false };
  }

  const ground = groundUnder(ring, heightfield);
  const baseY = ground - BUILDING_HEIGHT.sinkM;
  const roofY = ground + heightM;

  // Roof faces up, so its shoelace area must be negative in this frame.
  const roof = orientRing(ring, true);
  let triangleCount = 0;

  const roofColour = shadeColour(ROOF_COLOUR, shadeFor(0, 1, 0));
  const { triangles, fallback } = triangulateRing(roof);
  for (const [ia, ib, ic] of triangles) {
    const a = roof[ia];
    const b = roof[ib];
    const c = roof[ic];
    if (a === undefined || b === undefined || c === undefined) continue;
    if (
      builder.addTriangle(
        { x: a.x, y: roofY, z: a.z },
        { x: b.x, y: roofY, z: b.z },
        { x: c.x, y: roofY, z: c.z },
        roofColour,
      )
    ) {
      triangleCount += 1;
    }
  }

  // Walls. Traversing the upward-facing roof ring, edge a→b has outward horizontal normal
  // (−dz, 0, dx)/|d|. Worked through on a unit square wound (0,0) (0,1) (1,1) (1,0) — which
  // is the negative-shoelace, upward orientation in this frame — the west edge a=(0,0),
  // b=(0,1) gives normal (−1, 0, 0), correctly pointing away from the building.
  //
  // The quad must then be wound a_top → a_base → b_base → b_top. The other diagonal
  // ordering, (a_top, b_top, b_base, a_base), looks natural and is inside-out: on that
  // same edge it yields (b−a) × (c−a) = (+H, 0, 0), i.e. facing into the building.
  for (let index = 0; index < roof.length; index += 1) {
    const a = roof[index];
    const b = roof[(index + 1) % roof.length];
    if (a === undefined || b === undefined) continue;

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    // Outward horizontal normal, consistent with the roof's winding.
    const nx = -dz / length;
    const nz = dx / length;
    const shade = shadeFor(nx, 0, nz);

    const wallHeight = roofY - baseY;
    // Split the wall horizontally at the ambient-occlusion line so the contact darkening
    // is a gradient rather than a single flat tone over the whole facade. Only worth a
    // second row when the building is meaningfully taller than the AO band.
    const split = options.splitWalls && wallHeight > AO_HEIGHT_M * 1.6 ? baseY + AO_HEIGHT_M : null;

    const topColour = shadeColour(facade, shade);
    const bottomColour = shadeColour(facade, shade * AO_GROUND_FACTOR);

    if (split === null) {
      // Short building: one band, darkened by however much of it lies in the AO zone.
      const covered = clamp(AO_HEIGHT_M / Math.max(wallHeight, 1e-3), 0, 1);
      const blended = shadeColour(facade, shade * (1 - covered * (1 - AO_GROUND_FACTOR)));
      triangleCount += builder.addQuad(
        { x: a.x, y: roofY, z: a.z },
        { x: a.x, y: baseY, z: a.z },
        { x: b.x, y: baseY, z: b.z },
        { x: b.x, y: roofY, z: b.z },
        blended,
      );
      continue;
    }

    triangleCount += builder.addQuad(
      { x: a.x, y: roofY, z: a.z },
      { x: a.x, y: split, z: a.z },
      { x: b.x, y: split, z: b.z },
      { x: b.x, y: roofY, z: b.z },
      topColour,
    );
    triangleCount += builder.addQuad(
      { x: a.x, y: split, z: a.z },
      { x: a.x, y: baseY, z: a.z },
      { x: b.x, y: baseY, z: b.z },
      { x: b.x, y: split, z: b.z },
      bottomColour,
    );
  }

  return { triangleCount, roofY, baseY, approximateRoof: fallback };
}

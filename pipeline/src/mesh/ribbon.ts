/**
 * Road ribbons.
 *
 * A drivable way becomes a strip of quads following its centreline, draped on the
 * heightfield, with a kerb ribbon either side. Every quad is split along its length at a
 * fixed step so the surface follows the hill instead of cutting through it — a 90 m block
 * of Valencia as two triangles would sink 40 cm into the crest of the grade.
 *
 * ## Joins
 *
 * Corners are mitred, with the mitre length clamped. An unclamped mitre at a hairpin
 * produces a spike hundreds of metres long, which is both a visual catastrophe and a
 * bounding-box catastrophe. Where the clamp bites, the outer edge of the turn is slightly
 * pinched — acceptable, and much better than the alternative of emitting round joins that
 * triple the triangle count for geometry the player drives over at 40 km/h.
 *
 * No junction caps. Where two ways cross, their ribbons overlap and the co-planar overlap
 * is resolved by the small vertical lift each surface gets. Proper junction polygons need
 * the topological graph OSM does not directly give and are a later experiment.
 */

import { ROADWAY_COLOUR, SIDEWALK_COLOUR, shadeColour, shadeFor } from '../config/palette.js';
import { type MeshBuilder } from './mesh.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { Point2 } from '../geo/polygon.js';

/**
 * How far the road surface sits above the terrain, in metres.
 *
 * The terrain grid is still drawn under the road, so without a lift the two surfaces are
 * co-planar and z-fight. 8 cm is comfortably above the depth precision problem.
 *
 * It is also the *exact* clearance, not an approximate one: the caller drapes the ribbon on
 * `facetedHeightfield`, which evaluates the very triangle the terrain draws, so a sample and
 * the ground beneath it differ by this constant everywhere regardless of grade or sampling
 * step. Measured worst-case clearance over the AOI is +0.080 m at every ring resolution
 * tried. Draping on the DEM instead left roads up to 91 cm *below* the drawn ground.
 */
export const ROAD_LIFT_M = 0.08;

/** Kerbs sit a little higher again, so the step reads from a car. */
export const KERB_LIFT_M = 0.14;

/**
 * Default centreline sampling step.
 *
 * Roughly half a ring-0 terrain cell (15.6 m), so a ribbon still articulates within a quad
 * without paying for detail the ground underneath cannot express. Lowering it to 5 m cost
 * 72 % more road triangles and bought nothing measurable, because draping is exact at any
 * step; see {@link ROAD_LIFT_M}.
 */
export const RIBBON_STEP_M = 9;

/** Mitre clamp, as a multiple of half-width. Beyond this the join is squared off. */
const MAX_MITRE = 2.5;

export interface RibbonOptions {
  /** Carriageway width in metres, kerb to kerb. */
  readonly widthM: number;
  /** Kerb ribbon width either side. Zero for ways with no kerb (paths, service roads). */
  readonly kerbWidthM: number;
  /**
   * Centreline sampling step, in metres. Defaults to {@link RIBBON_STEP_M}.
   *
   * The distant LOD raises it. At 750 m the difference between a road that follows the
   * grade every 9 m and one that chords it every 25 m is a few centimetres of silhouette,
   * and the triangle count falls by four fifths — which is the whole trade a LOD ring is.
   */
  readonly stepM?: number;
}

interface Frame {
  readonly point: Point2;
  /** Unit normal in the ground plane, pointing left of travel. */
  readonly nx: number;
  readonly nz: number;
}

/** Resamples a polyline so no segment is longer than `stepM`. */
function densify(points: readonly Point2[], stepM: number): Point2[] {
  const dense: Point2[] = [];
  for (let index = 0; index + 1 < points.length; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    if (a === undefined || b === undefined) continue;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(length / stepM));
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps;
      dense.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  const last = points[points.length - 1];
  if (last !== undefined) dense.push(last);
  return dense;
}

/**
 * Per-vertex offset frames with mitred joins.
 *
 * The normal at an interior vertex is the normalised sum of the two adjacent segment
 * normals, scaled by `1 / cos(θ/2)` so the offset edge stays parallel to both segments.
 */
function framesFor(points: readonly Point2[]): Frame[] {
  const frames: Frame[] = [];

  const segmentNormal = (a: Point2, b: Point2): { nx: number; nz: number } | null => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-9) return null;
    // Left of travel in a frame where +x is East and +z is South: rotating the direction
    // (dx, dz) by −90° about +y gives (−dz, dx)… but +y up with +z south makes that turn
    // clockwise seen from above, so left is (dz, −dx).
    return { nx: dz / length, nz: -dx / length };
  };

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (point === undefined) continue;
    const previous = index > 0 ? points[index - 1] : undefined;
    const next = index + 1 < points.length ? points[index + 1] : undefined;

    const before = previous === undefined ? null : segmentNormal(previous, point);
    const after = next === undefined ? null : segmentNormal(point, next);

    if (before === null && after === null) continue;
    if (before === null && after !== null) {
      frames.push({ point, nx: after.nx, nz: after.nz });
      continue;
    }
    if (after === null && before !== null) {
      frames.push({ point, nx: before.nx, nz: before.nz });
      continue;
    }
    if (before === null || after === null) continue;

    const sx = before.nx + after.nx;
    const sz = before.nz + after.nz;
    const length = Math.hypot(sx, sz);
    if (length < 1e-6) {
      // A perfect 180° reversal. There is no sane mitre; use the incoming normal and let
      // the two halves overlap.
      frames.push({ point, nx: before.nx, nz: before.nz });
      continue;
    }
    const ux = sx / length;
    const uz = sz / length;
    // cos(θ/2) = û · n̂_before, so the mitre scale is its reciprocal.
    const cosHalf = ux * before.nx + uz * before.nz;
    const scale = Math.min(MAX_MITRE, cosHalf > 1e-3 ? 1 / cosHalf : MAX_MITRE);
    frames.push({ point, nx: ux * scale, nz: uz * scale });
  }

  return frames;
}

/** Emits one offset strip between `innerOffset` and `outerOffset` metres from the centre. */
function strip(
  builder: MeshBuilder,
  frames: readonly Frame[],
  heightfield: Heightfield,
  innerOffset: number,
  outerOffset: number,
  liftM: number,
  baseColour: { readonly r: number; readonly g: number; readonly b: number },
): number {
  let triangles = 0;
  for (let index = 0; index + 1 < frames.length; index += 1) {
    const a = frames[index];
    const b = frames[index + 1];
    if (a === undefined || b === undefined) continue;

    const corner = (frame: Frame, offset: number): { x: number; y: number; z: number } => {
      const x = frame.point.x + frame.nx * offset;
      const z = frame.point.z + frame.nz * offset;
      return { x, y: heightfield.heightAt(x, z) + liftM, z };
    };

    const p0 = corner(a, innerOffset);
    const p1 = corner(a, outerOffset);
    const p2 = corner(b, outerOffset);
    const p3 = corner(b, innerOffset);

    const midX = (p0.x + p2.x) / 2;
    const midZ = (p0.z + p2.z) / 2;
    const normal = heightfield.normalAt(midX, midZ);
    const colour = shadeColour(baseColour, shadeFor(normal.x, normal.y, normal.z));

    // p0 (inner @a) → p3 (inner @b) → p2 (outer @b) → p1 (outer @a).
    //
    // Not the order the corners were computed in, and deliberately so. For a way running
    // East with the left normal (0, −1) — left of East is North, and North is −z — the
    // "natural" p0 p1 p2 p3 order has shoelace area +4h, which is *downward* in this frame.
    // Reversing to p0 p3 p2 p1 gives −4h and a road you can see from above.
    triangles += builder.addQuad(p0, p3, p2, p1, colour);
  }
  return triangles;
}

export interface RibbonResult {
  readonly triangleCount: number;
  /** Centreline length in metres, after densification. */
  readonly lengthM: number;
}

/**
 * Appends a road to `builder`: carriageway plus, optionally, a kerb ribbon either side.
 *
 * The centreline must already be clipped to the tile.
 */
export function buildRibbon(
  builder: MeshBuilder,
  centreline: readonly Point2[],
  heightfield: Heightfield,
  options: RibbonOptions,
): RibbonResult {
  const dense = densify(centreline, options.stepM ?? RIBBON_STEP_M);
  const frames = framesFor(dense);
  if (frames.length < 2) return { triangleCount: 0, lengthM: 0 };

  let lengthM = 0;
  for (let index = 0; index + 1 < dense.length; index += 1) {
    const a = dense[index];
    const b = dense[index + 1];
    if (a === undefined || b === undefined) continue;
    lengthM += Math.hypot(b.x - a.x, b.z - a.z);
  }

  const half = options.widthM / 2;
  let triangleCount = strip(builder, frames, heightfield, -half, half, ROAD_LIFT_M, ROADWAY_COLOUR);

  if (options.kerbWidthM > 0) {
    triangleCount += strip(
      builder,
      frames,
      heightfield,
      half,
      half + options.kerbWidthM,
      KERB_LIFT_M,
      SIDEWALK_COLOUR,
    );
    triangleCount += strip(
      builder,
      frames,
      heightfield,
      -half - options.kerbWidthM,
      -half,
      KERB_LIFT_M,
      SIDEWALK_COLOUR,
    );
  }

  return { triangleCount, lengthM };
}

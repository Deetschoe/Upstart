/**
 * The ground, as a single function of local-frame `(x, z)`.
 *
 * Everything that touches the terrain — terrain vertices, road ribbons, building bases —
 * asks *this* object for its height, and never the DEM directly. That is the whole point.
 * If road vertices were draped by sampling the raster while terrain vertices came from a
 * 10 m mesh, the road would float above the mesh in the middle of every cell and sink into
 * it near the corners, and the fix would be an epsilon nobody could justify.
 *
 * The lattice also fixes the tile-seam problem for free: it is anchored to the local
 * origin, not to a tile, so two adjacent tiles evaluating the same boundary point get the
 * same number by construction rather than by luck.
 *
 * ## Vertical datum
 *
 * 3DEP publishes bare-earth elevation in metres above **NAVD88**, an orthometric datum,
 * while `LocalPosition.y` is documented as metres up from the origin's *ellipsoid* height.
 * Those differ by the geoid separation, about −32.3 m across San Francisco. The bake takes
 * NAVD88 metres as local `y`, so `y = 0` is mean sea level — which is the useful zero for
 * a city on a bay, and which matters because `SF_LOCAL_ORIGIN` already declares City Hall
 * at `ellipsoidHeightM: 0` when its true ellipsoid height is about −17 m. The vertical
 * origin is a fiat either way; this choice makes the number mean something.
 *
 * The one real approximation that introduces is in the tangent-plane curvature term, which
 * is evaluated against a surface offset by the geoid separation. Over the 1.6 km from City
 * Hall to the Mission that is an error of roughly `32 × 1600 / 6371000 ≈ 8 mm`.
 */

import { geodeticToLocal, localToGeodetic } from '@grandfun/shared';
import { SourceDataError } from '../core/errors.js';
import type { TileFootprint } from '@grandfun/shared';
import type { GeoRaster } from './geotiff.js';

/**
 * Lattice spacing in metres.
 *
 * 5 m divides both terrain LOD spacings (10 m at ring 0, 25 m at ring 1), so every terrain
 * vertex lands exactly on a lattice node and its height is a stored value rather than an
 * interpolation of one. Two-metre DEM pixels average two-to-one into it, which is the
 * right direction: the source is finer than the consumer.
 */
export const LATTICE_CELL_M = 5;

/**
 * How far outside the raster a sample may fall before it is an error, in pixels.
 *
 * The fetch footprint and the DEM request describe the same rectangle, so the lattice's
 * outermost nodes land *exactly* on the raster's outer edge — and "exactly" survives
 * neither the export server's grid snapping nor a round trip through `localToGeodetic`.
 * Measured on the pinned 3DEP raster, eleven east-edge nodes overshoot by 1.0e-3 px, which
 * is two millimetres. A zero-tolerance guard turns that into a hard failure and sends you
 * looking for a coverage problem that does not exist.
 *
 * Half a pixel is one metre at 3DEP's two-metre posting. Within it the sample is clamped to
 * the edge pixel, which is what the sampler already does across the outer half-pixel — the
 * region between the outermost pixel centres and the raster's edge, where there is nothing
 * to interpolate against either. So this widens an existing behaviour by a metre rather
 * than inventing a new one. A DEM that genuinely misses the area of interest misses it by
 * tens of metres, and the error below reports the distance so the two are never confused.
 */
const EDGE_TOLERANCE_PX = 0.5;

/**
 * Metres per degree of latitude, for turning a pixel overshoot into a number a human can
 * act on. Approximate on purpose: it appears only inside an error message, where the
 * difference between "two millimetres" and "a hundred and twenty metres" is the whole
 * point and a half-percent is noise.
 */
const METRES_PER_DEGREE_LATITUDE = 111_320;

/**
 * How far a lattice node may sit from the median of its eight neighbours before it is
 * treated as a hole in the DEM rather than as terrain, in metres.
 *
 * 3DEP's bare-earth product is built by classifying LiDAR returns as ground or not-ground
 * and interpolating across the gaps. Where the classifier removes something large and solid
 * — a bridge deck, a covered loading dock, a freeway on-ramp — the interpolator sometimes
 * fills the hole from the wrong side and leaves a pit a few metres deep and a couple of
 * cells across. Over this AOI there are two, the deeper at local `(-55, 1605)`: about 10.4 m
 * of ground all around dropping to 5.9 m and recovering within one 5 m cell.
 *
 * That is not a cosmetic problem, because a road centreline runs directly over it. The
 * ribbon samples the heightfield densely enough to follow the pit down while the terrain
 * mesh, whose quads are 15.6 m, spans straight across it — so a 9 m length of carriageway
 * disappears under the ground. Measured before this filter, the worst road-to-terrain
 * clearance in the AOI was **−4.27 m**, and it was −4.50 m at the finer terrain resolution
 * the first bake used, so it is the data and not the tessellation.
 *
 * Fixing it here rather than in the road draping is deliberate: everything that needs
 * ground — terrain, ribbons, building bases — reads this one object, so a correction made
 * here keeps them all consistent, whereas smoothing only the road would trade a road under
 * the terrain for a road floating over a pit still visible beside it.
 *
 * 1.5 m is chosen from the measured distribution rather than by feel. Across 32,761 interior
 * nodes, 1.16 % deviate by more than 0.5 m, 0.19 % by more than 1 m, and only 0.05 % — 16
 * nodes — by more than 1.5 m. Real San Francisco terrain has nothing that steps 1.5 m
 * against all eight of its neighbours within 5 m and steps back again; retaining walls and
 * cut slopes are linear and move the neighbours with them, which is exactly what a median
 * preserves and a mean would not.
 */
const DESPIKE_THRESHOLD_M = 1.5;

export interface Heightfield {
  /** Local-frame elevation in metres at a ground position. Bilinear between nodes. */
  heightAt(x: number, z: number): number;
  /** Unit surface normal from central differences on the lattice. */
  normalAt(x: number, z: number): { readonly x: number; readonly y: number; readonly z: number };
  readonly minHeightM: number;
  readonly maxHeightM: number;
  readonly nodeCount: number;
  /** Nodes replaced by {@link DESPIKE_THRESHOLD_M}. Reported, never silently swallowed. */
  readonly despikedNodeCount: number;
}

function sampleRasterBilinear(
  raster: GeoRaster,
  longitudeDeg: number,
  latitudeDeg: number,
  sourceId: string,
): number {
  // Continuous pixel coordinates, where integer values sit at pixel centres.
  const column = (longitudeDeg - raster.westLongitudeDeg) / raster.pixelWidthDeg - 0.5;
  const row = (raster.northLatitudeDeg - latitudeDeg) / raster.pixelHeightDeg - 0.5;

  // Distance outside the raster's outer edge, in pixels; negative or zero means inside.
  const outsidePx = Math.max(
    -0.5 - column,
    -0.5 - row,
    column - (raster.width - 0.5),
    row - (raster.height - 0.5),
  );

  if (outsidePx > EDGE_TOLERANCE_PX) {
    const metres = outsidePx * raster.pixelHeightDeg * METRES_PER_DEGREE_LATITUDE;
    throw new SourceDataError(
      sourceId,
      `sample(${longitudeDeg.toFixed(7)}, ${latitudeDeg.toFixed(7)})`,
      `position lies about ${metres.toFixed(2)} m outside the elevation raster; the DEM ` +
        'does not cover the area of interest. Widen AOI_FETCH_PAD_M and re-fetch.',
    );
  }

  const column0 = Math.max(0, Math.min(raster.width - 1, Math.floor(column)));
  const row0 = Math.max(0, Math.min(raster.height - 1, Math.floor(row)));
  const column1 = Math.min(raster.width - 1, column0 + 1);
  const row1 = Math.min(raster.height - 1, row0 + 1);
  const fx = Math.max(0, Math.min(1, column - column0));
  const fz = Math.max(0, Math.min(1, row - row0));

  const read = (x: number, y: number): number => {
    const value = raster.values[y * raster.width + x] ?? Number.NaN;
    if (!Number.isFinite(value) || (raster.noData !== null && value === raster.noData)) {
      throw new SourceDataError(
        sourceId,
        `pixel(${String(x)}, ${String(y)})`,
        'elevation sample is nodata; the DEM has a hole over the area of interest',
      );
    }
    return value;
  };

  const top = read(column0, row0) * (1 - fx) + read(column1, row0) * fx;
  const bottom = read(column0, row1) * (1 - fx) + read(column1, row1) * fx;
  return top * (1 - fz) + bottom * fz;
}

/** Median of eight neighbour heights. Sorting eight numbers is not worth a selection net. */
function medianOfEight(values: Float64Array): number {
  values.sort();
  return ((values[3] ?? 0) + (values[4] ?? 0)) / 2;
}

/**
 * Replaces nodes that disagree with all eight of their neighbours by more than
 * {@link DESPIKE_THRESHOLD_M}. Returns how many were replaced.
 *
 * Reads neighbours from an untouched copy, so the result does not depend on the order nodes
 * are visited in and a cluster of bad nodes cannot propagate its correction outward as the
 * pass sweeps. That matters twice over: the pits in this AOI *are* clusters two and three
 * nodes across, and the bake has to be reproducible byte for byte.
 *
 * Edge nodes are left alone. They have fewer than eight neighbours, so the median is a
 * weaker statistic exactly where the lattice already overhangs the area of interest, and a
 * false positive there would tilt the ground at the boundary between two bakes.
 */
function despike(heights: Float32Array, columns: number, rows: number): number {
  if (columns < 3 || rows < 3) return 0;
  const original = Float32Array.from(heights);
  const ring = new Float64Array(8);
  let replaced = 0;

  for (let row = 1; row < rows - 1; row += 1) {
    for (let column = 1; column < columns - 1; column += 1) {
      let slot = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          ring[slot] = original[(row + dr) * columns + (column + dc)] ?? 0;
          slot += 1;
        }
      }
      const index = row * columns + column;
      const median = medianOfEight(ring);
      if (Math.abs((original[index] ?? 0) - median) > DESPIKE_THRESHOLD_M) {
        heights[index] = median;
        replaced += 1;
      }
    }
  }

  return replaced;
}

/**
 * Resamples the DEM onto the local-frame lattice.
 *
 * `footprint` is the *fetch* footprint, not the tile block: the terrain normal at the edge
 * of the last tile needs neighbours beyond it, and a building whose centroid is just
 * inside the block still has corners outside.
 */
export function buildHeightfield(
  raster: GeoRaster,
  footprint: TileFootprint,
  sourceId: string,
): Heightfield {
  const originX = Math.floor(footprint.minX / LATTICE_CELL_M) * LATTICE_CELL_M;
  const originZ = Math.floor(footprint.minZ / LATTICE_CELL_M) * LATTICE_CELL_M;
  const columns = Math.ceil((footprint.maxX - originX) / LATTICE_CELL_M) + 1;
  const rows = Math.ceil((footprint.maxZ - originZ) / LATTICE_CELL_M) + 1;

  const heights = new Float32Array(columns * rows);
  let minHeightM = Number.POSITIVE_INFINITY;
  let maxHeightM = Number.NEGATIVE_INFINITY;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = originX + column * LATTICE_CELL_M;
      const z = originZ + row * LATTICE_CELL_M;
      const geodetic = localToGeodetic({ x, y: 0, z });
      const elevation = sampleRasterBilinear(
        raster,
        geodetic.longitudeDeg,
        geodetic.latitudeDeg,
        sourceId,
      );
      // Round-tripping through `geodeticToLocal` with the sampled elevation is what folds
      // the tangent-plane curvature term into `y`. Skipping it would leave the terrain
      // 20 cm high at the far edge of a 1.5 km ring — small, but it is the same term the
      // engine's own coordinate code applies, and disagreeing with it is how a pipeline
      // and a runtime end up with two subtly different notions of "ground".
      const local = geodeticToLocal({
        latitudeDeg: geodetic.latitudeDeg,
        longitudeDeg: geodetic.longitudeDeg,
        ellipsoidHeightM: elevation,
      });
      heights[row * columns + column] = local.y;
    }
  }

  const despikedNodeCount = despike(heights, columns, rows);

  for (const height of heights) {
    if (height < minHeightM) minHeightM = height;
    if (height > maxHeightM) maxHeightM = height;
  }

  function nodeAt(column: number, row: number): number {
    const clampedColumn = Math.max(0, Math.min(columns - 1, column));
    const clampedRow = Math.max(0, Math.min(rows - 1, row));
    return heights[clampedRow * columns + clampedColumn] ?? 0;
  }

  function heightAt(x: number, z: number): number {
    const gx = (x - originX) / LATTICE_CELL_M;
    const gz = (z - originZ) / LATTICE_CELL_M;
    const column0 = Math.floor(gx);
    const row0 = Math.floor(gz);
    const fx = gx - column0;
    const fz = gz - row0;
    const top = nodeAt(column0, row0) * (1 - fx) + nodeAt(column0 + 1, row0) * fx;
    const bottom = nodeAt(column0, row0 + 1) * (1 - fx) + nodeAt(column0 + 1, row0 + 1) * fx;
    return top * (1 - fz) + bottom * fz;
  }

  function normalAt(x: number, z: number): { x: number; y: number; z: number } {
    const step = LATTICE_CELL_M;
    const dhdx = (heightAt(x + step, z) - heightAt(x - step, z)) / (2 * step);
    const dhdz = (heightAt(x, z + step) - heightAt(x, z - step)) / (2 * step);
    // Surface (x, h(x,z), z) has tangents (1, dhdx, 0) and (0, dhdz, 1); their cross
    // product, normalised, is (−dhdx, 1, −dhdz).
    const length = Math.hypot(dhdx, 1, dhdz);
    return { x: -dhdx / length, y: 1 / length, z: -dhdz / length };
  }

  return {
    heightAt,
    normalAt,
    minHeightM,
    maxHeightM,
    nodeCount: columns * rows,
    despikedNodeCount,
  };
}

/**
 * The terrain grid for one tile.
 *
 * A regular lattice of quads over the tile's 250 m footprint, draped on the heightfield.
 * Two things make it seamless with its neighbours:
 *
 *  - The grid is anchored to the tile footprint, whose corners are exact multiples of
 *    250 m, and the cell counts divide 250 exactly (25 cells → 10 m, 10 cells → 25 m). So
 *    the boundary vertices of two adjacent tiles at the same LOD are the *same positions*.
 *  - Heights come from `Heightfield`, which is anchored to the local origin rather than to
 *    any tile, so those shared positions also get the same height.
 *
 * Ring 0 and ring 1 use different spacings, which means a ring-0 tile beside a ring-1 tile
 * has a real T-junction crack at their shared edge. That is a known limitation of uniform
 * grids and it is listed in the report rather than hidden: closing it needs skirts or a
 * stitched transition strip, and skirts are the cheaper experiment.
 */

import { GROUND_COLOUR, shadeColour, shadeFor } from '../config/palette.js';
import { type MeshBuilder } from './mesh.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { TileFootprint } from '@grandfun/shared';

export interface TerrainResult {
  readonly triangleCount: number;
  readonly minHeightM: number;
  readonly maxHeightM: number;
}

/**
 * The terrain grid's surface, as a `Heightfield`, so roads can be draped on the ground that
 * is actually drawn instead of on the ground the DEM describes.
 *
 * Those are not the same surface, and the gap between them is where roads sink. `heightAt`
 * is a continuous function of the real terrain; a terrain quad is a flat chord across
 * 15.6 m of it. Over a dip the chord passes *above* the surface, so a ribbon draped on
 * `heightAt` and lifted 8 cm still ends up beneath the ground it is supposed to lie on.
 * Measured over this AOI, that reached 91 cm at ring 0 — a car-sized error, and one that
 * gets worse as the terrain gets cheaper, which is the wrong way round.
 *
 * Draping on the facets instead makes the clearance exactly `ROAD_LIFT_M` everywhere by
 * construction, for no extra triangles and no change to the terrain. The cost is that a
 * road is now baked against a specific tessellation, so ring 0 and ring 1 drape differently
 * — which is correct, since each ring draws a different terrain and each is baked separately.
 *
 * `normalAt` deliberately delegates to the underlying field rather than reporting the facet
 * normal. Shading wants the slope of the hill, not the slope of the triangle; see the note
 * on `buildTerrain`.
 */
export function facetedHeightfield(
  base: Heightfield,
  footprint: TileFootprint,
  cells: number,
): Heightfield {
  const spanX = (footprint.maxX - footprint.minX) / cells;
  const spanZ = (footprint.maxZ - footprint.minZ) / cells;

  function heightAt(x: number, z: number): number {
    // Clamped, so the ribbon's half-width overhang past the tile edge extends the boundary
    // cell's plane rather than falling off the grid. The overhang is a few metres and is
    // clipped away in the tile it belongs to, so the tiny disagreement across the seam is
    // never both visible and drawn.
    const column = Math.min(cells - 1, Math.max(0, Math.floor((x - footprint.minX) / spanX)));
    const row = Math.min(cells - 1, Math.max(0, Math.floor((z - footprint.minZ) / spanZ)));
    const x0 = footprint.minX + column * spanX;
    const z0 = footprint.minZ + row * spanZ;
    const y00 = base.heightAt(x0, z0);
    const y10 = base.heightAt(x0 + spanX, z0);
    const y11 = base.heightAt(x0 + spanX, z0 + spanZ);
    const y01 = base.heightAt(x0, z0 + spanZ);

    const u = (x - x0) / spanX;
    const v = (z - z0) / spanZ;

    // `buildTerrain` emits the quad as A(x0,z0) → D(x0,z1) → C(x1,z1) → B(x1,z0), which
    // `addQuad` fans into A,D,C and A,C,B. The shared edge is the A–C diagonal, u === v.
    // Each half is a plane through three corners; evaluate the one this point lands in.
    return v > u
      ? y00 + (y01 - y00) * v + (y11 - y01) * u // triangle A, D, C
      : y00 + (y10 - y00) * u + (y11 - y10) * v; // triangle A, C, B
  }

  return {
    heightAt,
    normalAt: (x, z) => base.normalAt(x, z),
    minHeightM: base.minHeightM,
    maxHeightM: base.maxHeightM,
    nodeCount: (cells + 1) * (cells + 1),
    despikedNodeCount: base.despikedNodeCount,
  };
}

/**
 * Appends the tile's terrain to `builder`.
 *
 * `cells` is the number of quads per side. Colour is a single ground tone shaded by the
 * true surface normal at the face centre, not by the face's own geometric normal: the
 * geometric normal of a 10 m triangle on a 3% grade is nearly vertical everywhere and
 * shades the hill flat, while the heightfield normal shows the slope.
 */
export function buildTerrain(
  builder: MeshBuilder,
  footprint: TileFootprint,
  heightfield: Heightfield,
  cells: number,
): TerrainResult {
  const spanX = (footprint.maxX - footprint.minX) / cells;
  const spanZ = (footprint.maxZ - footprint.minZ) / cells;

  let triangleCount = 0;
  let minHeightM = Number.POSITIVE_INFINITY;
  let maxHeightM = Number.NEGATIVE_INFINITY;

  for (let row = 0; row < cells; row += 1) {
    for (let column = 0; column < cells; column += 1) {
      const x0 = footprint.minX + column * spanX;
      const x1 = footprint.minX + (column + 1) * spanX;
      const z0 = footprint.minZ + row * spanZ;
      const z1 = footprint.minZ + (row + 1) * spanZ;

      const y00 = heightfield.heightAt(x0, z0);
      const y10 = heightfield.heightAt(x1, z0);
      const y11 = heightfield.heightAt(x1, z1);
      const y01 = heightfield.heightAt(x0, z1);

      for (const y of [y00, y10, y11, y01]) {
        if (y < minHeightM) minHeightM = y;
        if (y > maxHeightM) maxHeightM = y;
      }

      const normal = heightfield.normalAt((x0 + x1) / 2, (z0 + z1) / 2);
      const colour = shadeColour(GROUND_COLOUR, shadeFor(normal.x, normal.y, normal.z));

      // Order A → D → C → B, which is negative shoelace area in (x, z) and therefore
      // upward-facing in a frame where +z is South. See geo/polygon.ts.
      triangleCount += builder.addQuad(
        { x: x0, y: y00, z: z0 },
        { x: x0, y: y01, z: z1 },
        { x: x1, y: y11, z: z1 },
        { x: x1, y: y10, z: z0 },
        colour,
      );
    }
  }

  return { triangleCount, minHeightM, maxHeightM };
}

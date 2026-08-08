/**
 * The area of interest: nine tiles around 16th and Valencia.
 *
 * ROADMAP.md asks Phase 1 to start with "one block of the Mission", and the pipeline brief
 * narrows that to a single playable test area rather than San Francisco. Nine tiles is the
 * smallest thing that is actually a *test* of the streamer: one tile proves nothing about
 * tile seams, neighbour lookup, or whether a road that leaves a tile arrives in the next
 * one at the same height.
 *
 * Everything downstream derives from the constants here. There is no second place where a
 * bounding box is written down, because two bounding boxes eventually disagree and the
 * symptom is a strip of missing buildings nobody can explain.
 */

import {
  TILE_SIZE_M,
  geodeticToLocal,
  localToGeodetic,
  tileCoordFromLocal,
} from '@grandfun/shared';
import type { TileCoord, TileFootprint } from '@grandfun/shared';
import { roundTo } from '../core/num.js';

/**
 * The intersection the test area is centred on, from the OpenStreetMap junction node.
 *
 * This is the only geodetic literal in the pipeline that is not read from a dataset, and
 * it never reaches an output file — it exists to pick a tile, and the tile is what ships.
 */
export const AOI_CENTRE = Object.freeze({
  latitudeDeg: 37.765121,
  longitudeDeg: -122.421913,
  ellipsoidHeightM: 0,
});

/** How many tiles either side of the centre tile. 1 gives a 3 × 3 block, 750 m square. */
export const AOI_TILE_RADIUS = 1;

/**
 * Metres of upstream data fetched beyond the tile block.
 *
 * Buildings are assigned whole to the tile containing their centroid, so a building
 * centred just inside the edge still needs its far wall; road ribbons are clipped at the
 * tile boundary but their half-width spills outward; and the terrain sampler needs valid
 * elevation slightly past the last vertex to compute an edge normal. 80 m covers all three
 * with room to spare and costs a few hundred kilobytes.
 */
export const AOI_FETCH_PAD_M = 80;

export interface GeodeticBounds {
  readonly minLatitudeDeg: number;
  readonly maxLatitudeDeg: number;
  readonly minLongitudeDeg: number;
  readonly maxLongitudeDeg: number;
}

export interface AreaOfInterest {
  readonly name: string;
  readonly centreTile: TileCoord;
  /** Every tile in the block, in ascending (x, z) order. Bake order is this order. */
  readonly tiles: readonly TileCoord[];
  /** The union of the tile footprints, in the local ENU frame. */
  readonly footprint: TileFootprint;
  /** `footprint` grown by {@link AOI_FETCH_PAD_M}. What the downloaders ask upstream for. */
  readonly fetchFootprint: TileFootprint;
  /** `fetchFootprint` expressed geodetically, for datasets that only speak lat/lon. */
  readonly fetchBounds: GeodeticBounds;
}

function footprintOfTiles(tiles: readonly TileCoord[]): TileFootprint {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const tile of tiles) {
    minX = Math.min(minX, tile.x * TILE_SIZE_M);
    maxX = Math.max(maxX, (tile.x + 1) * TILE_SIZE_M);
    minZ = Math.min(minZ, tile.z * TILE_SIZE_M);
    maxZ = Math.max(maxZ, (tile.z + 1) * TILE_SIZE_M);
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * The geodetic box that contains a local-frame rectangle.
 *
 * All four corners are converted and the extremes taken, rather than converting two: the
 * local frame is a tangent plane, so a line of constant local `z` is not a line of
 * constant latitude, and using two corners loses a few metres at the edges. At this scale
 * that is a couple of buildings, which is precisely the kind of quiet omission that gets
 * blamed on the renderer.
 *
 * The result is rounded to 7 decimals — about 11 mm — so the request URL, and therefore
 * the cache key, is identical on every machine regardless of the last bit of a double.
 */
export function geodeticBoundsOf(footprint: TileFootprint): GeodeticBounds {
  const corners = [
    { x: footprint.minX, y: 0, z: footprint.minZ },
    { x: footprint.maxX, y: 0, z: footprint.minZ },
    { x: footprint.minX, y: 0, z: footprint.maxZ },
    { x: footprint.maxX, y: 0, z: footprint.maxZ },
  ].map((position) => localToGeodetic(position));

  const latitudes = corners.map((corner) => corner.latitudeDeg);
  const longitudes = corners.map((corner) => corner.longitudeDeg);
  return {
    minLatitudeDeg: roundTo(Math.min(...latitudes), 7),
    maxLatitudeDeg: roundTo(Math.max(...latitudes), 7),
    minLongitudeDeg: roundTo(Math.min(...longitudes), 7),
    maxLongitudeDeg: roundTo(Math.max(...longitudes), 7),
  };
}

function buildAoi(): AreaOfInterest {
  const centreTile = tileCoordFromLocal(geodeticToLocal(AOI_CENTRE));
  const tiles: TileCoord[] = [];
  for (let x = centreTile.x - AOI_TILE_RADIUS; x <= centreTile.x + AOI_TILE_RADIUS; x += 1) {
    for (let z = centreTile.z - AOI_TILE_RADIUS; z <= centreTile.z + AOI_TILE_RADIUS; z += 1) {
      tiles.push({ x, z });
    }
  }

  const footprint = footprintOfTiles(tiles);
  const fetchFootprint: TileFootprint = {
    minX: footprint.minX - AOI_FETCH_PAD_M,
    maxX: footprint.maxX + AOI_FETCH_PAD_M,
    minZ: footprint.minZ - AOI_FETCH_PAD_M,
    maxZ: footprint.maxZ + AOI_FETCH_PAD_M,
  };

  return Object.freeze({
    name: 'mission16th',
    centreTile,
    tiles: Object.freeze(tiles),
    footprint,
    fetchFootprint,
    fetchBounds: geodeticBoundsOf(fetchFootprint),
  });
}

/** The single area this pipeline bakes. Computed once; every stage reads it. */
export const AOI: AreaOfInterest = buildAoi();

/** Whether a local-frame point is inside the tile block (half-open, matching the grid). */
export function isInsideAoi(x: number, z: number): boolean {
  return (
    x >= AOI.footprint.minX &&
    x < AOI.footprint.maxX &&
    z >= AOI.footprint.minZ &&
    z < AOI.footprint.maxZ
  );
}

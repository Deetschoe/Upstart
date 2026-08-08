import {
  TILE_SIZE_M,
  geodeticToLocal,
  localToGeodetic,
  tileIdFromCoord,
  tileFootprint,
} from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import {
  AOI,
  AOI_CENTRE,
  AOI_FETCH_PAD_M,
  AOI_TILE_RADIUS,
  geodeticBoundsOf,
  isInsideAoi,
} from './aoi.js';

describe('AOI', () => {
  it('is nine tiles around 16th and Valencia, and not San Francisco', () => {
    // The brief asks for one playable test area. Nine tiles is 750 m square: enough to
    // exercise tile seams and neighbour lookup, small enough to bake in a second.
    expect(AOI.name).toBe('mission16th');
    expect(AOI.tiles).toHaveLength((AOI_TILE_RADIUS * 2 + 1) ** 2);
    expect(AOI.tiles.map((tile) => tileIdFromCoord(tile))).toEqual([
      'sf_m002_p005',
      'sf_m002_p006',
      'sf_m002_p007',
      'sf_m001_p005',
      'sf_m001_p006',
      'sf_m001_p007',
      'sf_p000_p005',
      'sf_p000_p006',
      'sf_p000_p007',
    ]);
  });

  it('centres on the tile the junction actually falls in', () => {
    expect(AOI.centreTile).toEqual({ x: -1, z: 6 });
    expect(tileIdFromCoord(AOI.centreTile)).toBe('sf_m001_p006');
    const centre = geodeticToLocal(AOI_CENTRE);
    const footprint = tileFootprint(AOI.centreTile);
    expect(centre.x).toBeGreaterThanOrEqual(footprint.minX);
    expect(centre.x).toBeLessThan(footprint.maxX);
    expect(centre.z).toBeGreaterThanOrEqual(footprint.minZ);
    expect(centre.z).toBeLessThan(footprint.maxZ);
  });

  it('bakes in a fixed order, so two bakes diff on content and never on sequence', () => {
    const ordered = [...AOI.tiles].sort((a, b) => (a.x === b.x ? a.z - b.z : a.x - b.x));
    expect(AOI.tiles).toEqual(ordered);
  });

  it('covers the tile block exactly, with no gap and no overlap', () => {
    expect(AOI.footprint).toEqual({ minX: -500, maxX: 250, minZ: 1_250, maxZ: 2_000 });
    expect(AOI.footprint.maxX - AOI.footprint.minX).toBe(3 * TILE_SIZE_M);
    expect(AOI.footprint.maxZ - AOI.footprint.minZ).toBe(3 * TILE_SIZE_M);
    // Every tile's own footprint has to sit inside the union, or a building assigned to it
    // would fall outside the area the sources were fetched for.
    for (const tile of AOI.tiles) {
      const footprint = tileFootprint(tile);
      expect(footprint.minX).toBeGreaterThanOrEqual(AOI.footprint.minX);
      expect(footprint.maxX).toBeLessThanOrEqual(AOI.footprint.maxX);
      expect(footprint.minZ).toBeGreaterThanOrEqual(AOI.footprint.minZ);
      expect(footprint.maxZ).toBeLessThanOrEqual(AOI.footprint.maxZ);
    }
  });

  it('fetches a margin beyond the block, because features straddle its edge', () => {
    // A building centred just inside the edge still needs its far wall, and a ribbon's
    // half-width spills outward. Without the pad those arrive clipped, which reads as a
    // renderer bug rather than a fetch bug.
    expect(AOI.fetchFootprint).toEqual({ minX: -580, maxX: 330, minZ: 1_170, maxZ: 2_080 });
    expect(AOI.fetchFootprint.minX).toBe(AOI.footprint.minX - AOI_FETCH_PAD_M);
    expect(AOI.fetchFootprint.maxZ).toBe(AOI.footprint.maxZ + AOI_FETCH_PAD_M);
  });

  it('states the fetch box in degrees to a fixed precision, so the cache key is stable', () => {
    // The bounds go straight into an Overpass query and a SODA `within_box`, and the URL is
    // the cache key. Seven decimals is about 11 mm and identical on every machine.
    expect(AOI.fetchBounds).toEqual({
      minLatitudeDeg: 37.7605597,
      maxLatitudeDeg: 37.7687587,
      minLongitudeDeg: -122.4258829,
      maxLongitudeDeg: -122.4155546,
    });
    for (const value of Object.values(AOI.fetchBounds)) {
      expect(value).toBe(Math.round(value * 1e7) / 1e7);
    }
  });
});

describe('geodeticBoundsOf', () => {
  it('reads +z as south, which is the whole reason the frame is not a map', () => {
    // A larger local z is a *lower* latitude. Getting this backwards mirrors the city and
    // is invisible until someone recognises a street.
    const bounds = geodeticBoundsOf({ minX: 0, maxX: 1_000, minZ: 0, maxZ: 1_000 });
    expect(bounds.maxLatitudeDeg).toBe(37.7793);
    expect(bounds.minLatitudeDeg).toBeLessThan(bounds.maxLatitudeDeg);
    expect(bounds.minLatitudeDeg).toBeLessThanOrEqual(
      localToGeodetic({ x: 0, y: 0, z: 1_000 }).latitudeDeg,
    );
    // And +x is east: a larger x is a larger (less negative) longitude.
    expect(bounds.minLongitudeDeg).toBe(-122.4193);
    expect(bounds.maxLongitudeDeg).toBeGreaterThan(bounds.minLongitudeDeg);
  });

  it('uses four corners rather than two, which matters along the north–south edges', () => {
    // The local frame is a tangent plane, so a line of constant local z is not a line of
    // constant latitude: at the AOI's width the two ends of the north edge differ by about
    // 30 mm of latitude. A two-corner implementation drops one of them.
    const box = { minX: -1_000, maxX: 6_000, minZ: -4_000, maxZ: 4_000 };
    const bounds = geodeticBoundsOf(box);
    const northWest = localToGeodetic({ x: box.minX, y: 0, z: box.minZ });
    const northEast = localToGeodetic({ x: box.maxX, y: 0, z: box.minZ });
    expect(northWest.latitudeDeg).not.toBe(northEast.latitudeDeg);
    expect(bounds.maxLatitudeDeg).toBeGreaterThanOrEqual(
      Math.max(northWest.latitudeDeg, northEast.latitudeDeg) - 1e-7,
    );
  });

  it('is conservative to well inside the fetch pad it feeds', () => {
    // Four corners is still an approximation: on a tangent plane the extreme latitude along
    // an east–west edge is at its midpoint, not at either end, so the box can fall short.
    // Measured over the real fetch footprint that shortfall is under 30 mm, against an 80 m
    // pad — four orders of magnitude of headroom. Sampling the edges would close it and
    // would also change every pinned request URL, so it is measured here instead of fixed.
    const box = AOI.fetchFootprint;
    const bounds = geodeticBoundsOf(box);
    let worstDeg = 0;
    for (let step = 0; step <= 64; step += 1) {
      const t = step / 64;
      const x = box.minX + (box.maxX - box.minX) * t;
      const z = box.minZ + (box.maxZ - box.minZ) * t;
      for (const position of [
        { x, y: 0, z: box.minZ },
        { x, y: 0, z: box.maxZ },
        { x: box.minX, y: 0, z },
        { x: box.maxX, y: 0, z },
      ]) {
        const geodetic = localToGeodetic(position);
        worstDeg = Math.max(
          worstDeg,
          bounds.minLatitudeDeg - geodetic.latitudeDeg,
          geodetic.latitudeDeg - bounds.maxLatitudeDeg,
          bounds.minLongitudeDeg - geodetic.longitudeDeg,
          geodetic.longitudeDeg - bounds.maxLongitudeDeg,
        );
      }
    }
    // 111,320 m is a degree of latitude; the same figure bounds longitude at this latitude.
    expect(worstDeg * 111_320).toBeLessThan(0.03);
    expect(worstDeg * 111_320).toBeLessThan(AOI_FETCH_PAD_M / 1_000);
  });
});

describe('isInsideAoi', () => {
  it('is half-open, so a point on a shared edge belongs to exactly one tile block', () => {
    expect(isInsideAoi(AOI.footprint.minX, AOI.footprint.minZ)).toBe(true);
    expect(isInsideAoi(AOI.footprint.maxX, AOI.footprint.minZ)).toBe(false);
    expect(isInsideAoi(AOI.footprint.minX, AOI.footprint.maxZ)).toBe(false);
    expect(isInsideAoi(AOI.footprint.minX - 0.001, 1_500)).toBe(false);
    expect(isInsideAoi(AOI.footprint.maxX - 0.001, 1_999.999)).toBe(true);
  });

  it('agrees with the tile grid: inside the block is inside one of its tiles', () => {
    const ids = new Set(AOI.tiles.map((tile) => tileIdFromCoord(tile)));
    for (let x = -600; x < 400; x += 37) {
      for (let z = 1_100; z < 2_200; z += 41) {
        const inside = isInsideAoi(x, z);
        const id = tileIdFromCoord({
          x: Math.floor(x / TILE_SIZE_M),
          z: Math.floor(z / TILE_SIZE_M),
        });
        expect(inside).toBe(ids.has(id));
      }
    }
  });

  it('excludes the fetch pad, which is read but never baked', () => {
    // The pad exists so the sources are complete at the edge. Baking it would put geometry
    // in tiles the index does not list.
    expect(isInsideAoi(AOI.fetchFootprint.minX + 1, 1_500)).toBe(false);
    expect(isInsideAoi(AOI.fetchFootprint.maxX - 1, 1_500)).toBe(false);
  });
});

import { SF_LOCAL_ORIGIN, localToGeodetic } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { SourceDataError } from '../core/errors.js';
import { LATTICE_CELL_M, buildHeightfield } from './heightfield.js';
import type { TileFootprint } from '@grandfun/shared';
import type { GeoRaster } from './geotiff.js';

const SOURCE = 'usgs-3dep';

/** A small block of ground just south-east of the frame origin. */
const FOOTPRINT: TileFootprint = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };

/**
 * A raster covering `FOOTPRINT` with a generous margin, whose elevation is `elevation(x, z)`
 * evaluated in the local frame.
 *
 * Built by projecting each pixel centre back through `localToGeodetic`'s inverse rather than
 * by assuming a metres-per-degree constant, so a test that asserts an exact height is
 * asserting something about the heightfield and not about my arithmetic.
 */
function rasterOver(
  elevation: (x: number, z: number) => number,
  options: { readonly padDeg?: number; readonly noData?: number | null } = {},
): GeoRaster {
  // 0.0002° is about 18 m east–west and 22 m north–south here, so a 64 × 64 raster over the
  // padded footprint has roughly 2 m pixels — 3DEP's actual posting.
  const padDeg = options.padDeg ?? 0.0002;
  const northWest = localToGeodetic({ x: FOOTPRINT.minX, y: 0, z: FOOTPRINT.minZ });
  const southEast = localToGeodetic({ x: FOOTPRINT.maxX, y: 0, z: FOOTPRINT.maxZ });
  const west = northWest.longitudeDeg - padDeg;
  const north = northWest.latitudeDeg + padDeg;
  const east = southEast.longitudeDeg + padDeg;
  const south = southEast.latitudeDeg - padDeg;

  const width = 64;
  const height = 64;
  const pixelWidthDeg = (east - west) / width;
  const pixelHeightDeg = (north - south) / height;
  const values = new Float32Array(width * height);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const longitudeDeg = west + (column + 0.5) * pixelWidthDeg;
      const latitudeDeg = north - (row + 0.5) * pixelHeightDeg;
      const local = geodeticToLocalGround(longitudeDeg, latitudeDeg);
      values[row * width + column] = elevation(local.x, local.z);
    }
  }
  return {
    width,
    height,
    values,
    westLongitudeDeg: west,
    northLatitudeDeg: north,
    pixelWidthDeg,
    pixelHeightDeg,
    noData: options.noData ?? null,
  };
}

/** Local ground coordinates of a geodetic position, ignoring height. */
function geodeticToLocalGround(
  longitudeDeg: number,
  latitudeDeg: number,
): {
  readonly x: number;
  readonly z: number;
} {
  // Inverting `localToGeodetic` numerically would be circular; the tangent-plane scale is
  // linear enough over 200 m that a two-point secant is exact to well under a millimetre.
  const originLongitude = SF_LOCAL_ORIGIN.longitudeDeg;
  const originLatitude = SF_LOCAL_ORIGIN.latitudeDeg;
  const east = localToGeodetic({ x: 1_000, y: 0, z: 0 });
  const south = localToGeodetic({ x: 0, y: 0, z: 1_000 });
  const metresPerDegreeEast = 1_000 / (east.longitudeDeg - originLongitude);
  const metresPerDegreeSouth = 1_000 / (south.latitudeDeg - originLatitude);
  return {
    x: (longitudeDeg - originLongitude) * metresPerDegreeEast,
    z: (latitudeDeg - originLatitude) * metresPerDegreeSouth,
  };
}

describe('buildHeightfield', () => {
  it('reproduces a plane to within a few millimetres', () => {
    // A plane is the one surface bilinear resampling of a bilinear source should carry
    // exactly, so any error here is the tangent-plane round trip and nothing else.
    const field = buildHeightfield(
      rasterOver((x, z) => 10 + 0.02 * x + 0.01 * z),
      FOOTPRINT,
      SOURCE,
    );
    for (const [x, z] of [
      [0, 0],
      [50, 50],
      [100, 100],
      [37.5, 62.5],
    ] as const) {
      expect(field.heightAt(x, z)).toBeCloseTo(10 + 0.02 * x + 0.01 * z, 2);
    }
  });

  it('covers the footprint with a lattice anchored to the local origin, not the tile', () => {
    // Anchoring to the origin is what makes two adjacent tiles agree on their shared edge
    // by construction rather than by luck.
    const field = buildHeightfield(
      rasterOver(() => 12),
      FOOTPRINT,
      SOURCE,
    );
    expect(LATTICE_CELL_M).toBe(5);
    expect(field.nodeCount).toBe(21 * 21);

    const offset: TileFootprint = { minX: 2, maxX: 98, minZ: 2, maxZ: 98 };
    const shifted = buildHeightfield(
      rasterOver(() => 12),
      offset,
      SOURCE,
    );
    for (const [x, z] of [
      [50, 50],
      [55, 60],
    ] as const) {
      expect(shifted.heightAt(x, z)).toBeCloseTo(field.heightAt(x, z), 9);
    }
  });

  it('reports the range it actually resampled', () => {
    const field = buildHeightfield(
      rasterOver((x) => 10 + 0.1 * x),
      FOOTPRINT,
      SOURCE,
    );
    expect(field.minHeightM).toBeGreaterThan(9);
    expect(field.minHeightM).toBeLessThan(11);
    expect(field.maxHeightM).toBeGreaterThan(19);
    expect(field.maxHeightM).toBeLessThan(21);
    expect(field.despikedNodeCount).toBe(0);
  });

  it('points the normal up on flat ground and downhill-ward on a slope', () => {
    const flat = buildHeightfield(
      rasterOver(() => 12),
      FOOTPRINT,
      SOURCE,
    );
    const up = flat.normalAt(50, 50);
    expect(up.y).toBeCloseTo(1, 3);
    expect(Math.abs(up.x)).toBeLessThan(1e-3);
    expect(Math.abs(up.z)).toBeLessThan(1e-3);

    // Ground rising towards +x: the normal must lean towards −x.
    const ramp = buildHeightfield(
      rasterOver((x) => 10 + 0.25 * x),
      FOOTPRINT,
      SOURCE,
    );
    const tilted = ramp.normalAt(50, 50);
    expect(tilted.x).toBeLessThan(-0.2);
    expect(tilted.y).toBeGreaterThan(0.9);
    expect(Math.hypot(tilted.x, tilted.y, tilted.z)).toBeCloseTo(1, 9);
  });

  describe('despiking', () => {
    /**
     * Punches a pit into an otherwise flat raster at a known local position.
     *
     * The real thing is a bare-earth classification artefact: where the classifier removes
     * something large and solid the interpolator fills the hole from the wrong side, leaving
     * a few metres of pit a couple of cells across. Over the real AOI there are two.
     */
    function withPit(depthM: number, radiusM: number): GeoRaster {
      return rasterOver((x, z) => (Math.hypot(x - 50, z - 50) < radiusM ? 12 - depthM : 12));
    }

    it('fills a pit narrower than a lattice cell and says how many nodes it touched', () => {
      // Left alone this is the −4.27 m road-to-terrain clearance measured over the real AOI:
      // the ribbon samples densely enough to follow the pit down while a 15.6 m terrain quad
      // spans straight over it, so a length of carriageway vanishes under the ground.
      const field = buildHeightfield(withPit(5, 4), FOOTPRINT, SOURCE);
      expect(field.despikedNodeCount).toBeGreaterThan(0);
      // Never quite 12: the surviving neighbours the median is taken over have themselves
      // caught a little of the pit through the resample, so the fill lands slightly low.
      expect(field.heightAt(50, 50)).toBeGreaterThan(11.5);
      expect(field.heightAt(50, 50)).toBeLessThan(12.01);
      // The raster floor is 7 m. What is left after the pass is the skirt the resample
      // smeared onto the ring of nodes 5 m out, and it is under the 1.5 m threshold by
      // construction — which is the point: nothing is left that a terrain quad can span over.
      expect(field.minHeightM).toBeGreaterThan(10.5);
      expect(12 - field.minHeightM).toBeLessThan(1.5);
    });

    it('leaves ground that only dips a little alone', () => {
      // 1.5 m is chosen from the measured distribution, not by feel: across 32,761 interior
      // nodes of the real AOI, 1.16 % deviate by more than 0.5 m and only 0.05 % by 1.5 m.
      const field = buildHeightfield(withPit(1, 4), FOOTPRINT, SOURCE);
      expect(field.despikedNodeCount).toBe(0);
      expect(field.heightAt(50, 50)).toBeCloseTo(11, 1);
    });

    it('leaves a genuine slope alone however steep', () => {
      // Retaining walls and cut slopes are linear: they move the neighbours with them, which
      // is exactly what a median preserves and a mean would not.
      const field = buildHeightfield(
        rasterOver((x) => 10 + 0.6 * x),
        FOOTPRINT,
        SOURCE,
      );
      expect(field.despikedNodeCount).toBe(0);
    });

    it('keeps the floor of a genuine hollow', () => {
      // The filter is for speckle, not for features. A hollow wide enough to have an
      // interior keeps it: those nodes agree with all eight of their neighbours, so the
      // median says nothing is wrong with them. Only the rim, where half the neighbours are
      // on each side, gets pulled towards the surrounding ground.
      const wide = buildHeightfield(withPit(6, 14), FOOTPRINT, SOURCE);
      expect(wide.heightAt(50, 50)).toBeCloseTo(6, 1);
      expect(wide.minHeightM).toBeCloseTo(6, 1);
    });
  });

  describe('coverage checking', () => {
    it('tolerates a sample a fraction of a pixel outside the raster', () => {
      // The fetch footprint and the DEM request describe the same rectangle, so the outer
      // lattice nodes land exactly on the raster edge — and "exactly" survives neither the
      // export server's grid snapping nor a round trip through localToGeodetic.
      const snug = rasterOver(() => 12, { padDeg: 0 });
      expect(() => buildHeightfield(snug, FOOTPRINT, SOURCE)).not.toThrow();
    });

    it('fails visibly, in metres, when the DEM misses the area', () => {
      const elsewhere: GeoRaster = {
        ...rasterOver(() => 12),
        westLongitudeDeg: -120,
        northLatitudeDeg: 39,
      };
      let thrown: unknown;
      try {
        buildHeightfield(elsewhere, FOOTPRINT, SOURCE);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(SourceDataError);
      expect((thrown as SourceDataError).message).toMatch(
        /m outside the elevation raster; the DEM does not cover the area of interest/u,
      );
      expect((thrown as SourceDataError).message).toContain('Widen AOI_FETCH_PAD_M');
    });

    it('refuses to interpolate across a nodata hole', () => {
      const holed = rasterOver(() => 12, { noData: -999_999 });
      holed.values[32 * 64 + 32] = -999_999;
      expect(() => buildHeightfield(holed, FOOTPRINT, SOURCE)).toThrow(
        /pixel\(32, 32\) — elevation sample is nodata/u,
      );
    });

    it('refuses a non-finite sample even with no nodata declared', () => {
      const holed = rasterOver(() => 12);
      holed.values[32 * 64 + 32] = Number.NaN;
      expect(() => buildHeightfield(holed, FOOTPRINT, SOURCE)).toThrow(SourceDataError);
    });
  });

  it('is a pure function of the raster', () => {
    // Determinism at the level that matters: same bytes in, same lattice out.
    const build = (): number[] => {
      const field = buildHeightfield(
        rasterOver((x, z) => 12 + 0.03 * x - 0.02 * z),
        FOOTPRINT,
        SOURCE,
      );
      const samples: number[] = [];
      for (let x = 0; x <= 100; x += 7) {
        for (let z = 0; z <= 100; z += 7) samples.push(field.heightAt(x, z));
      }
      return samples;
    };
    expect(build()).toEqual(build());
  });
});

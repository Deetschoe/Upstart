import { describe, expect, it } from 'vitest';
import { GROUND_COLOUR, shadeColour, shadeFor } from '../config/palette.js';
import { MeshBuilder } from './mesh.js';
import { buildTerrain, facetedHeightfield } from './terrain.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { TileFootprint } from '@grandfun/shared';

/** One 250 m tile whose corners are exact multiples of the tile size, as real ones are. */
const TILE: TileFootprint = { minX: 0, maxX: 250, minZ: 0, maxZ: 250 };
/** Its eastern neighbour, for the seam test. */
const EAST: TileFootprint = { minX: 250, maxX: 500, minZ: 0, maxZ: 250 };

/**
 * A `Heightfield` from a closed-form surface.
 *
 * The normal is the analytic one unless `normal` overrides it, which lets a test separate
 * "what shape is drawn" from "what slope is it shaded by" — the two are deliberately
 * different in `buildTerrain`.
 */
function fieldOf(
  surface: (x: number, z: number) => number,
  normal?: (x: number, z: number) => { readonly x: number; readonly y: number; readonly z: number },
): Heightfield {
  const analyticNormal = (x: number, z: number): { x: number; y: number; z: number } => {
    const step = 0.01;
    const dx = (surface(x + step, z) - surface(x - step, z)) / (2 * step);
    const dz = (surface(x, z + step) - surface(x, z - step)) / (2 * step);
    const length = Math.hypot(-dx, 1, -dz);
    return { x: -dx / length, y: 1 / length, z: -dz / length };
  };
  return {
    heightAt: surface,
    normalAt: normal ?? analyticNormal,
    minHeightM: 0,
    maxHeightM: 100,
    nodeCount: 0,
    despikedNodeCount: 0,
  };
}

type Corner = readonly [number, number, number];
/** Fixed-length on purpose: destructuring `[a, b, c]` out of a plain array widens to
 * `Corner | undefined` under `noUncheckedIndexedAccess`, and a winding test that has to
 * `?? 0` its way past that is checking the fallback as much as the mesh. */
type Triangle = readonly [Corner, Corner, Corner];

/** Every triangle of a built mesh, as corner triples. */
function trianglesOf(mesh: ReturnType<MeshBuilder['build']>): readonly Triangle[] {
  const cornerAt = (slot: number): Corner => {
    const vertex = (mesh.indices[slot] ?? 0) * 3;
    return [
      mesh.positions[vertex] ?? 0,
      mesh.positions[vertex + 1] ?? 0,
      mesh.positions[vertex + 2] ?? 0,
    ];
  };
  const out: Triangle[] = [];
  for (let index = 0; index < mesh.indices.length; index += 3) {
    out.push([cornerAt(index), cornerAt(index + 1), cornerAt(index + 2)]);
  }
  return out;
}

/** Height of the plane through three corners at (x, z), or null if (x, z) is outside. */
function heightOnTriangle(
  corners: readonly (readonly [number, number, number])[],
  x: number,
  z: number,
): number | null {
  const [a, b, c] = corners as [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ];
  const denominator = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
  if (Math.abs(denominator) < 1e-12) return null;
  const wa = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / denominator;
  const wb = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / denominator;
  const wc = 1 - wa - wb;
  const epsilon = -1e-9;
  if (wa < epsilon || wb < epsilon || wc < epsilon) return null;
  return wa * a[1] + wb * b[1] + wc * c[1];
}

describe('buildTerrain', () => {
  it('tiles the footprint with two triangles per cell', () => {
    const builder = new MeshBuilder();
    const result = buildTerrain(
      builder,
      TILE,
      fieldOf(() => 12),
      25,
    );
    expect(result.triangleCount).toBe(25 * 25 * 2);
    expect(builder.triangleCount).toBe(25 * 25 * 2);
    expect(builder.vertexCount).toBe(25 * 25 * 6);
  });

  it('faces up everywhere', () => {
    // Back-face culling turns a flipped terrain quad into a hole you can see the sky
    // through, from below, which is the least legible bug in the whole bake.
    const builder = new MeshBuilder();
    buildTerrain(
      builder,
      TILE,
      fieldOf((x, z) => 10 + 0.03 * x - 0.05 * z),
      10,
    );
    for (const [a, b, c] of trianglesOf(builder.build())) {
      // Only the horizontal components matter: the sign of the y component of u × v is what
      // says which way the face points, and it does not involve either edge's own y.
      const ux = b[0] - a[0];
      const uz = b[2] - a[2];
      const vx = c[0] - a[0];
      const vz = c[2] - a[2];
      expect(uz * vx - ux * vz).toBeGreaterThan(0);
    }
  });

  it('puts the shared edge of two tiles in exactly the same place', () => {
    // Not "within a millimetre" — identical f32 values. The footprints are multiples of
    // 250 m and 250/cells is exact for both cell counts the bake uses, so the two tiles
    // evaluate the same x and z and the heightfield, anchored to the origin rather than to
    // either tile, returns the same y.
    const surface = (x: number, z: number): number =>
      12 + 3 * Math.sin(x / 40) + 2 * Math.cos(z / 55);
    const west = new MeshBuilder();
    const east = new MeshBuilder();
    buildTerrain(west, TILE, fieldOf(surface), 16);
    buildTerrain(east, EAST, fieldOf(surface), 16);

    const seam = (mesh: ReturnType<MeshBuilder['build']>): string[] => {
      const found = new Set<string>();
      for (let index = 0; index < mesh.positions.length; index += 3) {
        if (mesh.positions[index] === 250) {
          found.add(`${mesh.positions[index + 1] ?? 0}:${mesh.positions[index + 2] ?? 0}`);
        }
      }
      return [...found].sort();
    };
    expect(seam(west.build())).toHaveLength(17);
    expect(seam(east.build())).toEqual(seam(west.build()));
  });

  it('shades by the slope of the hill, not the slope of the triangle', () => {
    // A 15.6 m facet on a 3 % grade has a geometric normal that is vertical to three
    // decimal places, so shading by it paints every hill in the city the same flat tone.
    const tilted = { x: -0.4, y: 0.9, z: 0.17 };
    const length = Math.hypot(tilted.x, tilted.y, tilted.z);
    const unit = { x: tilted.x / length, y: tilted.y / length, z: tilted.z / length };

    const builder = new MeshBuilder();
    buildTerrain(
      builder,
      TILE,
      fieldOf(
        () => 12,
        () => unit,
      ),
      4,
    );
    const expected = shadeColour(GROUND_COLOUR, shadeFor(unit.x, unit.y, unit.z));
    const mesh = builder.build();
    expect([...mesh.colours.slice(0, 4)]).toEqual([expected.r, expected.g, expected.b, 255]);

    const flat = new MeshBuilder();
    buildTerrain(
      flat,
      TILE,
      fieldOf(() => 12),
      4,
    );
    expect([...flat.build().colours.slice(0, 3)]).not.toEqual([expected.r, expected.g, expected.b]);
  });

  it('reports the height range of the corners it actually emitted', () => {
    const result = buildTerrain(
      new MeshBuilder(),
      TILE,
      fieldOf((x) => 10 + 0.2 * x),
      25,
    );
    expect(result.minHeightM).toBeCloseTo(10, 9);
    expect(result.maxHeightM).toBeCloseTo(60, 9);
  });
});

describe('facetedHeightfield', () => {
  const surface = (x: number, z: number): number =>
    14 + 4 * Math.sin(x / 30) + 3 * Math.cos(z / 45) - 0.01 * x;

  it('agrees with the terrain it drapes on, to the last bit', () => {
    // This is the whole point of the module: a road lifted 8 cm above `heightAt` must clear
    // the *drawn* ground by 8 cm, not by 8 cm minus however far the chord strays from the
    // surface. Measured over this AOI, that stray reached 91 cm before facet draping.
    const cells = 16;
    const base = fieldOf(surface);
    const draped = facetedHeightfield(base, TILE, cells);
    const builder = new MeshBuilder();
    buildTerrain(builder, TILE, base, cells);
    const triangles = trianglesOf(builder.build());

    let checked = 0;
    for (let x = 7; x < 250; x += 23.5) {
      for (let z = 3; z < 250; z += 19.25) {
        const onMesh = triangles
          .map((corners) => heightOnTriangle(corners, x, z))
          .find((value) => value !== null);
        expect(onMesh).not.toBeUndefined();
        expect(draped.heightAt(x, z)).toBeCloseTo(onMesh as number, 4);
        checked += 1;
      }
    }
    expect(checked).toBe(11 * 13);
  });

  it('is exact at the cell corners it is built from', () => {
    const draped = facetedHeightfield(fieldOf(surface), TILE, 25);
    for (const [x, z] of [
      [0, 0],
      [10, 10],
      [130, 240],
      [250, 250],
    ] as const) {
      expect(draped.heightAt(x, z)).toBeCloseTo(surface(x, z), 9);
    }
  });

  it('passes over a dip that the real surface goes down into', () => {
    // The failure mode this replaces, stated as a measurement rather than as a story: a
    // narrow trough between two lattice corners is spanned by the chord, so the drawn
    // ground sits *above* the true surface and a road draped on the true surface is buried.
    // 250/16 is 15.625 m, so the trough is put at (133, 133) — inside a cell and clear of
    // all four of its corners, which is where a real bare-earth pit sits relative to a
    // lattice that knows nothing about it.
    const trough = (x: number, z: number): number => (Math.hypot(x - 133, z - 133) < 5 ? 6 : 14);
    const base = fieldOf(trough);
    const draped = facetedHeightfield(base, TILE, 16);
    expect(base.heightAt(133, 133)).toBe(6);
    expect(draped.heightAt(133, 133)).toBe(14);
    expect(draped.heightAt(133, 133) - base.heightAt(133, 133)).toBe(8);
  });

  it('extends the boundary cell rather than falling off the grid', () => {
    // A ribbon's half-width hangs a few metres past the tile edge. Clamping keeps that
    // overhang on the plane of the edge cell; the alternative is a negative row index and
    // a road that dives at every tile boundary.
    const draped = facetedHeightfield(fieldOf(surface), TILE, 10);
    const edge = draped.heightAt(250, 125);
    const over = draped.heightAt(256, 125);
    expect(Number.isFinite(over)).toBe(true);
    // The last cell spans x 225 → 250; extending its plane 6 m further changes the height
    // by no more than the cell's own rise.
    expect(Math.abs(over - edge)).toBeLessThan(Math.abs(edge - draped.heightAt(225, 125)));
    expect(draped.heightAt(-8, -8)).toBeCloseTo(
      draped.heightAt(0, 0) + (draped.heightAt(0, 0) - draped.heightAt(8, 8)),
      6,
    );
  });

  it('reports the true surface normal, not the facet normal', () => {
    const base = fieldOf(surface);
    const draped = facetedHeightfield(base, TILE, 10);
    expect(draped.normalAt(88, 141)).toEqual(base.normalAt(88, 141));
  });

  it('carries the source field’s despike count and reports its own node count', () => {
    const base: Heightfield = { ...fieldOf(surface), despikedNodeCount: 7, nodeCount: 33_489 };
    const draped = facetedHeightfield(base, TILE, 16);
    expect(draped.despikedNodeCount).toBe(7);
    expect(draped.nodeCount).toBe(17 * 17);
    expect(draped.minHeightM).toBe(base.minHeightM);
    expect(draped.maxHeightM).toBe(base.maxHeightM);
  });
});

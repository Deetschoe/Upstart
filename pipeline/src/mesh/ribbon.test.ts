import { describe, expect, it } from 'vitest';
import { ROADWAY_COLOUR, SIDEWALK_COLOUR, shadeColour, shadeFor } from '../config/palette.js';
import { MeshBuilder } from './mesh.js';
import { KERB_LIFT_M, RIBBON_STEP_M, ROAD_LIFT_M, buildRibbon } from './ribbon.js';
import { facetedHeightfield } from './terrain.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { Point2 } from '../geo/polygon.js';
import type { TileFootprint } from '@grandfun/shared';

const TILE: TileFootprint = { minX: 0, maxX: 250, minZ: -125, maxZ: 125 };

/** A `Heightfield` from a closed-form surface, with the analytic normal. */
function fieldOf(surface: (x: number, z: number) => number): Heightfield {
  return {
    heightAt: surface,
    normalAt: (x, z) => {
      const step = 0.01;
      const dx = (surface(x + step, z) - surface(x - step, z)) / (2 * step);
      const dz = (surface(x, z + step) - surface(x, z - step)) / (2 * step);
      const length = Math.hypot(-dx, 1, -dz);
      return { x: -dx / length, y: 1 / length, z: -dz / length };
    },
    minHeightM: 0,
    maxHeightM: 100,
    nodeCount: 0,
    despikedNodeCount: 0,
  };
}

const FLAT = fieldOf(() => 20);
const HILL = fieldOf((x, z) => 18 + 3.5 * Math.sin(x / 27) + 2 * Math.cos(z / 41) + 0.02 * x);

/** A 90 m run due East, which at the default step is exactly ten quads. */
const EAST_90: Point2[] = [
  { x: 10, z: 0 },
  { x: 100, z: 0 },
];

/** Every vertex of a built mesh, as (x, y, z). */
function verticesOf(
  mesh: ReturnType<MeshBuilder['build']>,
): readonly { x: number; y: number; z: number }[] {
  const out: { x: number; y: number; z: number }[] = [];
  for (let index = 0; index < mesh.positions.length; index += 3) {
    out.push({
      x: mesh.positions[index] ?? 0,
      y: mesh.positions[index + 1] ?? 0,
      z: mesh.positions[index + 2] ?? 0,
    });
  }
  return out;
}

/** Perpendicular distance from a point to the nearest point of a polyline. */
function distanceToPolyline(centreline: readonly Point2[], x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index + 1 < centreline.length; index += 1) {
    const a = centreline[index] as Point2;
    const b = centreline[index + 1] as Point2;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSquared = dx * dx + dz * dz;
    const t =
      lengthSquared === 0
        ? 0
        : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared));
    best = Math.min(best, Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)));
  }
  return best;
}

/** How far the widest part of a ribbon strays from the centreline it was built on. */
function widestReach(
  mesh: ReturnType<MeshBuilder['build']>,
  centreline: readonly Point2[],
): number {
  return Math.max(
    ...verticesOf(mesh).map((vertex) => distanceToPolyline(centreline, vertex.x, vertex.z)),
  );
}

describe('buildRibbon', () => {
  it('splits the centreline at the sampling step and reports the length it walked', () => {
    const builder = new MeshBuilder();
    const result = buildRibbon(builder, EAST_90, FLAT, { widthM: 12, kerbWidthM: 0 });

    expect(RIBBON_STEP_M).toBe(9);
    expect(result.lengthM).toBeCloseTo(90, 9);
    expect(result.triangleCount).toBe(20);
    expect(builder.triangleCount).toBe(20);
  });

  it('honours a coarser step for the distant ring', () => {
    // What a LOD ring actually is: the same road, chorded harder. Four fifths of the
    // triangles go and the silhouette moves by centimetres at 750 m.
    const near = new MeshBuilder();
    const far = new MeshBuilder();
    buildRibbon(near, EAST_90, HILL, { widthM: 12, kerbWidthM: 0 });
    const farResult = buildRibbon(far, EAST_90, HILL, { widthM: 12, kerbWidthM: 0, stepM: 45 });

    expect(far.triangleCount).toBe(4);
    expect(far.triangleCount).toBeLessThan(near.triangleCount);
    expect(farResult.lengthM).toBeCloseTo(90, 9);
  });

  it('lays the carriageway out to half-width either side of the centre', () => {
    const builder = new MeshBuilder();
    buildRibbon(builder, EAST_90, FLAT, { widthM: 12, kerbWidthM: 0 });
    const z = verticesOf(builder.build()).map((vertex) => vertex.z);
    expect(Math.min(...z)).toBeCloseTo(-6, 5);
    expect(Math.max(...z)).toBeCloseTo(6, 5);
  });

  it('faces up, so the player can see the road from a car', () => {
    // The corner order in `strip` is not the order the corners are computed in; this is the
    // test that says why. For a way running East the natural order is downward-facing.
    const builder = new MeshBuilder();
    buildRibbon(
      builder,
      [
        { x: 10, z: 0 },
        { x: 100, z: 30 },
        { x: 140, z: -20 },
      ],
      HILL,
      {
        widthM: 11,
        kerbWidthM: 2,
      },
    );
    const mesh = builder.build();
    for (let index = 0; index < mesh.indices.length; index += 3) {
      const corner = (slot: number): { x: number; y: number; z: number } => {
        const base = (mesh.indices[index + slot] ?? 0) * 3;
        return {
          x: mesh.positions[base] ?? 0,
          y: mesh.positions[base + 1] ?? 0,
          z: mesh.positions[base + 2] ?? 0,
        };
      };
      const a = corner(0);
      const b = corner(1);
      const c = corner(2);
      const normalY = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      expect(normalY).toBeGreaterThan(0);
    }
  });

  it('clears the drawn ground by exactly ROAD_LIFT_M, on any grade', () => {
    // The reason `facetedHeightfield` exists. Draping on the DEM left the worst sample
    // 0.91 m *below* the terrain it is drawn on, because a 15.6 m quad chords over the
    // dips the ribbon follows down into. Draping on the facets makes the clearance a
    // constant by construction, and this is the assertion that holds it there.
    const draped = facetedHeightfield(HILL, TILE, 16);
    const builder = new MeshBuilder();
    buildRibbon(
      builder,
      [
        { x: 12, z: -40 },
        { x: 120, z: 10 },
        { x: 235, z: 60 },
      ],
      draped,
      {
        widthM: 12,
        kerbWidthM: 0,
      },
    );

    let worst = 0;
    for (const vertex of verticesOf(builder.build())) {
      worst = Math.max(
        worst,
        Math.abs(vertex.y - draped.heightAt(vertex.x, vertex.z) - ROAD_LIFT_M),
      );
    }
    // f32 storage of a ~20 m height is the only error left; it is about a micrometre.
    expect(worst).toBeLessThan(1e-4);
  });

  it('adds a kerb either side, higher than the carriageway', () => {
    const plain = new MeshBuilder();
    const kerbed = new MeshBuilder();
    buildRibbon(plain, EAST_90, FLAT, { widthM: 12, kerbWidthM: 0 });
    const result = buildRibbon(kerbed, EAST_90, FLAT, { widthM: 12, kerbWidthM: 2.5 });

    expect(result.triangleCount).toBe(plain.triangleCount * 3);

    const vertices = verticesOf(kerbed.build());
    const z = vertices.map((vertex) => vertex.z);
    expect(Math.min(...z)).toBeCloseTo(-8.5, 5);
    expect(Math.max(...z)).toBeCloseTo(8.5, 5);

    const heights = [...new Set(vertices.map((vertex) => Math.round(vertex.y * 1e6) / 1e6))].sort();
    expect(heights).toHaveLength(2);
    // 5 decimal places, not 6: 20.08 and 20.14 are both stored as f32.
    expect((heights[1] as number) - (heights[0] as number)).toBeCloseTo(
      KERB_LIFT_M - ROAD_LIFT_M,
      5,
    );
    expect(KERB_LIFT_M).toBeGreaterThan(ROAD_LIFT_M);
  });

  it('paints asphalt on the carriageway and concrete on the kerb', () => {
    // One material family, no atlas: the whole difference between a road and its kerb is
    // two RGB triples times a Lambert term, evaluated here rather than in a fragment shader.
    const builder = new MeshBuilder();
    buildRibbon(builder, EAST_90, FLAT, { widthM: 12, kerbWidthM: 2.5 });
    const mesh = builder.build();
    const shade = shadeFor(0, 1, 0);
    const asphalt = shadeColour(ROADWAY_COLOUR, shade);
    const concrete = shadeColour(SIDEWALK_COLOUR, shade);

    const seen = new Set<string>();
    for (let index = 0; index < mesh.colours.length; index += 4) {
      seen.add([...mesh.colours.slice(index, index + 3)].join(','));
    }
    expect([...seen].sort()).toEqual(
      [
        `${asphalt.r},${asphalt.g},${asphalt.b}`,
        `${concrete.r},${concrete.g},${concrete.b}`,
      ].sort(),
    );
  });

  it('keeps a straight ribbon exactly half a width wide', () => {
    // The baseline the two mitre tests are read against.
    const builder = new MeshBuilder();
    buildRibbon(builder, EAST_90, FLAT, { widthM: 10, kerbWidthM: 0 });
    expect(widestReach(builder.build(), EAST_90)).toBeCloseTo(5, 5);
  });

  it('mitres a right-angle corner so the edges stay parallel to both legs', () => {
    // A butt join leaves a wedge of missing carriageway on the inside of every corner in
    // the Mission grid, which is a corner every 80 m. Mitred, the outer edge reaches
    // half-width / cos(45°) past the corner — exactly far enough for both offset edges to
    // sit 5 m from their own leg and meet.
    const corner: Point2[] = [
      { x: 0, z: 0 },
      { x: 90, z: 0 },
      { x: 90, z: 90 },
    ];
    const builder = new MeshBuilder();
    buildRibbon(builder, corner, FLAT, { widthM: 10, kerbWidthM: 0 });
    expect(widestReach(builder.build(), corner)).toBeCloseTo(5 * Math.SQRT2, 4);
  });

  it('clamps the mitre at a hairpin instead of firing a spike across the city', () => {
    // Unclamped, 1/cos(θ/2) at this 2.4° turn-back reaches 242 m out of a 10 m road — a
    // visual catastrophe and, worse, a bounding box that drags the whole tile with it.
    const hairpin: Point2[] = [
      { x: 0, z: 0 },
      { x: 100, z: 0 },
      { x: 3, z: 4 },
    ];
    const builder = new MeshBuilder();
    buildRibbon(builder, hairpin, FLAT, { widthM: 10, kerbWidthM: 0 });
    const reach = widestReach(builder.build(), hairpin);
    // MAX_MITRE is 2.5 half-widths. The clamp bites, so the outer edge is pinched rather
    // than parallel — the trade the module documents.
    expect(reach).toBeGreaterThan(5);
    expect(reach).toBeLessThanOrEqual(2.5 * 5 + 1e-3);
  });

  it('survives a way that doubles exactly back on itself', () => {
    // The mitre is undefined at 180°; the fallback is the incoming normal and an overlap.
    // What must not happen is a NaN, which propagates into the accessor min/max and makes
    // the whole GLB unloadable.
    const builder = new MeshBuilder();
    const result = buildRibbon(
      builder,
      [
        { x: 0, z: 0 },
        { x: 90, z: 0 },
        { x: 0, z: 0 },
      ],
      FLAT,
      {
        widthM: 10,
        kerbWidthM: 0,
      },
    );
    expect(result.lengthM).toBeCloseTo(180, 9);
    for (const value of builder.build().positions) expect(Number.isFinite(value)).toBe(true);
  });

  it('ignores a repeated centreline point', () => {
    // Clipping and rounding both produce these. A zero-length segment has no direction, so
    // the frame borrows its neighbour's.
    const builder = new MeshBuilder();
    const result = buildRibbon(
      builder,
      [
        { x: 10, z: 0 },
        { x: 55, z: 0 },
        { x: 55, z: 0 },
        { x: 100, z: 0 },
      ],
      FLAT,
      { widthM: 12, kerbWidthM: 0 },
    );
    expect(result.lengthM).toBeCloseTo(90, 9);
    for (const value of builder.build().positions) expect(Number.isFinite(value)).toBe(true);
  });

  it('emits nothing for a centreline that is not a line', () => {
    for (const centreline of [
      [],
      [{ x: 5, z: 5 }],
      [
        { x: 5, z: 5 },
        { x: 5, z: 5 },
      ],
    ]) {
      const builder = new MeshBuilder();
      expect(buildRibbon(builder, centreline, FLAT, { widthM: 12, kerbWidthM: 2 })).toEqual({
        triangleCount: 0,
        lengthM: 0,
      });
      expect(builder.isEmpty).toBe(true);
    }
  });

  it('is deterministic', () => {
    const bake = (): number[] => {
      const builder = new MeshBuilder();
      buildRibbon(
        builder,
        [
          { x: 3, z: -7 },
          { x: 88, z: 21 },
          { x: 150, z: -33 },
        ],
        HILL,
        {
          widthM: 11.5,
          kerbWidthM: 2.2,
        },
      );
      return [...builder.build().positions];
    };
    expect(bake()).toEqual(bake());
  });
});

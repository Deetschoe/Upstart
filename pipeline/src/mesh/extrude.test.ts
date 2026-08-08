import { describe, expect, it } from 'vitest';
import {
  AO_GROUND_FACTOR,
  AO_HEIGHT_M,
  ROOF_COLOUR,
  shadeColour,
  shadeFor,
} from '../config/palette.js';
import { BUILDING_HEIGHT } from '../config/budgets.js';
import { doubleSignedArea } from '../geo/polygon.js';
import { MeshBuilder } from './mesh.js';
import { extrudeBuilding } from './extrude.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { Point2 } from '../geo/polygon.js';
import type { Rgb } from '../config/palette.js';

const FACADE: Rgb = { r: 200, g: 180, b: 150 };

/** A 10 m square wound upward — negative shoelace area, as this frame requires. */
const SQUARE: Point2[] = [
  { x: 0, z: 0 },
  { x: 0, z: 10 },
  { x: 10, z: 10 },
  { x: 10, z: 0 },
];

function fieldOf(surface: (x: number, z: number) => number): Heightfield {
  return {
    heightAt: surface,
    normalAt: () => ({ x: 0, y: 1, z: 0 }),
    minHeightM: 0,
    maxHeightM: 100,
    nodeCount: 0,
    despikedNodeCount: 0,
  };
}

const GROUND_20 = fieldOf(() => 20);

interface Face {
  readonly a: { x: number; y: number; z: number };
  readonly b: { x: number; y: number; z: number };
  readonly c: { x: number; y: number; z: number };
  readonly colour: readonly [number, number, number];
  readonly normal: { x: number; y: number; z: number };
}

function facesOf(mesh: ReturnType<MeshBuilder['build']>): readonly Face[] {
  const faces: Face[] = [];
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
    const colourBase = (mesh.indices[index] ?? 0) * 4;
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    faces.push({
      a,
      b,
      c,
      colour: [
        mesh.colours[colourBase] ?? 0,
        mesh.colours[colourBase + 1] ?? 0,
        mesh.colours[colourBase + 2] ?? 0,
      ],
      normal: {
        x: uy * vz - uz * vy,
        y: uz * vx - ux * vz,
        z: ux * vy - uy * vx,
      },
    });
  }
  return faces;
}

describe('extrudeBuilding', () => {
  it('emits a flat roof and a split wall per edge', () => {
    const builder = new MeshBuilder();
    const result = extrudeBuilding(builder, SQUARE, 12, FACADE, GROUND_20);

    // 2 roof + 4 edges × 2 bands × 2 triangles.
    expect(result.triangleCount).toBe(18);
    expect(builder.triangleCount).toBe(18);
    expect(result.approximateRoof).toBe(false);
  });

  it('measures height from the ground, not from the sunken base', () => {
    // A 12 m building is 12 m tall whether or not its downhill corner had to be buried, so
    // the sink never shows up in the skyline.
    const result = extrudeBuilding(new MeshBuilder(), SQUARE, 12, FACADE, GROUND_20);
    expect(result.roofY).toBe(32);
    expect(result.roofY - 20).toBe(12);
    expect(result.baseY).toBeCloseTo(20 - BUILDING_HEIGHT.sinkM, 9);
  });

  it('gives the base a level foundation on a slope, sunk under the lowest ground', () => {
    // Following the terrain per corner would make every wall quad non-planar, and flat
    // shading splits a non-planar quad into two visibly different greys — a building that
    // looks creased. Real foundations are level; so is this one.
    const slope = fieldOf((x, z) => 20 + 0.3 * x + 0.1 * z);
    const builder = new MeshBuilder();
    const result = extrudeBuilding(builder, SQUARE, 12, FACADE, slope);

    expect(result.baseY).toBeCloseTo(20 - BUILDING_HEIGHT.sinkM, 9);
    const baseVertices = facesOf(builder.build())
      .flatMap((face) => [face.a, face.b, face.c])
      .filter((vertex) => vertex.y < result.roofY - 1);
    const lows = [...new Set(baseVertices.map((vertex) => Math.round(vertex.y * 1e4)))];
    expect(Math.min(...lows) / 1e4).toBeCloseTo(result.baseY, 3);
  });

  it('looks under the middle of a long wall, not only at its corners', () => {
    // A wall crossing a dip has its lowest ground between two corners. Sampling corners
    // only leaves the building hovering over the dip with daylight under it.
    const dip = fieldOf((x, z) => (Math.abs(x - 5) < 2 && z < 1 ? 14 : 20));
    const result = extrudeBuilding(new MeshBuilder(), SQUARE, 12, FACADE, dip);
    expect(result.baseY).toBeCloseTo(14 - BUILDING_HEIGHT.sinkM, 9);
    // Height still measured from that same ground sample, so the building is 12 m tall.
    expect(result.roofY - 14).toBe(12);
  });

  it('points the roof up and every wall outward', () => {
    // Back-face culling means an inside-out wall is invisible, so this is not a cosmetic
    // check: it is the difference between a building and a building-shaped hole.
    const builder = new MeshBuilder();
    const result = extrudeBuilding(builder, SQUARE, 12, FACADE, GROUND_20);
    const centre = { x: 5, z: 5 };

    let roofFaces = 0;
    let wallFaces = 0;
    for (const face of facesOf(builder.build())) {
      const isRoof =
        face.a.y === result.roofY && face.b.y === result.roofY && face.c.y === result.roofY;
      if (isRoof) {
        expect(face.normal.y).toBeGreaterThan(0);
        roofFaces += 1;
        continue;
      }
      const midX = (face.a.x + face.b.x + face.c.x) / 3 - centre.x;
      const midZ = (face.a.z + face.b.z + face.c.z) / 3 - centre.z;
      expect(face.normal.x * midX + face.normal.z * midZ).toBeGreaterThan(0);
      expect(Math.abs(face.normal.y)).toBeLessThan(1e-9);
      wallFaces += 1;
    }
    expect(roofFaces).toBe(2);
    expect(wallFaces).toBe(16);
  });

  it('re-orients a ring that arrives wound the wrong way', () => {
    // DataSF and OSM do not agree on ring orientation, and neither is obliged to.
    const clockwise = [...SQUARE].reverse();
    expect(doubleSignedArea(SQUARE)).toBeLessThan(0);
    expect(doubleSignedArea(clockwise)).toBeGreaterThan(0);

    const asGiven = new MeshBuilder();
    const reversed = new MeshBuilder();
    extrudeBuilding(asGiven, SQUARE, 12, FACADE, GROUND_20);
    extrudeBuilding(reversed, clockwise, 12, FACADE, GROUND_20);

    const key = (mesh: ReturnType<MeshBuilder['build']>): string => {
      const corners = facesOf(mesh).map((face) =>
        [face.a, face.b, face.c]
          .map((vertex) => `${vertex.x},${vertex.y},${vertex.z}`)
          .sort()
          .join('|'),
      );
      corners.sort();
      return corners.join('\n');
    };
    expect(key(reversed.build())).toBe(key(asGiven.build()));
  });

  it('darkens the bottom band and leaves the top alone', () => {
    // The cheapest trick in the GTA III book: without contact darkening an extruded box
    // reads as hovering, and no amount of terrain fidelity fixes that impression.
    const builder = new MeshBuilder();
    extrudeBuilding(builder, SQUARE, 12, FACADE, GROUND_20);
    const faces = facesOf(builder.build()).filter((face) => face.normal.x < -1e-9);
    // The west wall: outward normal is −x, so the shade is the same for both its bands and
    // the only difference between them is the ambient-occlusion factor.
    const shade = shadeFor(-1, 0, 0);
    const top = shadeColour(FACADE, shade);
    const bottom = shadeColour(FACADE, shade * AO_GROUND_FACTOR);
    const colours = new Set(faces.map((face) => face.colour.join(',')));
    expect(colours).toEqual(
      new Set([`${top.r},${top.g},${top.b}`, `${bottom.r},${bottom.g},${bottom.b}`]),
    );

    const bottomFaces = faces.filter(
      (face) => face.colour.join(',') === `${bottom.r},${bottom.g},${bottom.b}`,
    );
    for (const face of bottomFaces) {
      const highest = Math.max(face.a.y, face.b.y, face.c.y);
      expect(highest).toBeCloseTo(20 - BUILDING_HEIGHT.sinkM + AO_HEIGHT_M, 3);
    }
  });

  it('blends the ambient-occlusion band into a short building instead of splitting it', () => {
    // A 5 m building split at 4 m gets a 1 m sliver of top band, which reads as a stripe.
    // Below the split threshold the whole wall takes one blended tone.
    const builder = new MeshBuilder();
    const result = extrudeBuilding(builder, SQUARE, 5, FACADE, GROUND_20);
    expect(result.triangleCount).toBe(2 + 4 * 2);

    const wallHeight = result.roofY - result.baseY;
    const covered = Math.min(1, AO_HEIGHT_M / wallHeight);
    const shade = shadeFor(-1, 0, 0);
    const blended = shadeColour(FACADE, shade * (1 - covered * (1 - AO_GROUND_FACTOR)));
    const west = facesOf(builder.build()).filter((face) => face.normal.x < -1e-9);
    expect(west).toHaveLength(2);
    for (const face of west) expect(face.colour).toEqual([blended.r, blended.g, blended.b]);
  });

  it('drops the second wall band for the distant ring', () => {
    // At 750 m the contact gradient is under a pixel, so the second row of quads is pure
    // cost. Turning it off must not change the building's brightness, only its cost.
    const near = new MeshBuilder();
    const far = new MeshBuilder();
    extrudeBuilding(near, SQUARE, 12, FACADE, GROUND_20);
    const result = extrudeBuilding(far, SQUARE, 12, FACADE, GROUND_20, { splitWalls: false });

    expect(result.triangleCount).toBe(2 + 4 * 2);
    expect(far.triangleCount).toBeLessThan(near.triangleCount);
    const shade = shadeFor(-1, 0, 0);
    const covered = Math.min(1, AO_HEIGHT_M / (result.roofY - result.baseY));
    const blended = shadeColour(FACADE, shade * (1 - covered * (1 - AO_GROUND_FACTOR)));
    for (const face of facesOf(far.build()).filter((entry) => entry.normal.x < -1e-9)) {
      expect(face.colour).toEqual([blended.r, blended.g, blended.b]);
    }
  });

  it('shades the roof as a horizontal surface', () => {
    const builder = new MeshBuilder();
    const result = extrudeBuilding(builder, SQUARE, 12, FACADE, GROUND_20);
    const expected = shadeColour(ROOF_COLOUR, shadeFor(0, 1, 0));
    const roof = facesOf(builder.build()).filter(
      (entry) =>
        entry.a.y === result.roofY && entry.b.y === result.roofY && entry.c.y === result.roofY,
    );
    expect(roof).toHaveLength(2);
    for (const face of roof) expect(face.colour).toEqual([expected.r, expected.g, expected.b]);
  });

  it('flags a roof it could only approximate', () => {
    // A self-intersecting footprint has no ear-clip triangulation. The fan covers area
    // outside the ring, which is wrong — and the flag is what puts it in the bake report
    // rather than leaving it to be noticed from a helicopter.
    const figureEight: Point2[] = [
      { x: 0, z: 0 },
      { x: 10, z: 12 },
      { x: 20, z: 0 },
      { x: 20, z: 10 },
      { x: 10, z: -2 },
      { x: 0, z: 10 },
    ];
    const result = extrudeBuilding(new MeshBuilder(), figureEight, 9, FACADE, GROUND_20);
    expect(result.approximateRoof).toBe(true);
    expect(result.triangleCount).toBeGreaterThan(0);
  });

  it('emits nothing for a ring that is not a polygon', () => {
    for (const ring of [
      [],
      [{ x: 0, z: 0 }],
      [
        { x: 0, z: 0 },
        { x: 1, z: 1 },
      ],
    ]) {
      const builder = new MeshBuilder();
      expect(extrudeBuilding(builder, ring, 12, FACADE, GROUND_20)).toEqual({
        triangleCount: 0,
        roofY: 0,
        baseY: 0,
        approximateRoof: false,
      });
      expect(builder.isEmpty).toBe(true);
    }
  });

  it('skips a zero-length edge rather than dividing by it', () => {
    // A duplicated footprint vertex would otherwise produce a NaN normal and a wall shaded
    // with NaN, which the renderer draws as black. Four walls, not five.
    const withRepeat: Point2[] = [
      { x: 0, z: 0 },
      { x: 0, z: 10 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
      { x: 10, z: 0 },
    ];
    const builder = new MeshBuilder();
    const result = extrudeBuilding(builder, withRepeat, 12, FACADE, GROUND_20);

    const mesh = builder.build();
    for (const value of mesh.positions) expect(Number.isFinite(value)).toBe(true);
    for (const value of mesh.colours) expect(Number.isFinite(value)).toBe(true);
    const wallNormals = new Set(
      facesOf(mesh)
        .filter((face) => Math.abs(face.normal.y) < 1e-9)
        .map((face) => {
          const length = Math.hypot(face.normal.x, face.normal.z);
          return `${Math.round((face.normal.x / length) * 1e6)},${Math.round((face.normal.z / length) * 1e6)}`;
        }),
    );
    expect(wallNormals.size).toBe(4);

    // The roof is a different matter: the repeat leaves a zero-area ear that stalls the
    // clipper, so the cap is fanned. This is why `dedupeRing` runs before extrusion —
    // the flag here is the cost of skipping it, not an accepted outcome.
    expect(result.approximateRoof).toBe(true);
  });

  it('is deterministic', () => {
    const bake = (): number[] => {
      const builder = new MeshBuilder();
      extrudeBuilding(
        builder,
        SQUARE,
        12.34,
        FACADE,
        fieldOf((x, z) => 19 + 0.02 * x - 0.01 * z),
      );
      return [...builder.build().positions, ...builder.build().colours];
    };
    expect(bake()).toEqual(bake());
  });
});

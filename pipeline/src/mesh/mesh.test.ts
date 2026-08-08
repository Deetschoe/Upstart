import { describe, expect, it } from 'vitest';
import { MeshBuilder, unionBounds } from './mesh.js';
import type { Rgb } from '../config/palette.js';
import type { MeshBounds, Vertex3 } from './mesh.js';

const RED: Rgb = { r: 200, g: 30, b: 40 };
const BLUE: Rgb = { r: 10, g: 20, b: 220 };

const at = (x: number, y: number, z: number): Vertex3 => ({ x, y, z });

/** The geometric normal of a triangle, unnormalised — the quantity the builder tests. */
function faceNormal(a: Vertex3, b: Vertex3, c: Vertex3): Vertex3 {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  return at(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}

describe('MeshBuilder', () => {
  it('starts empty and reports so', () => {
    const builder = new MeshBuilder();
    expect(builder.isEmpty).toBe(true);
    expect(builder.vertexCount).toBe(0);
    expect(builder.triangleCount).toBe(0);

    const mesh = builder.build();
    expect(mesh.positions).toHaveLength(0);
    expect(mesh.colours).toHaveLength(0);
    expect(mesh.indices).toHaveLength(0);
    // Not ±Infinity: an empty box goes straight into a glTF accessor's min/max, and
    // `Infinity` is not representable in JSON.
    expect(mesh.bounds).toEqual({
      minX: 0,
      minY: 0,
      minZ: 0,
      maxX: 0,
      maxY: 0,
      maxZ: 0,
    });
  });

  it('writes three unshared vertices per triangle', () => {
    const builder = new MeshBuilder();
    expect(builder.addTriangle(at(0, 0, 0), at(10, 0, 0), at(0, 0, -10), RED)).toBe(true);
    const mesh = builder.build();

    expect(mesh.vertexCount).toBe(3);
    expect(mesh.triangleCount).toBe(1);
    expect([...mesh.indices]).toEqual([0, 1, 2]);
    expect([...mesh.positions]).toEqual([0, 0, 0, 10, 0, 0, 0, 0, -10]);
    expect([...mesh.colours]).toEqual([200, 30, 40, 255, 200, 30, 40, 255, 200, 30, 40, 255]);
  });

  it('never shares a vertex between two faces', () => {
    // Flat shading with no NORMAL attribute means the renderer derives the normal from the
    // triangle, so a shared corner vertex is not a saving — it is a different mesh.
    const builder = new MeshBuilder();
    builder.addTriangle(at(0, 0, 0), at(10, 0, 0), at(0, 0, -10), RED);
    builder.addTriangle(at(0, 0, 0), at(0, 0, -10), at(-10, 0, 0), BLUE);
    const mesh = builder.build();

    expect(mesh.vertexCount).toBe(6);
    expect([...mesh.indices]).toEqual([0, 1, 2, 3, 4, 5]);
    // The shared corner appears twice, once in each colour.
    expect([...mesh.colours.slice(0, 4)]).toEqual([200, 30, 40, 255]);
    expect([...mesh.colours.slice(12, 16)]).toEqual([10, 20, 220, 255]);
  });

  it('winds an upward face the way the frame requires', () => {
    // +x East, +y Up, +z South, so East × Up = South: an upward-facing ring has a *negative*
    // shoelace area in (x, z). Getting this backwards turns every roof and every metre of
    // carriageway inside out, and back-face culling makes it invisible rather than obviously
    // wrong. Locked here because five call sites depend on it.
    const a = at(0, 0, 0);
    const b = at(10, 0, 0);
    const c = at(0, 0, -10);
    const shoelace = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    expect(shoelace).toBeLessThan(0);
    expect(faceNormal(a, b, c).y).toBeGreaterThan(0);

    expect(faceNormal(a, c, b).y).toBeLessThan(0);
  });

  it('drops a degenerate triangle instead of emitting a NaN normal', () => {
    const builder = new MeshBuilder();
    // Three collinear points. With no NORMAL attribute the renderer would normalise a
    // zero-length cross product and shade the face with NaN, which reads as a black hole.
    expect(builder.addTriangle(at(0, 0, 0), at(5, 0, 0), at(10, 0, 0), RED)).toBe(false);
    expect(builder.addTriangle(at(1, 2, 3), at(1, 2, 3), at(4, 5, 6), RED)).toBe(false);
    expect(builder.isEmpty).toBe(true);
    expect(builder.vertexCount).toBe(0);
  });

  it('puts the degeneracy threshold at one square centimetre', () => {
    // The cross product's magnitude is twice the area, so the 2e-4 cutoff is 1 cm² — below
    // anything a player can see and far above f32 cancellation noise on tile-sized numbers.
    const sliver = (halfArea: number): boolean =>
      new MeshBuilder().addTriangle(at(0, 0, 0), at(1, 0, 0), at(0, 0, halfArea), RED);
    expect(sliver(1e-4)).toBe(false);
    expect(sliver(3e-4)).toBe(true);
  });

  it('records bounds in the precision it stores', () => {
    // The accessor min/max written into the glTF are these numbers, and a validator is
    // entitled to compare them against the f32 buffer they claim to bound.
    const builder = new MeshBuilder();
    builder.addTriangle(at(0.1, 0, 0), at(10.3, 4.7, 0), at(0.1, 0, -10.7), RED);
    const mesh = builder.build();

    expect(mesh.bounds.minX).toBe(Math.fround(0.1));
    expect(mesh.bounds.minX).not.toBe(0.1);
    expect(mesh.bounds.maxX).toBe(Math.fround(10.3));
    expect(mesh.bounds.maxY).toBe(Math.fround(4.7));
    expect(mesh.bounds.minZ).toBe(Math.fround(-10.7));
    expect(mesh.bounds.minY).toBe(0);
    expect(mesh.bounds.maxZ).toBe(0);

    for (let index = 0; index < mesh.positions.length; index += 3) {
      expect(mesh.positions[index]).toBeGreaterThanOrEqual(mesh.bounds.minX);
      expect(mesh.positions[index]).toBeLessThanOrEqual(mesh.bounds.maxX);
    }
  });

  it('adds a quad as two triangles and says how many survived', () => {
    const builder = new MeshBuilder();
    expect(builder.addQuad(at(0, 0, 0), at(10, 0, 0), at(10, 0, -10), at(0, 0, -10), RED)).toBe(2);
    expect(builder.triangleCount).toBe(2);
    expect(builder.vertexCount).toBe(6);

    // A wall of zero width — two coincident edges — is exactly what a footprint with a
    // duplicated vertex produces, and it contributes nothing.
    const collapsed = new MeshBuilder();
    expect(collapsed.addQuad(at(0, 0, 0), at(0, 0, 0), at(0, 10, 0), at(0, 10, 0), RED)).toBe(0);
    expect(collapsed.isEmpty).toBe(true);
  });

  it('keeps the half of a quad that is not degenerate', () => {
    // `a c d` survives when `a b c` collapses: b sits on the a–c line.
    const builder = new MeshBuilder();
    expect(builder.addQuad(at(0, 0, 0), at(5, 0, -5), at(10, 0, -10), at(10, 0, 0), RED)).toBe(1);
    expect(builder.triangleCount).toBe(1);
    expect([...builder.build().indices]).toEqual([0, 1, 2]);
  });

  it('is additive, not idempotent — build() reads the accumulator', () => {
    const builder = new MeshBuilder();
    builder.addTriangle(at(0, 0, 0), at(10, 0, 0), at(0, 0, -10), RED);
    const first = builder.build();
    builder.addTriangle(at(0, 0, 0), at(0, 0, -10), at(-10, 0, 0), BLUE);
    const second = builder.build();

    expect(first.triangleCount).toBe(1);
    expect(second.triangleCount).toBe(2);
    // The first snapshot owns its own arrays.
    expect(first.positions).toHaveLength(9);
  });
});

describe('unionBounds', () => {
  const groundFloor: MeshBounds = {
    minX: 0,
    minY: 0,
    minZ: -10,
    maxX: 10,
    maxY: 3,
    maxZ: 0,
  };
  const tower: MeshBounds = {
    minX: 4,
    minY: 3,
    minZ: -6,
    maxX: 8,
    maxY: 40,
    maxZ: -2,
  };

  it('takes the smaller minimum and the larger maximum on every axis', () => {
    expect(unionBounds(groundFloor, tower)).toEqual({
      minX: 0,
      minY: 0,
      minZ: -10,
      maxX: 10,
      maxY: 40,
      maxZ: 0,
    });
  });

  it('is commutative and absorbs a contained box', () => {
    expect(unionBounds(tower, groundFloor)).toEqual(unionBounds(groundFloor, tower));
    const inner: MeshBounds = { minX: 1, minY: 1, minZ: -9, maxX: 9, maxY: 2, maxZ: -1 };
    expect(unionBounds(groundFloor, inner)).toEqual(groundFloor);
  });
});

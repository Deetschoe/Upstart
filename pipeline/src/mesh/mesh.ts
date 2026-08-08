/**
 * Vertex accumulation.
 *
 * One buffer layout for everything the bake emits, because the art direction only needs
 * one: interleaved-by-attribute `POSITION` (f32 xyz) and `COLOR_0` (u8 rgba, normalised),
 * with u32 indices. No normals, no UVs, no tangents.
 *
 * ## Why there is no NORMAL attribute
 *
 * glTF 2.0 §3.7.2.1: "When normals are not specified, client implementations MUST calculate
 * flat normals and the provided tangents are ignored." Flat shading *is* the GTA III look
 * the engine already renders with (`MeshLambertMaterial`, `flatShading: true`), so the
 * correct normal buffer here is the absent one. It saves 12 bytes per vertex and one
 * accessor plus one bufferView per primitive, which at ~115 buildings a tile is real bytes.
 *
 * Lighting is therefore not a runtime concern for static geometry: the sun term is
 * evaluated per face at bake time and multiplied into `COLOR_0`.
 *
 * ## Coordinates here are absolute; the GLB's are not
 *
 * A `MeshBuilder` accumulates absolute local-frame metres, because that is the frame the
 * heightfield, the clipper and tile assignment all share, and re-basing per tile at four
 * call sites would be four chances to re-base twice.
 *
 * The GLB is written tile-relative. `TileManifest.originLocal` is documented in
 * `packages/shared/src/tile.ts` as the point "geometry inside the LOD assets is expressed
 * relative to", and that is a contract, not a hint. The single subtraction happens in
 * `gltf/document.ts` at the moment the position bytes are written.
 */

import { toFloat32 } from '../core/num.js';
import type { Rgb } from '../config/palette.js';

export interface MeshBounds {
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
}

export interface MeshData {
  readonly positions: Float32Array;
  readonly colours: Uint8Array;
  readonly indices: Uint32Array;
  readonly vertexCount: number;
  readonly triangleCount: number;
  readonly bounds: MeshBounds;
}

export interface Vertex3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Grows three parallel arrays and hands back a `MeshData`.
 *
 * Deliberately *not* vertex-deduplicating. Flat shading means adjacent faces need distinct
 * normals, and with no NORMAL attribute the renderer derives them per triangle — so sharing
 * a vertex between two faces of a building corner would be wrong, not merely wasteful. The
 * only thing dedup would save is the 16 bytes of a shared position and colour, and it would
 * cost the crisp edges the whole look depends on.
 */
export class MeshBuilder {
  private readonly positionValues: number[] = [];
  private readonly colourValues: number[] = [];
  private readonly indexValues: number[] = [];

  private minX = Number.POSITIVE_INFINITY;
  private minY = Number.POSITIVE_INFINITY;
  private minZ = Number.POSITIVE_INFINITY;
  private maxX = Number.NEGATIVE_INFINITY;
  private maxY = Number.NEGATIVE_INFINITY;
  private maxZ = Number.NEGATIVE_INFINITY;

  get vertexCount(): number {
    return this.positionValues.length / 3;
  }

  get triangleCount(): number {
    return this.indexValues.length / 3;
  }

  get isEmpty(): boolean {
    return this.indexValues.length === 0;
  }

  /** Appends one vertex and returns its index. */
  private push(vertex: Vertex3, colour: Rgb): number {
    // Rounding to f32 here rather than only at packing time means the bounds recorded in
    // the glTF accessor are the bounds of the values actually stored. A validator that
    // compares min/max against the buffer is entitled to expect that.
    const x = toFloat32(vertex.x);
    const y = toFloat32(vertex.y);
    const z = toFloat32(vertex.z);

    const index = this.positionValues.length / 3;
    this.positionValues.push(x, y, z);
    this.colourValues.push(colour.r, colour.g, colour.b, 255);

    if (x < this.minX) this.minX = x;
    if (y < this.minY) this.minY = y;
    if (z < this.minZ) this.minZ = z;
    if (x > this.maxX) this.maxX = x;
    if (y > this.maxY) this.maxY = y;
    if (z > this.maxZ) this.maxZ = z;

    return index;
  }

  /**
   * Appends a triangle with a single flat colour.
   *
   * Winding must already be correct for the frame: `(b−a) × (c−a)` points along +y for an
   * upward face, which in the (x, z) plane means a **negative** shoelace area. Degenerate
   * triangles are dropped rather than emitted, because a zero-area face with no NORMAL
   * attribute produces a NaN normal in the renderer.
   */
  addTriangle(a: Vertex3, b: Vertex3, c: Vertex3, colour: Rgb): boolean {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    // Twice the area. 1 cm² is well below anything visible and well above f32 noise.
    if (Math.hypot(nx, ny, nz) < 2e-4) return false;

    this.indexValues.push(this.push(a, colour), this.push(b, colour), this.push(c, colour));
    return true;
  }

  /** Two triangles, `a b c` and `a c d`. Vertices must be given in winding order. */
  addQuad(a: Vertex3, b: Vertex3, c: Vertex3, d: Vertex3, colour: Rgb): number {
    let added = 0;
    if (this.addTriangle(a, b, c, colour)) added += 1;
    if (this.addTriangle(a, c, d, colour)) added += 1;
    return added;
  }

  build(): MeshData {
    const vertexCount = this.positionValues.length / 3;
    if (vertexCount === 0) {
      return {
        positions: new Float32Array(0),
        colours: new Uint8Array(0),
        indices: new Uint32Array(0),
        vertexCount: 0,
        triangleCount: 0,
        bounds: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
      };
    }
    return {
      positions: Float32Array.from(this.positionValues),
      colours: Uint8Array.from(this.colourValues),
      indices: Uint32Array.from(this.indexValues),
      vertexCount,
      triangleCount: this.indexValues.length / 3,
      bounds: {
        minX: this.minX,
        minY: this.minY,
        minZ: this.minZ,
        maxX: this.maxX,
        maxY: this.maxY,
        maxZ: this.maxZ,
      },
    };
  }
}

/** Union of two bounds. Used to compute a whole-tile box from its parts. */
export function unionBounds(a: MeshBounds, b: MeshBounds): MeshBounds {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    minZ: Math.min(a.minZ, b.minZ),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
    maxZ: Math.max(a.maxZ, b.maxZ),
  };
}

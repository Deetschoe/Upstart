/**
 * Building one skinned mesh out of many small lofted pieces.
 *
 * Every shape on a character — a skull, a sleeve, a hat brim — is a grid of points, so that is
 * the only primitive. Everything lands in one buffer because the draw call is the scarce
 * thing here, not the vertex.
 */

import { BufferAttribute, type BufferGeometry, Color, Vector3 } from 'three';

/** Up to four bones and how much of each, reused for every vertex. */
export class Influences {
  readonly bones: number[] = [];
  readonly weights: number[] = [];

  reset(): void {
    this.bones.length = 0;
    this.weights.length = 0;
  }

  add(bone: number, weight: number): void {
    if (weight <= 0.001) return;
    const existing = this.bones.indexOf(bone);
    if (existing >= 0) {
      this.weights[existing] = (this.weights[existing] ?? 0) + weight;
      return;
    }
    if (this.bones.length < 4) {
      this.bones.push(bone);
      this.weights.push(weight);
      return;
    }
    // The GPU reads four. A fifth replaces the weakest rather than being the one ignored.
    let weakest = 0;
    for (let index = 1; index < 4; index += 1) {
      if ((this.weights[index] ?? 0) < (this.weights[weakest] ?? 0)) weakest = index;
    }
    if ((this.weights[weakest] ?? 0) < weight) {
      this.bones[weakest] = bone;
      this.weights[weakest] = weight;
    }
  }
}

export type SkinAt = (point: Vector3, row: number, column: number, out: Influences) => void;
export type Uv = readonly [number, number];

export interface GridSpec {
  /** Quads along each direction, so a grid has `rows + 1` by `columns + 1` points. */
  readonly rows: number;
  readonly columns: number;
  /** The last column is the first one again, and the seam between them must not show. */
  readonly closed?: boolean;
  /**
   * Counter-clockwise from outside when rows climb and columns run front to the character's
   * left. A grid built in the other sense says so here, or it is lit from the inside.
   */
  readonly flip?: boolean;
  at(row: number, column: number, out: Vector3): void;
  /**
   * Adjusts a finished normal. Two pieces that run through each other stay two pieces, but
   * where they agree on the normal the light crosses the join without noticing it.
   */
  readonly soften?: (point: Vector3, normal: Vector3) => void;
  readonly skin: SkinAt;
  readonly colour: Color | ((row: number, column: number, out: Color) => void);
  readonly uv: Uv | ((row: number, column: number) => Uv);
}

export interface MeshBuilder {
  grid(spec: GridSpec): void;
  readonly triangles: number;
  readonly vertices: number;
  /** Writes into `target`, reusing its buffers when they are the right size. */
  write(target: BufferGeometry): void;
}

function put(
  target: BufferGeometry,
  name: string,
  source: readonly number[],
  itemSize: number,
  make: (length: number) => Float32Array | Uint8Array,
): void {
  const existing = target.getAttribute(name);
  if (existing instanceof BufferAttribute && existing.array.length === source.length) {
    existing.array.set(source);
    existing.needsUpdate = true;
    return;
  }
  const array = make(source.length);
  array.set(source);
  target.setAttribute(name, new BufferAttribute(array, itemSize));
}

export function createMeshBuilder(): MeshBuilder {
  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const point = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const tint = new Color();
  const influences = new Influences();

  const read = (index: number, out: Vector3): Vector3 =>
    out.set(
      positions[index * 3] ?? 0,
      positions[index * 3 + 1] ?? 0,
      positions[index * 3 + 2] ?? 0,
    );
  const addNormal = (index: number, normal: Vector3): void => {
    normals[index * 3] = (normals[index * 3] ?? 0) + normal.x;
    normals[index * 3 + 1] = (normals[index * 3 + 1] ?? 0) + normal.y;
    normals[index * 3 + 2] = (normals[index * 3 + 2] ?? 0) + normal.z;
  };
  const readNormal = (index: number, out: Vector3): Vector3 =>
    out.set(normals[index * 3] ?? 0, normals[index * 3 + 1] ?? 0, normals[index * 3 + 2] ?? 0);
  const writeNormal = (index: number, normal: Vector3): void => {
    normals[index * 3] = normal.x;
    normals[index * 3 + 1] = normal.y;
    normals[index * 3 + 2] = normal.z;
  };

  /** Area-weighted, so a sliver never tilts its neighbour. Zero-area ones are not kept. */
  function triangle(i: number, j: number, k: number): void {
    read(i, a);
    read(j, b).sub(a);
    read(k, c).sub(a);
    b.cross(c);
    if (b.lengthSq() < 1e-16) return;
    indices.push(i, j, k);
    addNormal(i, b);
    addNormal(j, b);
    addNormal(k, b);
  }

  function weldRow(first: number, columns: number): void {
    read(first, a);
    for (let column = 1; column <= columns; column += 1) {
      if (read(first + column, b).distanceToSquared(a) > 1e-10) return;
    }
    c.set(0, 0, 0);
    for (let column = 0; column <= columns; column += 1) c.add(readNormal(first + column, b));
    for (let column = 0; column <= columns; column += 1) writeNormal(first + column, c);
  }

  return {
    grid(spec: GridSpec): void {
      const { rows, columns } = spec;
      const start = positions.length / 3;
      const stride = columns + 1;
      for (let row = 0; row <= rows; row += 1) {
        for (let column = 0; column <= columns; column += 1) {
          const from = spec.closed === true && column === columns ? 0 : column;
          spec.at(row, from, point);
          positions.push(point.x, point.y, point.z);
          normals.push(0, 0, 0);
          if (spec.colour instanceof Color) {
            tint.copy(spec.colour);
          } else {
            spec.colour(row, from, tint);
          }
          colours.push(tint.r, tint.g, tint.b);
          const uv = typeof spec.uv === 'function' ? spec.uv(row, column) : spec.uv;
          uvs.push(uv[0], uv[1]);
          influences.reset();
          spec.skin(point, row, from, influences);
          let total = 0;
          for (const weight of influences.weights) total += weight;
          for (let slot = 0; slot < 4; slot += 1) {
            skinIndices.push(influences.bones[slot] ?? 0);
            skinWeights.push(
              total > 0 ? (influences.weights[slot] ?? 0) / total : slot === 0 ? 1 : 0,
            );
          }
        }
      }
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const i = start + row * stride + column;
          const j = i + 1;
          const k = i + stride;
          const l = k + 1;
          if (spec.flip === true) {
            triangle(i, l, j);
            triangle(i, k, l);
          } else {
            triangle(i, j, l);
            triangle(i, l, k);
          }
        }
      }
      if (spec.closed === true) {
        for (let row = 0; row <= rows; row += 1) {
          const first = start + row * stride;
          readNormal(first, a).add(readNormal(first + columns, b));
          writeNormal(first, a);
          writeNormal(first + columns, a);
        }
      }
      weldRow(start, columns);
      weldRow(start + rows * stride, columns);
      for (let index = start; index < positions.length / 3; index += 1) {
        readNormal(index, a).normalize();
        if (spec.soften !== undefined) spec.soften(read(index, b), a);
        writeNormal(index, a.normalize());
      }
    },

    get triangles(): number {
      return indices.length / 3;
    },
    get vertices(): number {
      return positions.length / 3;
    },

    write(target: BufferGeometry): void {
      const floats = (length: number): Float32Array => new Float32Array(length);
      // `needsUpdate` cannot grow a GPU buffer, so a different size means new attributes, and
      // the old buffers have to be freed first or every slider event leaks a set of them.
      const sized = target.getAttribute('position');
      if (sized !== undefined && sized.array.length !== positions.length) target.dispose();
      put(target, 'position', positions, 3, floats);
      put(target, 'normal', normals, 3, floats);
      put(target, 'color', colours, 3, floats);
      put(target, 'uv', uvs, 2, floats);
      put(target, 'skinIndex', skinIndices, 4, (length) => new Uint8Array(length));
      put(target, 'skinWeight', skinWeights, 4, floats);
      const index = target.getIndex();
      if (index !== null && index.array.length === indices.length) {
        index.array.set(indices);
        index.needsUpdate = true;
      } else {
        target.setIndex(new BufferAttribute(new Uint16Array(indices), 1));
      }
    },
  };
}

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
export const mix = (from: number, to: number, t: number): number => from + (to - from) * t;

/** 0 below `from`, 1 above `to`, eased between. */
export function smooth(from: number, to: number, value: number): number {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** A slider's 0 / 0.5 / 1 as three authored values, so the middle is never a compromise. */
export function slide(value: number, low: number, middle: number, high: number): number {
  return value < 0.5 ? mix(low, middle, value * 2) : mix(middle, high, value * 2 - 1);
}

export type Knot = readonly [number, number];

/** A smooth curve through its knots, which must be in ascending order. Flat beyond the ends. */
export function curve(knots: readonly Knot[]): (x: number) => number {
  const slopeAt = (index: number): number => {
    const before = knots[Math.max(0, index - 1)];
    const after = knots[Math.min(knots.length - 1, index + 1)];
    if (before === undefined || after === undefined || after[0] === before[0]) return 0;
    return (after[1] - before[1]) / (after[0] - before[0]);
  };
  const slopes = knots.map((_, index) => slopeAt(index));
  const first = knots[0] ?? [0, 0];
  const last = knots[knots.length - 1] ?? first;
  return (x) => {
    if (x <= first[0]) return first[1];
    if (x >= last[0]) return last[1];
    let index = 0;
    while (index < knots.length - 2 && x > (knots[index + 1]?.[0] ?? Infinity)) index += 1;
    const from = knots[index] ?? first;
    const to = knots[index + 1] ?? last;
    const span = to[0] - from[0];
    const t = (x - from[0]) / span;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * from[1] +
      (t3 - 2 * t2 + t) * span * (slopes[index] ?? 0) +
      (3 * t2 - 2 * t3) * to[1] +
      (t3 - t2) * span * (slopes[index + 1] ?? 0)
    );
  };
}

/**
 * The road as it is drawn, for setting wheels on.
 *
 * What the player walks on in San Francisco is a grid of flat two-metre steps, each as high as
 * the highest thing in it. That is right for feet and for walls, and it stood every wheel up to
 * a third of a metre off the street the eye sees. So wheels ask the triangles instead. The city
 * is far too big to search for each of them, but a car only ever needs the few under it: the
 * first question about a square sorts that square's triangles into small cells, and every one
 * after that looks through a handful.
 */

import { LOD, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';

import { CitySquare } from '../world/sf-facing.js';

const CELL_M = 8;
/** What stands this far over the street is a roof or a car park, and this far under it a cellar. */
const ABOVE_M = 0.45;
const BELOW_M = 1.4;
/** Steeper than this is a wall. The y of a unit normal. */
const FLATTEST = 0.6;

export interface RoadSurface {
  /** The highest drawn ground close to `nearY`, or null where nothing is drawn there. */
  heightAt(x: number, z: number, nearY: number): number | null;
}

interface Square {
  readonly mesh: Mesh;
  /** Not `mesh.geometry`: a square far off is drawn without what faces away, streets included. */
  readonly whole: BufferGeometry;
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
  cells: Cells | null;
}

interface Cells {
  readonly columns: number;
  /** x, y, z of the three corners of every triangle that faces up. */
  readonly corners: Float32Array;
  /** Where each cell's triangles start in `members`, and one more for the end. */
  readonly starts: Uint32Array;
  readonly members: Uint32Array;
}

/** The meshes at full detail, whichever copies happen to be on screen. */
function squaresOf(root: Object3D): Square[] {
  const squares: Square[] = [];
  root.updateMatrixWorld();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const { parent } = node;
    if (parent instanceof LOD && parent.levels[0]?.object !== node) return;
    const whole = parent instanceof CitySquare ? parent.wholeOf(node) : node.geometry;
    whole.computeBoundingBox();
    const box = whole.boundingBox?.clone().applyMatrix4(node.matrixWorld);
    if (box === undefined) return;
    const { min, max } = box;
    squares.push({
      mesh: node,
      whole,
      minX: min.x,
      minZ: min.z,
      maxX: max.x,
      maxZ: max.z,
      cells: null,
    });
  });
  return squares;
}

function sort(square: Square): Cells {
  const { mesh, whole, minX, minZ } = square;
  const position = whole.getAttribute('position');
  const index = whole.getIndex();
  const count = index?.count ?? position.count;
  const points = new Float32Array(position.count * 3);
  const at = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    at.fromBufferAttribute(position, i)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(points, i * 3);
  }
  const corners = new Float32Array(count * 3);
  let used = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = (index?.getX(i) ?? i) * 3;
    const b = (index?.getX(i + 1) ?? i + 1) * 3;
    const c = (index?.getX(i + 2) ?? i + 2) * 3;
    const abX = (points[b] ?? 0) - (points[a] ?? 0);
    const abY = (points[b + 1] ?? 0) - (points[a + 1] ?? 0);
    const abZ = (points[b + 2] ?? 0) - (points[a + 2] ?? 0);
    const acX = (points[c] ?? 0) - (points[a] ?? 0);
    const acY = (points[c + 1] ?? 0) - (points[a + 1] ?? 0);
    const acZ = (points[c + 2] ?? 0) - (points[a + 2] ?? 0);
    const upX = abY * acZ - abZ * acY;
    const upY = abZ * acX - abX * acZ;
    const upZ = abX * acY - abY * acX;
    if (!(upY > FLATTEST * Math.hypot(upX, upY, upZ))) continue;
    for (const corner of [a, b, c]) {
      corners.set(points.subarray(corner, corner + 3), used);
      used += 3;
    }
  }

  const columns = Math.max(1, Math.ceil((square.maxX - minX) / CELL_M));
  const rows = Math.max(1, Math.ceil((square.maxZ - minZ) / CELL_M));
  const column = (x: number): number =>
    Math.min(columns - 1, Math.max(0, Math.floor((x - minX) / CELL_M)));
  const row = (z: number): number =>
    Math.min(rows - 1, Math.max(0, Math.floor((z - minZ) / CELL_M)));
  const eachCell = (from: number, visit: (cell: number) => void): void => {
    const x0 = corners[from] ?? 0;
    const x1 = corners[from + 3] ?? 0;
    const x2 = corners[from + 6] ?? 0;
    const z0 = corners[from + 2] ?? 0;
    const z1 = corners[from + 5] ?? 0;
    const z2 = corners[from + 8] ?? 0;
    const lastColumn = column(Math.max(x0, x1, x2));
    const lastRow = row(Math.max(z0, z1, z2));
    for (let r = row(Math.min(z0, z1, z2)); r <= lastRow; r += 1) {
      for (let c = column(Math.min(x0, x1, x2)); c <= lastColumn; c += 1) visit(r * columns + c);
    }
  };

  const starts = new Uint32Array(columns * rows + 1);
  for (let from = 0; from < used; from += 9) {
    eachCell(from, (cell) => (starts[cell + 1] = (starts[cell + 1] ?? 0) + 1));
  }
  for (let i = 1; i < starts.length; i += 1) starts[i] = (starts[i] ?? 0) + (starts[i - 1] ?? 0);
  const members = new Uint32Array(starts[starts.length - 1] ?? 0);
  const next = starts.slice();
  for (let from = 0; from < used; from += 9) {
    eachCell(from, (cell) => {
      const slot = next[cell] ?? 0;
      members[slot] = from;
      next[cell] = slot + 1;
    });
  }
  return { columns, corners: corners.slice(0, used), starts, members };
}

/** Height of the plane of one triangle at a point, or null outside it. */
function heightIn(corners: Float32Array, from: number, x: number, z: number): number | null {
  const ax = corners[from] ?? 0;
  const az = corners[from + 2] ?? 0;
  const bx = (corners[from + 3] ?? 0) - ax;
  const bz = (corners[from + 5] ?? 0) - az;
  const cx = (corners[from + 6] ?? 0) - ax;
  const cz = (corners[from + 8] ?? 0) - az;
  const area = bx * cz - bz * cx;
  if (area === 0) return null;
  const px = x - ax;
  const pz = z - az;
  const u = (px * cz - pz * cx) / area;
  const v = (bx * pz - bz * px) / area;
  // A hair over the edge still counts, so there is no crack between two of them.
  if (u < -1e-3 || v < -1e-3 || u + v > 1.001) return null;
  const ay = corners[from + 1] ?? 0;
  return ay + u * ((corners[from + 4] ?? 0) - ay) + v * ((corners[from + 7] ?? 0) - ay);
}

/** @param city Whatever is drawn right now, or null while there is no such city. */
export function createRoadSurface(city: () => Object3D | null): RoadSurface {
  let known: Object3D | null = null;
  let squares: Square[] = [];

  return {
    heightAt(x, z, nearY): number | null {
      const root = city();
      if (root !== known) {
        known = root;
        squares = root === null ? [] : squaresOf(root);
      }
      let best: number | null = null;
      for (const square of squares) {
        if (x < square.minX || x > square.maxX || z < square.minZ || z > square.maxZ) continue;
        const { columns, corners, starts, members } = (square.cells ??= sort(square));
        const column = Math.min(columns - 1, Math.floor((x - square.minX) / CELL_M));
        const rows = (starts.length - 1) / columns;
        const row = Math.min(rows - 1, Math.floor((z - square.minZ) / CELL_M));
        const cell = row * columns + column;
        const end = starts[cell + 1] ?? 0;
        for (let i = starts[cell] ?? 0; i < end; i += 1) {
          const y = heightIn(corners, members[i] ?? 0, x, z);
          if (y === null || y > nearY + ABOVE_M || y < nearY - BELOW_M) continue;
          if (best === null || y > best) best = y;
        }
      }
      return best;
    },
  };
}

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

import { LOD, Mesh, type BufferGeometry, type Object3D } from 'three';

import type { NearSquares } from '../outer/city.js';
import { CitySquare, squaresReplaced } from '../world/sf-facing.js';
import { openPacked } from '../world/sf-packed.js';
import { isFarthest } from '../world/sf-squares.js';

const CELL_M = 8;
/** What stands this far over the street is a roof or a car park, and this far under it a cellar. */
const ABOVE_M = 0.45;
const BELOW_M = 1.4;
/** Steeper than this is a wall. The y of a unit normal. */
const FLATTEST = 0.6;
/** How far ahead squares are sorted: past where traffic touches the road, and a bit of road. */
const AHEAD_M = 220;

export interface RoadSurface {
  /** The highest drawn ground close to `nearY`, or null where nothing is drawn there. */
  heightAt(x: number, z: number, nearY: number): number | null;
  /**
   * Sorts one square that somebody going from here may soon ask about, if there is one, so that
   * the first car to reach it does not have to. @returns Whether there was one.
   */
  prepare(x: number, z: number): boolean;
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
    // Alone in its square it stands in for one that will be `streamed`, and has no streets of its own.
    if (parent instanceof CitySquare && isFarthest(node)) return;
    const whole = parent instanceof CitySquare ? parent.wholeOf(node) : node.geometry;
    const square = squareOf(node, whole);
    if (square !== null) squares.push(square);
  });
  return squares;
}

function squareOf(mesh: Mesh, whole: BufferGeometry): Square | null {
  if (whole.boundingBox === null) whole.computeBoundingBox();
  const box = whole.boundingBox?.clone().applyMatrix4(mesh.matrixWorld);
  if (box === undefined) return null;
  const { min, max } = box;
  return { mesh, whole, minX: min.x, minZ: min.z, maxX: max.x, maxZ: max.z, cells: null };
}

/** Every corner of a square, where it stands in the world. */
function standingPoints({ mesh, whole }: Square): Float32Array {
  openPacked(whole);
  const position = whole.getAttribute('position');
  const points = new Float32Array(position.count * 3);
  // Written out, because three's own way through a vector is several times slower, and this is
  // done in the middle of a drive.
  const { elements } = mesh.matrixWorld;
  const [m0 = 0, m1 = 0, m2 = 0, , m4 = 0, m5 = 0, m6 = 0, , m8 = 0, m9 = 0, m10 = 0] = elements;
  const [m12 = 0, m13 = 0, m14 = 0] = elements.slice(12);
  for (let i = 0, to = 0; i < position.count; i += 1, to += 3) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    points[to] = m0 * x + m4 * y + m8 * z + m12;
    points[to + 1] = m1 * x + m5 * y + m9 * z + m13;
    points[to + 2] = m2 * x + m6 * y + m10 * z + m14;
  }
  return points;
}

/** The corners of every triangle that faces up, one triangle after the other. */
function flatOnes(square: Square): Float32Array {
  const points = standingPoints(square);
  const index = square.whole.getIndex()?.array;
  const count = index?.length ?? points.length / 3;
  const corners = new Float32Array(count * 3);
  let used = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = (index === undefined ? i : (index[i] ?? 0)) * 3;
    const b = (index === undefined ? i + 1 : (index[i + 1] ?? 0)) * 3;
    const c = (index === undefined ? i + 2 : (index[i + 2] ?? 0)) * 3;
    const ax = points[a] ?? 0;
    const ay = points[a + 1] ?? 0;
    const az = points[a + 2] ?? 0;
    const bx = points[b] ?? 0;
    const by = points[b + 1] ?? 0;
    const bz = points[b + 2] ?? 0;
    const cx = points[c] ?? 0;
    const cy = points[c + 1] ?? 0;
    const cz = points[c + 2] ?? 0;
    const upX = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const upY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const upZ = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!(upY > 0 && upY > FLATTEST * Math.sqrt(upX * upX + upY * upY + upZ * upZ))) continue;
    corners[used] = ax;
    corners[used + 1] = ay;
    corners[used + 2] = az;
    corners[used + 3] = bx;
    corners[used + 4] = by;
    corners[used + 5] = bz;
    corners[used + 6] = cx;
    corners[used + 7] = cy;
    corners[used + 8] = cz;
    used += 9;
  }
  return corners.slice(0, used);
}

function sort(square: Square): Cells {
  const { minX, minZ } = square;
  const corners = flatOnes(square);
  const columns = Math.max(1, Math.ceil((square.maxX - minX) / CELL_M));
  const rows = Math.max(1, Math.ceil((square.maxZ - minZ) / CELL_M));
  const cellAlong = (metres: number, cells: number): number =>
    Math.min(cells - 1, Math.max(0, Math.floor(metres / CELL_M)));

  // Which cells each triangle lies in: first and last column, first and last row.
  const triangles = corners.length / 9;
  const spans = new Uint16Array(triangles * 4);
  const starts = new Uint32Array(columns * rows + 1);
  for (let t = 0, at = 0, to = 0; t < triangles; t += 1, at += 9, to += 4) {
    const x0 = (corners[at] ?? 0) - minX;
    const x1 = (corners[at + 3] ?? 0) - minX;
    const x2 = (corners[at + 6] ?? 0) - minX;
    const z0 = (corners[at + 2] ?? 0) - minZ;
    const z1 = (corners[at + 5] ?? 0) - minZ;
    const z2 = (corners[at + 8] ?? 0) - minZ;
    const c0 = cellAlong(Math.min(x0, x1, x2), columns);
    const c1 = cellAlong(Math.max(x0, x1, x2), columns);
    const r0 = cellAlong(Math.min(z0, z1, z2), rows);
    const r1 = cellAlong(Math.max(z0, z1, z2), rows);
    spans[to] = c0;
    spans[to + 1] = c1;
    spans[to + 2] = r0;
    spans[to + 3] = r1;
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const cell = r * columns + c + 1;
        starts[cell] = (starts[cell] ?? 0) + 1;
      }
    }
  }
  for (let i = 1; i < starts.length; i += 1) starts[i] = (starts[i] ?? 0) + (starts[i - 1] ?? 0);

  const members = new Uint32Array(starts[starts.length - 1] ?? 0);
  const next = starts.slice();
  for (let t = 0, to = 0; t < triangles; t += 1, to += 4) {
    const c1 = spans[to + 1] ?? 0;
    const r1 = spans[to + 3] ?? 0;
    for (let r = spans[to + 2] ?? 0; r <= r1; r += 1) {
      for (let c = spans[to] ?? 0; c <= c1; c += 1) {
        const cell = r * columns + c;
        const slot = next[cell] ?? 0;
        members[slot] = t * 9;
        next[cell] = slot + 1;
      }
    }
  }
  return { columns, corners, starts, members };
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

/**
 * @param city Whatever is drawn right now, or null while there is no such city.
 * @param streamed What has been put up in it and round it so far. See `outer/city.ts` and `world/sf-close.ts`.
 */
export function createRoadSurface(
  city: () => Object3D | null,
  streamed: () => readonly NearSquares[] = () => [],
): RoadSurface {
  let known: Object3D | null = null;
  let fixed: Square[] = [];
  let squares: Square[] = [];
  const passing = new Map<Mesh, Square>();
  let version = 0;
  let replaced = squaresReplaced();

  /** Measures anew what is drawn from other triangles than it was. */
  function follow(square: Square): Square {
    const { parent } = square.mesh;
    const whole = parent instanceof CitySquare ? parent.wholeOf(square.mesh) : square.whole;
    return whole === square.whole ? square : (squareOf(square.mesh, whole) ?? square);
  }

  /** Whatever city there is by now. */
  function look(): void {
    const root = city();
    const near = streamed();
    if (replaced !== squaresReplaced()) {
      replaced = squaresReplaced();
      fixed = fixed.map(follow);
      for (const [mesh, square] of passing) passing.set(mesh, follow(square));
      squares = [...fixed, ...passing.values()];
    }
    const now = near.reduce((sum, one) => sum + one.version, 0);
    if (root === known && now === version) return;
    if (root !== known) fixed = root === null ? [] : squaresOf(root);
    known = root;
    version = now;
    for (const mesh of passing.keys()) {
      if (!near.some(({ meshes }) => meshes.has(mesh))) passing.delete(mesh);
    }
    for (const mesh of near.flatMap(({ meshes }) => [...meshes])) {
      if (passing.has(mesh)) continue;
      const { parent } = mesh;
      const square = squareOf(
        mesh,
        parent instanceof CitySquare ? parent.wholeOf(mesh) : mesh.geometry,
      );
      if (square !== null) passing.set(mesh, square);
    }
    squares = [...fixed, ...passing.values()];
  }

  return {
    prepare(x, z): boolean {
      look();
      let nearest: Square | null = null;
      let nearestM = AHEAD_M;
      for (const square of squares) {
        if (square.cells !== null) continue;
        const dx = Math.max(square.minX - x, 0, x - square.maxX);
        const dz = Math.max(square.minZ - z, 0, z - square.maxZ);
        const away = Math.max(dx, dz);
        if (away < nearestM) [nearest, nearestM] = [square, away];
      }
      if (nearest === null) return false;
      nearest.cells = sort(nearest);
      return true;
    },
    heightAt(x, z, nearY): number | null {
      look();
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

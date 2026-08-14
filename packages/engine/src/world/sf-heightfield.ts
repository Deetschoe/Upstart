/**
 * A height grid baked from the San Francisco model, so the ground can be sampled in O(1).
 *
 * ## Why this exists
 *
 * The obvious way to find the ground under a character is to cast a ray down at the model
 * and take the first hit. That is what `/sf` did, and it cost **58–92 ms per probe**. The
 * runtime takes two of those a frame — one for the character, one to sit the car on the road
 * — so entering San Francisco dropped the game to about five frames a second, and a descent
 * at five frames a second reads as falling through the floor.
 *
 * The reason is worth writing down, because the fix that failed is the obvious one. The
 * export is 47 meshes, and prefiltering them by their world-space XZ box looks like it should
 * cut the work by an order of magnitude. Measured, it cuts nothing: the meshes are split by
 * material rather than by place, and **every one of them spans 58–99% of the city**, so 39 of
 * 47 are candidates over any point you stand on. There is no spatial structure in this asset
 * to exploit, and adding one costs more than baking the answer.
 *
 * So the answer is baked. One pass over the model's 1.59 M triangles fills a grid with the
 * highest surface in each cell — 250 ms, once, against a download that takes seconds — and
 * every probe after that is two multiplies and an array read.
 *
 * ## What a cell holds
 *
 * The **highest** surface, not the lowest. A roof counts as ground: walk onto a building and
 * you are on it, which is the same choice the tiled city's raycast probe already makes.
 *
 * ## What this is not
 *
 * It is not a collision mesh, and it cannot describe an overhang: a cell is one number, so
 * the underside of a bridge does not exist and you stand on the deck. For a viewer you fly
 * into, land on and walk around, that is the right trade — see `docs/SF-TERRAIN-IMPORT.md`
 * for the tiled bake that would not have to make it.
 */

import { Box3, Mesh, Vector3, type Object3D } from 'three';

/**
 * Grid resolution, metres.
 *
 * A San Francisco street is about 20 m building face to building face and a sidewalk about
 * 4 m, so 4 m cells put two or three cells across a pavement — enough that a street reads as
 * flat and a kerb does not become a wall. It is also what sets the cost: 4 m over
 * 6.8 × 4.8 km is 2.05 M cells and 8.2 MB of `Float32Array`, against a model that is already
 * hundreds of megabytes resident. Halving it to 2 m would quadruple that for detail no
 * character controller with a 0.35 m radius can feel.
 */
export const SF_CELL_M = 4;

/**
 * How far a character may climb in one step before the ground counts as a wall.
 *
 * A kerb is 0.15 m and a stair tread 0.18 m, both of which have to be walkable or every
 * pavement in the city becomes a fence. A storey is 3 m and must not be. 0.7 m is the usual
 * character-controller answer between the two, and it also lets the steeper hills be walked
 * up rather than climbed: at 4 m cells, 0.7 m of rise is a 10° slope.
 */
export const SF_STEP_M = 0.7;

export interface SfHeightfield {
  readonly cellM: number;
  readonly minX: number;
  readonly minZ: number;
  readonly cols: number;
  readonly rows: number;
  /** Highest surface under a point, engine metres. Clamped to the grid off the edges. */
  heightAt(x: number, z: number): number;
  /** What the grid cost to hold, for the debug overlay's memory line. */
  readonly bytes: number;
}

/** A point in the XZ plane. Deliberately not `Vector3`: nothing here has a height. */
export interface SfWalkPoint {
  readonly x: number;
  readonly z: number;
}

/**
 * Bakes the grid.
 *
 * The pass is per-triangle rather than per-vertex because a triangle spanning several cells
 * has to raise all of them — terrain triangles in this export run to tens of metres, and
 * splatting only at the corners would leave holes in the middle of every hillside.
 *
 * Each cell takes the triangle's **highest** corner rather than an interpolated surface. That
 * over-reports by at most the fall across one cell, which on a 10° slope is 0.7 m and on a
 * roof edge is the roof: a character stands a few centimetres proud of a steep hill rather
 * than sinking into it, and sinking is the failure that is actually visible.
 */
export function bakeSfHeightfield(root: Object3D, cellM: number = SF_CELL_M): SfHeightfield {
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(root);
  const minX = box.min.x;
  const minZ = box.min.z;
  // `+ 1` so a point exactly on the far edge has a cell rather than falling off the end.
  const cols = Math.ceil((box.max.x - minX) / cellM) + 1;
  const rows = Math.ceil((box.max.z - minZ) / cellM) + 1;

  const height = new Float32Array(cols * rows);
  // `-Infinity` marks "no triangle reached this cell", which is a different thing from "sea
  // level" and has to stay tellable apart until the fill below resolves it.
  height.fill(Number.NEGATIVE_INFINITY);

  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();

  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const position = node.geometry.getAttribute('position');
    const index = node.geometry.getIndex();
    const matrix = node.matrixWorld;
    const count = index === null ? position.count : index.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const i0 = index === null ? i : index.getX(i);
      const i1 = index === null ? i + 1 : index.getX(i + 1);
      const i2 = index === null ? i + 2 : index.getX(i + 2);
      a.fromBufferAttribute(position, i0).applyMatrix4(matrix);
      b.fromBufferAttribute(position, i1).applyMatrix4(matrix);
      c.fromBufferAttribute(position, i2).applyMatrix4(matrix);
      const y = Math.max(a.y, b.y, c.y);
      const colFrom = Math.floor((Math.min(a.x, b.x, c.x) - minX) / cellM);
      const colTo = Math.floor((Math.max(a.x, b.x, c.x) - minX) / cellM);
      const rowFrom = Math.floor((Math.min(a.z, b.z, c.z) - minZ) / cellM);
      const rowTo = Math.floor((Math.max(a.z, b.z, c.z) - minZ) / cellM);
      for (let row = rowFrom; row <= rowTo; row++) {
        const base = row * cols;
        for (let col = colFrom; col <= colTo; col++) {
          const cell = base + col;
          if (height[cell]! < y) {
            height[cell] = y;
          }
        }
      }
    }
  });

  fillGaps(height, cols, rows);

  return {
    cellM,
    minX,
    minZ,
    cols,
    rows,
    bytes: height.byteLength,
    heightAt(x: number, z: number): number {
      // Clamped rather than returning a sentinel. Flying out past the last mesh and having
      // the floor vanish is the bug this whole module exists to stop, and the edge of the
      // export is the coast: holding the last known height is the least surprising answer.
      const col = clampIndex(Math.round((x - minX) / cellM), cols);
      const row = clampIndex(Math.round((z - minZ) / cellM), rows);
      return height[row * cols + col]!;
    },
  };
}

function clampIndex(value: number, length: number): number {
  return value < 0 ? 0 : value >= length ? length - 1 : value;
}

/**
 * Gives the cells no triangle covered a height taken from their neighbours.
 *
 * About 0.1% of the grid — 2,900 cells of 2.05 M — is missed, because a triangle smaller than
 * a cell can fall between two sample points. Left at `-Infinity` those cells are a hole in the
 * pavement that swallows anyone who walks over them, so they are grown in from whatever
 * surrounds them.
 *
 * Iterative dilation over a worklist rather than a flood fill: the holes are single cells in
 * an otherwise solid grid, so almost all of them are resolved by the first pass, and walking
 * a 2.05 M-cell array repeatedly to find 2,900 of them is the part worth avoiding.
 */
function fillGaps(height: Float32Array, cols: number, rows: number): void {
  let pending: number[] = [];
  for (let cell = 0; cell < height.length; cell++) {
    if (height[cell] === Number.NEGATIVE_INFINITY) {
      pending.push(cell);
    }
  }
  // A hole wider than this is not a sampling gap, it is genuinely off the model — the far
  // corners of the grid's bounding box are bay, not city. Those settle at sea level.
  const MAX_PASSES = 8;
  for (let pass = 0; pass < MAX_PASSES && pending.length > 0; pass++) {
    const stillEmpty: number[] = [];
    for (const cell of pending) {
      const col = cell % cols;
      const row = (cell - col) / cols;
      let best = Number.NEGATIVE_INFINITY;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const r = row + dr;
          const c = col + dc;
          if (r < 0 || r >= rows || c < 0 || c >= cols) {
            continue;
          }
          const neighbour = height[r * cols + c]!;
          if (neighbour > best) {
            best = neighbour;
          }
        }
      }
      if (best === Number.NEGATIVE_INFINITY) {
        stillEmpty.push(cell);
      } else {
        height[cell] = best;
      }
    }
    pending = stillEmpty;
  }
  for (const cell of pending) {
    height[cell] = 0;
  }
}

/**
 * Slides a walker along whatever the grid says is too tall to step onto.
 *
 * This is what makes San Francisco's buildings solid. The model carries no footprints — the
 * tiled city's blockers are baked by the pipeline and there is no bake under this — so the
 * only thing that knows where a wall is, is the fact that the ground is suddenly three metres
 * higher. A cell more than {@link SF_STEP_M} above the character's feet is a wall.
 *
 * Axis-separated so that walking into a building at an angle slides along it rather than
 * stopping dead: the diagonal is refused, then each axis is tried alone, and the one that is
 * still clear is kept. Refusing outright is what makes a wall feel like glue.
 *
 * `feetY` rather than the height at `from`: a character standing on a roof has to be able to
 * walk across it, and one who has just been dropped into a courtyard has to be able to walk
 * out of it along the floor they are actually on.
 */
export function resolveSfWalk(
  field: SfHeightfield,
  from: SfWalkPoint,
  to: SfWalkPoint,
  feetY: number,
  radiusM: number,
  stepM: number = SF_STEP_M,
): SfWalkPoint {
  if (blocked(field, to.x, to.z, feetY, radiusM, stepM)) {
    const alongX = !blocked(field, to.x, from.z, feetY, radiusM, stepM);
    const alongZ = !blocked(field, from.x, to.z, feetY, radiusM, stepM);
    if (alongX) {
      return { x: to.x, z: from.z };
    }
    if (alongZ) {
      return { x: from.x, z: to.z };
    }
    return from;
  }
  return to;
}

/**
 * Whether a character of `radiusM` standing at this point would be inside a wall.
 *
 * Sampled at the four compass points of the body rather than at its centre, because the
 * centre alone lets a character stand with half of himself inside a building before the cell
 * under his navel finally reads as tall. Four samples and the centre is enough at a 0.35 m
 * radius against 4 m cells — the body is smaller than one cell, so what matters is only which
 * cells it touches.
 */
function blocked(
  field: SfHeightfield,
  x: number,
  z: number,
  feetY: number,
  radiusM: number,
  stepM: number,
): boolean {
  const ceiling = feetY + stepM;
  return (
    field.heightAt(x, z) > ceiling ||
    field.heightAt(x + radiusM, z) > ceiling ||
    field.heightAt(x - radiusM, z) > ceiling ||
    field.heightAt(x, z + radiusM) > ceiling ||
    field.heightAt(x, z - radiusM) > ceiling
  );
}

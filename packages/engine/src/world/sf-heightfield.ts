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
 * highest surface in each cell — 800 ms, once, against a download that takes seconds — and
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

import { Box3, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';

/**
 * Grid resolution, metres.
 *
 * **The cell size is the error.** Because a cell holds the highest surface anywhere within it,
 * every building is fattened by up to one cell all the way round: a pedestrian is stopped that
 * far out from the facade, and a character who lands right beside a tower can find the tower's
 * roof under his feet. Measured against a raycast over 400 points in the built-up part of the
 * city, dropping from 4 m to 2 m halves how often the field reads high (24% of points to 14%)
 * and cuts the worst case from 59 m to 20 m — the difference between a wall you notice and a
 * wall you fight.
 *
 * 2 m costs 8.2 M cells, 33 MB and about 800 ms to bake. Against a model that is 84 MB over
 * the wire and hundreds of megabytes resident, that is the cheapest part of entering the city,
 * and it buys back two raycasts a frame forever.
 */
export const SF_CELL_M = 2;

/**
 * How far a character may climb in one step before the ground counts as a wall.
 *
 * A kerb is 0.15 m and a stair tread 0.18 m, both of which have to be walkable or every
 * pavement in the city becomes a fence. A storey is 3 m and must not be.
 *
 * The rest of the range is set by the hills, because a slope is sampled as a staircase: at 2 m
 * cells, the steepest street in the city — Filbert at 31.5% — rises 0.63 m per cell, and a
 * limit below that would make San Francisco's own hills unclimbable. 0.9 m clears it with
 * enough margin for the model's noise, and is still nowhere near a storey.
 */
export const SF_STEP_M = 0.9;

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
  /** Water, for a field that knows of any. See `world/sf-sea.ts`. */
  isSea?(x: number, z: number): boolean;
}

/**
 * The same grid, with the ground that something has laid over it: a doorstep, or a pavement in
 * front of a door. The grid's last square before a wall holds the roof. Asked on its own, it says
 * that whoever stands on such a doorstep is inside a wall, and may therefore leave through it,
 * which put people on the roof for walking off the side of one.
 */
export function withLaidGround(
  field: SfHeightfield,
  landAt: (x: number, z: number) => number | null,
): SfHeightfield {
  const { isSea } = field;
  const maxX = field.minX + field.cols * field.cellM;
  const maxZ = field.minZ + field.rows * field.cellM;
  const isInGrid = (x: number, z: number): boolean =>
    x >= field.minX && x < maxX && z >= field.minZ && z < maxZ;
  return {
    ...field,
    heightAt: (x, z) => landAt(x, z) ?? field.heightAt(x, z),
    // Past its last cell the grid takes everything for open sea, and a car whose nose was over the
    // line would stop dead on the road that goes on there.
    ...(isSea && {
      isSea: (x: number, z: number) => isSea(x, z) && (isInGrid(x, z) || landAt(x, z) === null),
    }),
  };
}

/** A point in the XZ plane. Deliberately not `Vector3`: nothing here has a height. */
export interface SfWalkPoint {
  readonly x: number;
  readonly z: number;
}

/**
 * Bakes the grid.
 *
 * Every triangle is **rasterised**: for each cell whose centre lies inside the triangle's
 * footprint, the height stored is the triangle's own surface interpolated at that centre, and
 * the highest such surface wins the cell.
 *
 * The first version of this did the cheap thing instead — paint the triangle's highest corner
 * across its whole XZ bounding box. Against a raycast over the real export that read **up to
 * 87 m above the true ground**, and 3–20 m above it routinely. The reason is that a bounding
 * box is a terrible description of a triangle in this asset: terrain triangles here run to
 * tens of metres and are mostly long and thin, so one corner on a hilltop paints hilltop
 * height across a box that mostly covers the valley beside it. What a player feels is invisible
 * ledges over half the city and buildings several metres fatter than they look.
 *
 * Two details make the rasterisation safe rather than merely more accurate:
 *
 * - A triangle with **no area in XZ is skipped**. That is every wall in the city, seen from
 *   above, and a wall has nothing to say about the height of the ground: including it can only
 *   smear roof height outwards into the street. The roof and floor polygons already cover the
 *   footprint, so the building keeps its shape and stops growing a metre of invisible kerb.
 * - A triangle **too small to contain any cell centre** still writes its highest corner to the
 *   cells it touches. Dropping it instead would punch a hole wherever the model is detailed,
 *   and a hole in the floor is a worse error than a decimetre of over-report.
 */
export function bakeSfHeightfield(
  root: Object3D,
  cellM: number = SF_CELL_M,
  frame?: {
    readonly min: { readonly x: number; readonly z: number };
    readonly max: { readonly x: number; readonly z: number };
  },
): SfHeightfield {
  root.updateMatrixWorld(true);
  const box = frame ?? new Box3().setFromObject(root);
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
    // Streets go through under a landmark that says which part of it stands on the ground.
    const { standing = node.geometry } = node.userData as { readonly standing?: BufferGeometry };
    const position = standing.getAttribute('position');
    const index = standing.getIndex();
    const matrix = node.matrixWorld;
    const count = index === null ? position.count : index.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const i0 = index === null ? i : index.getX(i);
      const i1 = index === null ? i + 1 : index.getX(i + 1);
      const i2 = index === null ? i + 2 : index.getX(i + 2);
      a.fromBufferAttribute(position, i0).applyMatrix4(matrix);
      b.fromBufferAttribute(position, i1).applyMatrix4(matrix);
      c.fromBufferAttribute(position, i2).applyMatrix4(matrix);

      // Twice the signed area of the XZ projection, and the denominator of the barycentric
      // coordinates below. Zero means the triangle is edge-on from above — a wall.
      const area2 = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (area2 === 0) {
        continue;
      }

      // Every corner of every cell the triangle might touch. Sampling corners rather than
      // centres is what makes a cell hold the *highest* surface anywhere within it: a roof
      // that covers any corner of a cell owns that cell, so the roof grows by up to one cell
      // rather than shrinking by up to one. Grown, a character near an edge stands on air for
      // a metre; shrunk, he falls through a roof he is visibly standing on and ends up inside
      // the building — which is the bug this is here to kill.
      //
      // Corners, not cells, so each shared corner is tested once and written to the four cells
      // that meet at it, instead of four times over.
      const colFrom = Math.floor((Math.min(a.x, b.x, c.x) - minX) / cellM);
      const colTo = Math.floor((Math.max(a.x, b.x, c.x) - minX) / cellM) + 1;
      const rowFrom = Math.floor((Math.min(a.z, b.z, c.z) - minZ) / cellM);
      const rowTo = Math.floor((Math.max(a.z, b.z, c.z) - minZ) / cellM) + 1;

      for (let row = rowFrom; row <= rowTo; row++) {
        const pz = minZ + row * cellM;
        for (let col = colFrom; col <= colTo; col++) {
          const px = minX + col * cellM;
          // Barycentric weights of the corner. All three non-negative means inside, and they
          // are also the weights the surface interpolates with — the inside test and the
          // height sample are the same three numbers.
          const wb = ((px - a.x) * (c.z - a.z) - (c.x - a.x) * (pz - a.z)) / area2;
          const wc = ((b.x - a.x) * (pz - a.z) - (px - a.x) * (b.z - a.z)) / area2;
          const wa = 1 - wb - wc;
          if (wa < 0 || wb < 0 || wc < 0) {
            continue;
          }
          raise(height, cols, rows, col - 1, row - 1, wa * a.y + wb * b.y + wc * c.y);
          raise(height, cols, rows, col, row - 1, wa * a.y + wb * b.y + wc * c.y);
          raise(height, cols, rows, col - 1, row, wa * a.y + wb * b.y + wc * c.y);
          raise(height, cols, rows, col, row, wa * a.y + wb * b.y + wc * c.y);
        }
      }

      // The corners miss a triangle small enough to fit between them, and this export is full
      // of them — every window ledge and kerb detail. Its own vertices are the cheapest
      // guarantee that detailed geometry leaves a height behind rather than a hole.
      raiseAt(height, cols, rows, cellM, minX, minZ, a);
      raiseAt(height, cols, rows, cellM, minX, minZ, b);
      raiseAt(height, cols, rows, cellM, minX, minZ, c);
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
      // `floor`, matching the bake exactly. It was `round`, which put every lookup half a cell
      // — two metres — from the cell the bake had written, so the collision world was shifted
      // bodily from the world you could see. Standing near a roof edge sampled the street
      // beside the building, dropped the character off the roof he was visibly on, and then
      // the wall test shoved him out of the building he had fallen into.
      const col = clampIndex(Math.floor((x - minX) / cellM), cols);
      const row = clampIndex(Math.floor((z - minZ) / cellM), rows);
      return height[row * cols + col]!;
    },
  };
}

/** Close enough to the baked surface to *be* it, rather than a road buried under a lawn. */
const ROAD_FLUSH_M = 0.4;

/**
 * Which cells have a road for their surface.
 *
 * The heights alone cannot say. The terrain under this model is a seventy-metre grid and the
 * roads were draped over something finer, so a street often stands a metre proud of the land
 * beside it, and an empty lot looks more like a street than the street does. Somebody put down
 * in that lot has a kerb they cannot climb on every side of them.
 */
export function bakeSfRoads(
  root: Object3D,
  field: SfHeightfield,
): (x: number, z: number) => boolean {
  const { cellM, minX, minZ, cols, rows } = field;
  const road = new Uint8Array(cols * rows);
  // A cell holds the highest corner it has, which on a steep street is a good half metre above
  // its middle: the tar is held against it corner for corner, or no hill has a road on it.
  const top = new Float32Array(cols * rows).fill(Number.NEGATIVE_INFINITY);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !/highway/i.test(node.name)) {
      return;
    }
    const position = node.geometry.getAttribute('position');
    const index = node.geometry.getIndex();
    const count = index === null ? position.count : index.count;
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(position, index === null ? i : index.getX(i));
      b.fromBufferAttribute(position, index === null ? i + 1 : index.getX(i + 1));
      c.fromBufferAttribute(position, index === null ? i + 2 : index.getX(i + 2));
      a.applyMatrix4(node.matrixWorld);
      b.applyMatrix4(node.matrixWorld);
      c.applyMatrix4(node.matrixWorld);
      const area2 = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (area2 === 0) {
        continue;
      }
      const colTo = Math.ceil((Math.max(a.x, b.x, c.x) - minX) / cellM);
      const rowTo = Math.ceil((Math.max(a.z, b.z, c.z) - minZ) / cellM);
      for (let row = Math.floor((Math.min(a.z, b.z, c.z) - minZ) / cellM); row < rowTo; row++) {
        for (let col = Math.floor((Math.min(a.x, b.x, c.x) - minX) / cellM); col < colTo; col++) {
          const px = minX + (col + 0.5) * cellM;
          const pz = minZ + (row + 0.5) * cellM;
          const wb = ((px - a.x) * (c.z - a.z) - (c.x - a.x) * (pz - a.z)) / area2;
          const wc = ((b.x - a.x) * (pz - a.z) - (px - a.x) * (b.z - a.z)) / area2;
          const wa = 1 - wb - wc;
          if (wa < 0 || wb < 0 || wc < 0) {
            continue;
          }
          road[row * cols + col] = 1;
        }
      }
      for (let row = Math.floor((Math.min(a.z, b.z, c.z) - minZ) / cellM); row <= rowTo; row++) {
        for (let col = Math.floor((Math.min(a.x, b.x, c.x) - minX) / cellM); col <= colTo; col++) {
          const px = minX + col * cellM;
          const pz = minZ + row * cellM;
          const wb = ((px - a.x) * (c.z - a.z) - (c.x - a.x) * (pz - a.z)) / area2;
          const wc = ((b.x - a.x) * (pz - a.z) - (px - a.x) * (b.z - a.z)) / area2;
          const wa = 1 - wb - wc;
          if (wa < 0 || wb < 0 || wc < 0) {
            continue;
          }
          const y = wa * a.y + wb * b.y + wc * c.y;
          raise(top, cols, rows, col - 1, row - 1, y);
          raise(top, cols, rows, col, row - 1, y);
          raise(top, cols, rows, col - 1, row, y);
          raise(top, cols, rows, col, row, y);
        }
      }
      raiseAt(top, cols, rows, cellM, minX, minZ, a);
      raiseAt(top, cols, rows, cellM, minX, minZ, b);
      raiseAt(top, cols, rows, cellM, minX, minZ, c);
    }
  });
  for (let cell = 0; cell < road.length; cell++) {
    if (road[cell] === 1) {
      const col = cell % cols;
      const x = minX + (col + 0.5) * cellM;
      const z = minZ + ((cell - col) / cols + 0.5) * cellM;
      road[cell] = field.heightAt(x, z) - top[cell]! < ROAD_FLUSH_M ? 1 : 0;
    }
  }
  return (x, z) => {
    const col = Math.floor((x - minX) / cellM);
    const row = Math.floor((z - minZ) / cellM);
    return col >= 0 && col < cols && row >= 0 && row < rows && road[row * cols + col] === 1;
  };
}

/** Raises one cell, ignoring anything off the grid. Hot: called four times per corner. */
function raise(
  height: Float32Array,
  cols: number,
  rows: number,
  col: number,
  row: number,
  y: number,
): void {
  if (col < 0 || col >= cols || row < 0 || row >= rows) {
    return;
  }
  const cell = row * cols + col;
  if (height[cell]! < y) {
    height[cell] = y;
  }
}

/** Raises whichever cell a vertex falls in. */
function raiseAt(
  height: Float32Array,
  cols: number,
  rows: number,
  cellM: number,
  minX: number,
  minZ: number,
  vertex: Vector3,
): void {
  raise(
    height,
    cols,
    rows,
    Math.floor((vertex.x - minX) / cellM),
    Math.floor((vertex.z - minZ) / cellM),
    vertex.y,
  );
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
 *
 * Somebody whose shoulder is already in a wall, however that came about, may go anywhere their
 * middle can: no step out of a wall is long enough to clear it in one frame, and refusing them
 * all is a player stuck for good.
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
    if (blocked(field, from.x, from.z, feetY, radiusM, stepM)) {
      return radiusM === 0 ? to : resolveSfWalk(field, from, to, feetY, 0, stepM);
    }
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

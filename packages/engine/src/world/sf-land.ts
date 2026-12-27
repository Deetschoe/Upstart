/**
 * Takes the towers out of the land downtown.
 *
 * The model's land is a survey from the air with a height every hundred metres or so, and among
 * tall buildings what the survey met was often a roof. So flat ground by the bay stood in dunes:
 * 131 m under one block and 15 m under the next, with every street between them a ramp too steep
 * to walk, and holes below the sea beside those. Everywhere else the land is smooth and true, San
 * Francisco's own hills included, so only points that stand in a crowd of towers are changed:
 * nothing there may be higher than what is round it leads up to.
 *
 * A tower that stands alone does it too, on a hill where the rest of the land is right: the block of
 * St Mary's Cathedral climbed 37 m from one street to the next. There only the one or two points
 * that jut out of everything beside them are brought down.
 *
 * And it lifts the low land by the Bay clear of the water. The survey has the height of the sea at
 * points that are a block inland, which stood as ponds in the streets of Mission Bay.
 */
import type { BufferGeometry } from 'three';

/** The land is the top of a slab, and its top is far above the slab's floor. */
const SLAB_M = 40;
/** From foot to roof. A survey that thinks this is ground is out by enough to see. */
const TOWER_M = 40;
/** This many of a point and its eight neighbours have a tower, and it is downtown. */
const CROWD = 6;
/** How much a point may stand above the middle of its neighbours. */
const RISE_M = 0.5;
/** A hole is filled as high as the third lowest point beside it, since holes come in pairs. */
const FILL_RANK = 2;
const FILL_PASSES = 4;
const LEVEL_PASSES = 400;
/** No hill of the city stands this far above the ground on every side of it a block away. */
const SPIKE_M = 15;
/** One roof can be under two points of the survey, and then each hides the other. */
const SPIKE_PASSES = 2;
/** Smaller moves than this are none. */
const MOVED_M = 0.01;
const BESIDE = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

/** A height at every point of an even grid, and how to read between them. */
export interface Survey {
  readonly cols: number;
  readonly rows: number;
  readonly minX: number;
  readonly minY: number;
  readonly stepX: number;
  readonly stepY: number;
  readonly heights: Float64Array;
}

/**
 * Moves the land in place, and every building there with the ground it stands on.
 *
 * The land has to face up already: see `turnOver`. Does nothing to land that is not an even grid.
 *
 * @param floorM No point is left lower than this. For a land that has its water cut out of it
 *   afterwards, see `sf-cut.ts`; without that the sea would be lifted too.
 * @returns How many points of the survey were moved.
 */
export function settleLand(
  terrain: BufferGeometry,
  buildings: readonly BufferGeometry[],
  floorM = -Infinity,
): number {
  const land = terrain.getAttribute('position');
  const topFrom = topOf(terrain);
  const old = surveyOf(terrain);
  if (old === null) {
    return 0;
  }
  const blocks = buildings.flatMap(blocksOf);
  const hasTower = towersOf(old, blocks);
  const isDowntown = downtownOf(old, hasTower);
  const settled = settle(old, isDowntown, hasTower, floorM);
  const moved = settled.heights.filter(
    (height, at) => Math.abs(height - old.heights[at]!) > MOVED_M,
  );
  if (moved.length === 0) {
    return 0;
  }

  for (let vertex = 0; vertex < land.count; vertex += 1) {
    if (land.getZ(vertex) > topFrom) {
      land.setZ(vertex, settled.heights[pointOf(old, land.getX(vertex), land.getY(vertex))]!);
    }
  }
  terrain.computeBoundingBox();
  const isNew = isDowntown.map(
    (downtown, at) => downtown || Math.abs(settled.heights[at]! - old.heights[at]!) > MOVED_M,
  );
  relight(terrain, settled, isNew, topFrom);

  for (const { building, from, to, top } of blocks) {
    const position = building.getAttribute('position');
    const vertices = new Set(building.getIndex()!.array.subarray(from, to));
    // The top of a building is level and is measured from the lowest ground at its corners. The
    // roof has the same corners as the walls, so they stay together.
    let before = Infinity;
    let after = Infinity;
    for (const vertex of vertices) {
      const x = position.getX(vertex);
      const y = position.getY(vertex);
      before = Math.min(before, heightAt(old, x, y));
      after = Math.min(after, heightAt(settled, x, y));
    }
    for (const vertex of vertices) {
      const x = position.getX(vertex);
      const y = position.getY(vertex);
      const z = position.getZ(vertex);
      // The foot of a wall follows the ground, so every corner goes with the ground under it.
      const by = z < top ? heightAt(settled, x, y) - heightAt(old, x, y) : after - before;
      if (Math.abs(by) > MOVED_M) {
        position.setZ(vertex, z + by);
      }
    }
  }
  return moved.length;
}

/** Higher than this a corner is on the top of the slab. */
export function topOf(terrain: BufferGeometry): number {
  terrain.computeBoundingBox();
  return terrain.boundingBox!.min.z + SLAB_M;
}

/** The heights of the land, or null if they are not on an even grid. */
export function surveyOf(terrain: BufferGeometry): Survey | null {
  const land = terrain.getAttribute('position');
  const topFrom = topOf(terrain);
  const tops: number[] = [];
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let vertex = 0; vertex < land.count; vertex += 1) {
    if (land.getZ(vertex) > topFrom) {
      const x = land.getX(vertex);
      const y = land.getY(vertex);
      tops.push(vertex);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  const cols = linesOf(tops.map((vertex) => land.getX(vertex)));
  const rows = linesOf(tops.map((vertex) => land.getY(vertex)));
  if (cols < 3 || rows < 3) {
    return null;
  }
  const survey: Survey = {
    cols,
    rows,
    minX,
    minY,
    stepX: (maxX - minX) / (cols - 1),
    stepY: (maxY - minY) / (rows - 1),
    heights: new Float64Array(cols * rows).fill(Number.NaN),
  };
  for (const vertex of tops) {
    survey.heights[pointOf(survey, land.getX(vertex), land.getY(vertex))] = land.getZ(vertex);
  }
  return survey.heights.some(Number.isNaN) ? null : survey;
}

/** How many different values there are, give or take the noise in them. */
function linesOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.filter((value, at) => at === 0 || value - sorted[at - 1]! > 1).length;
}

/** The nearest point of the grid. */
export function pointOf(
  { cols, rows, minX, minY, stepX, stepY }: Survey,
  x: number,
  y: number,
): number {
  const col = Math.min(cols - 1, Math.max(0, Math.round((x - minX) / stepX)));
  const row = Math.min(rows - 1, Math.max(0, Math.round((y - minY) / stepY)));
  return row * cols + col;
}

/** Every square of the land is two triangles, parted from its south west corner to its north east. */
export function heightAt(survey: Survey, x: number, y: number): number {
  const { cols, rows, minX, minY, stepX, stepY, heights } = survey;
  const across = Math.min(cols - 1, Math.max(0, (x - minX) / stepX));
  const up = Math.min(rows - 1, Math.max(0, (y - minY) / stepY));
  const col = Math.min(cols - 2, Math.floor(across));
  const row = Math.min(rows - 2, Math.floor(up));
  const at = row * cols + col;
  const east = across - col;
  const north = up - row;
  const corner = heights[at]!;
  const far = heights[at + cols + 1]!;
  if (east > north) {
    const side = heights[at + 1]!;
    return corner + (side - corner) * east + (far - side) * north;
  }
  const side = heights[at + cols]!;
  return corner + (side - corner) * north + (far - side) * east;
}

function besides({ cols, rows }: Survey, at: number): readonly number[] {
  const col = at % cols;
  const row = (at - col) / cols;
  return BESIDE.flatMap(([right, up]) =>
    col + right >= 0 && col + right < cols && row + up >= 0 && row + up < rows
      ? [at + right + up * cols]
      : [],
  );
}

/** One for every point of the survey that is the nearest to a tower. */
function towersOf(survey: Survey, blocks: readonly Block[]): Uint8Array {
  const hasTower = new Uint8Array(survey.heights.length);
  for (const { minX, maxX, minY, maxY, foot, top } of blocks) {
    if (top - foot > TOWER_M) {
      hasTower[pointOf(survey, (minX + maxX) / 2, (minY + maxY) / 2)] = 1;
    }
  }
  return hasTower;
}

/** The points in a crowd of towers, and the ones next to those. */
function downtownOf(survey: Survey, hasTower: Uint8Array): readonly boolean[] {
  const points = Array.from(hasTower);
  const isCrowded = points.map(
    (tower, at) =>
      besides(survey, at).reduce((sum, other) => sum + hasTower[other]!, tower) >= CROWD,
  );
  return isCrowded.map(
    (crowded, at) => crowded || besides(survey, at).some((other) => isCrowded[other]),
  );
}

function settle(
  old: Survey,
  isDowntown: readonly boolean[],
  hasTower: Uint8Array,
  floorM: number,
): Survey {
  const heights = old.heights.slice();
  for (let pass = 0; pass < SPIKE_PASSES; pass += 1) {
    heights.forEach((height, at) => {
      const beside = besides(old, at);
      const known = beside.map((other) => heights[other]!).sort((a, b) => b - a);
      const isByTower = hasTower[at] === 1 || beside.some((other) => hasTower[other] === 1);
      if (isByTower && isDowntown[at] !== true && height - known[1]! > SPIKE_M) {
        heights[at] = known[known.length >> 1]!;
      }
    });
  }
  const points = [...heights.keys()]
    .filter((at) => isDowntown[at])
    .map((at) => ({ at, beside: besides(old, at) }));
  for (let pass = 0; pass < FILL_PASSES; pass += 1) {
    for (const { at, beside } of points) {
      const lowest = beside.map((other) => heights[other]!).sort((a, b) => a - b);
      heights[at] = Math.max(heights[at]!, lowest[FILL_RANK] ?? -Infinity);
    }
  }
  for (let pass = 0; pass < LEVEL_PASSES; pass += 1) {
    for (const { at, beside } of points) {
      const mean = beside.reduce((sum, other) => sum + heights[other]!, 0) / beside.length;
      heights[at] = Math.min(heights[at]!, mean + RISE_M);
    }
  }
  return { ...old, heights: heights.map((height) => Math.max(height, floorM)) };
}

/** New normals where the land moved, and on the points beside that. */
function relight(
  terrain: BufferGeometry,
  settled: Survey,
  isNew: readonly boolean[],
  topFrom: number,
): void {
  const position = terrain.getAttribute('position');
  const normal = terrain.getAttribute('normal');
  const { stepX, stepY } = settled;
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const x = position.getX(vertex);
    const y = position.getY(vertex);
    const at = pointOf(settled, x, y);
    if (
      position.getZ(vertex) > topFrom &&
      (isNew[at] === true || besides(settled, at).some((other) => isNew[other]))
    ) {
      const east =
        (heightAt(settled, x - stepX, y) - heightAt(settled, x + stepX, y)) / (2 * stepX);
      const north =
        (heightAt(settled, x, y - stepY) - heightAt(settled, x, y + stepY)) / (2 * stepY);
      const length = Math.hypot(east, north, 1);
      normal.setXYZ(vertex, east / length, north / length, 1 / length);
    }
  }
}

/** A run of triangles that all reach the same height: the roof of one building, or its walls. */
interface Block {
  readonly building: BufferGeometry;
  readonly from: number;
  to: number;
  readonly top: number;
  foot: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function blocksOf(building: BufferGeometry): readonly Block[] {
  const position = building.getAttribute('position');
  const index = building.getIndex();
  const blocks: Block[] = [];
  for (let at = 0; index !== null && at + 2 < index.count; at += 3) {
    const corners = [index.getX(at), index.getX(at + 1), index.getX(at + 2)];
    const top = Math.max(...corners.map((corner) => position.getZ(corner)));
    let block = blocks[blocks.length - 1];
    if (block?.top !== top) {
      block = {
        building,
        from: at,
        to: at,
        top,
        foot: top,
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
      };
      blocks.push(block);
    }
    block.to = at + 3;
    for (const corner of corners) {
      block.foot = Math.min(block.foot, position.getZ(corner));
      block.minX = Math.min(block.minX, position.getX(corner));
      block.maxX = Math.max(block.maxX, position.getX(corner));
      block.minY = Math.min(block.minY, position.getY(corner));
      block.maxY = Math.max(block.maxY, position.getY(corner));
    }
  }
  return blocks;
}

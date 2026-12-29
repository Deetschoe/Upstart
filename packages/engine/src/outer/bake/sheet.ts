/**
 * A survey as triangles: the ground of the squares round the model, and the strip of it that the
 * model's own streets need where they hang over its edge.
 */
import { BufferAttribute, BufferGeometry } from 'three';

import type { Survey } from '../../world/sf-land.js';
import { MODEL_SURVEY, partOf } from './survey.js';

/** Far under all of the land. */
const DEEP_M = -1000;
/** How wide that strip is, in cells of ours of some twenty five metres. */
const SKIRT_CELLS = 4;

/**
 * The survey as a sheet of triangles, with a scrap far below and outside if it is to be cut.
 *
 * @param isLaid Which of its cells to lay, by the corner in the south west. All of them otherwise.
 */
export function sheetOf(
  survey: Survey,
  withDeep: boolean,
  isLaid: (col: number, row: number) => boolean = () => true,
): BufferGeometry {
  const { cols, rows, minX, minY, stepX, stepY, heights } = survey;
  const count = cols * rows + (withDeep ? 3 : 0);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const high = (col: number, row: number): number =>
    heights[Math.min(rows - 1, Math.max(0, row)) * cols + Math.min(cols - 1, Math.max(0, col))]!;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const at = (row * cols + col) * 3;
      positions.set([minX + col * stepX, minY + row * stepY, high(col, row)], at);
      const east = (high(col - 1, row) - high(col + 1, row)) / (2 * stepX);
      const north = (high(col, row - 1) - high(col, row + 1)) / (2 * stepY);
      const long = Math.hypot(east, north, 1);
      normals.set([east / long, north / long, 1 / long], at);
    }
  }
  const indices: number[] = [];
  for (let row = 0; row + 1 < rows; row += 1) {
    for (let col = 0; col + 1 < cols; col += 1) {
      if (!isLaid(col, row)) {
        continue;
      }
      const sw = row * cols + col;
      indices.push(sw, sw + 1, sw + cols + 1, sw, sw + cols + 1, sw + cols);
    }
  }
  if (withDeep) {
    // `cutLand` tells the top of the model's slab from its floor by how far apart they are. Ours
    // has no floor, so it is shown one, where the cut round the block takes it away again.
    const first = cols * rows;
    [0, 1, 2].forEach((n) => {
      positions.set([minX - 1000 - n, minY - 1000 - (n % 2), DEEP_M], (first + n) * 3);
      normals.set([0, 0, 1], (first + n) * 3);
    });
    indices.push(first, first + 1, first + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * The land just outside the model, up to its edge, for its streets that hang over it.
 *
 * @param around The land on both sides of the edge, see `withModel`.
 */
export function skirtOf(around: Survey): BufferGeometry {
  const { minX, minY, stepX, stepY, cells } = MODEL_SURVEY;
  const model = { minX, minY, maxX: minX + stepX * cells, maxY: minY + stepY * cells };
  const part = partOf(around, model, SKIRT_CELLS);
  // Middles of cells, so that no rounding puts one that ends at the edge on the wrong side.
  return sheetOf(part, false, (col, row) => {
    const x = part.minX + (col + 0.5) * part.stepX;
    const y = part.minY + (row + 0.5) * part.stepY;
    return x < model.minX || x > model.maxX || y < model.minY || y > model.maxY;
  });
}

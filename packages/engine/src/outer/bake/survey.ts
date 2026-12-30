/**
 * The heights of the ground round the model, on the model's own grid carried on past its edges.
 *
 * The model's land is straight between points a hundred metres apart. Ours are a quarter of that,
 * and start on the same lines, so along the edge every point of ours lies on a straight bit of the
 * model's and the two meet without a step. `scripts/outer/terrain.mjs` works the heights out.
 */
import { heightAt, type Survey } from '../../world/sf-land.js';

/** The model's survey in its own units: where it begins, and how far apart its points are. */
export const MODEL_SURVEY = Object.freeze({
  minX: -4455.0009765625,
  minY: -2946.35302734375,
  stepX: 133.7648162841797,
  stepY: 95.54630279541016,
  cells: 64,
});
/** Into how many each of its steps is cut. */
export const SPLIT = 4;

/** Which points of the grid there are, counted from the model's south west corner. */
export const GRID = Object.freeze({ fromCol: -230, toCol: 268, fromRow: -180, toRow: 346 });

export const COLS = GRID.toCol - GRID.fromCol + 1;
export const ROWS = GRID.toRow - GRID.fromRow + 1;

const STEP_X = MODEL_SURVEY.stepX / SPLIT;
const STEP_Y = MODEL_SURVEY.stepY / SPLIT;

/** Whole centimetres, row by row from the south west. */
export function readHeights(steps: Int16Array): Survey {
  if (steps.length !== COLS * ROWS) {
    throw new Error('The heights round the model do not fit its grid any more.');
  }
  return {
    cols: COLS,
    rows: ROWS,
    minX: MODEL_SURVEY.minX + GRID.fromCol * STEP_X,
    minY: MODEL_SURVEY.minY + GRID.fromRow * STEP_Y,
    stepX: STEP_X,
    stepY: STEP_Y,
    heights: Float64Array.from(steps, (step) => step / 100),
  };
}

/**
 * With the model's own heights where the grid runs across it. The bits of our streets that go on to
 * the first of the model's lie on its land there, not on ours.
 *
 * @param inside Whole centimetres, a point for every one of the model's: see {@link insideOf}.
 */
export function withModel(whole: Survey, inside: readonly number[]): Survey {
  const { minX, minY, stepX, stepY, cells } = MODEL_SURVEY;
  if (inside.length !== (cells + 1) ** 2) {
    throw new Error('The heights of the model do not fit its grid any more.');
  }
  const model: Survey = {
    cols: cells + 1,
    rows: cells + 1,
    minX,
    minY,
    stepX,
    stepY,
    heights: Float64Array.from(inside, (step) => step / 100),
  };
  const heights = whole.heights.slice();
  for (let row = 1; row < cells * SPLIT; row += 1) {
    for (let col = 1; col < cells * SPLIT; col += 1) {
      const at = (row - GRID.fromRow) * COLS + col - GRID.fromCol;
      heights[at] = heightAt(model, minX + col * STEP_X, minY + row * STEP_Y);
    }
  }
  return { ...whole, heights };
}

/** The heights of the model as `withModel` wants them. */
export function insideOf({ heights }: Survey): readonly number[] {
  return Array.from(heights, (y) => Math.round(y * 100));
}

/** The part of a survey that holds a box given in its own units, with `margin` more squares. */
export function partOf(
  whole: Survey,
  box: { minX: number; maxX: number; minY: number; maxY: number },
  margin: number,
): Survey {
  const clamp = (value: number, most: number): number => Math.min(most, Math.max(0, value));
  const from = clamp(Math.floor((box.minX - whole.minX) / whole.stepX) - margin, whole.cols - 3);
  const to = clamp(Math.ceil((box.maxX - whole.minX) / whole.stepX) + margin, whole.cols - 1);
  const low = clamp(Math.floor((box.minY - whole.minY) / whole.stepY) - margin, whole.rows - 3);
  const top = clamp(Math.ceil((box.maxY - whole.minY) / whole.stepY) + margin, whole.rows - 1);
  const cols = to - from + 1;
  const rows = top - low + 1;
  const heights = new Float64Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    const at = (low + row) * whole.cols + from;
    heights.set(whole.heights.subarray(at, at + cols), row * cols);
  }
  return {
    ...whole,
    cols,
    rows,
    minX: whole.minX + from * whole.stepX,
    minY: whole.minY + low * whole.stepY,
    heights,
  };
}

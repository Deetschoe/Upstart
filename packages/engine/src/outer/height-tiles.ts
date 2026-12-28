/**
 * How high the ground is outside the model, and where its roads are.
 *
 * One file a square, 130 KB each once unpacked, fetched well before anybody gets there and dropped
 * when nobody has been near for a while. Under all of them lies the survey the bake started from,
 * a point every 26 m and always there, so that there is never nothing to stand on.
 */
import type { SfGround } from '../world/sf-ground.js';
import type { SfHeightfield } from '../world/sf-heightfield.js';
import { MODEL_BOX, OUTER_BOX, OUTER_CELL_M, isInBox, squareAt, squareName } from './ground.js';

/** Squares whose ground is kept: all that lie within a kilometre or so, and the way back. */
const KEPT = 48;
/** Our streets run on this far into the model at most, see `LED_M` in `bake/plan.ts`. */
const APRON_M = 90;

/** The survey: where its first point is, metres to the next each way, and heights in centimetres. */
export interface CoarseGround {
  readonly x0: number;
  readonly z0: number;
  readonly stepX: number;
  readonly stepZ: number;
  readonly cols: number;
  readonly heights: Int16Array;
}

export interface HeightTiles {
  /** Of everything, the model included. */
  readonly field: SfHeightfield;
  readonly isRoad: (x: number, z: number) => boolean;
  /** Whether a square's ground is here, which then is not dropped for a while yet. */
  use(name: string): boolean;
  put(name: string, ground: SfGround): void;
}

export function coarseHeight(ground: CoarseGround, x: number, z: number): number {
  const rows = ground.heights.length / ground.cols;
  const u = Math.min(ground.cols - 1.001, Math.max(0, (x - ground.x0) / ground.stepX));
  const v = Math.min(rows - 1.001, Math.max(0, (z - ground.z0) / ground.stepZ));
  const [col, row] = [Math.floor(u), Math.floor(v)];
  const at = row * ground.cols + col;
  const { heights, cols } = ground;
  const here = heights[at]! * (1 - u + col) + heights[at + 1]! * (u - col);
  const next = heights[at + cols]! * (1 - u + col) + heights[at + cols + 1]! * (u - col);
  return (here * (1 - v + row) + next * (v - row)) / 100;
}

export function createHeightTiles(model: SfGround, coarse: CoarseGround, kept = KEPT): HeightTiles {
  /** The one used longest ago first. */
  const tiles = new Map<string, SfGround>();
  // Nearly every question is about the square the last one was about.
  let lastCol = NaN;
  let lastRow = NaN;
  let last: SfGround | null = null;

  const tileAt = (x: number, z: number): SfGround | null => {
    const { col, row } = squareAt(x, z);
    if (col !== lastCol || row !== lastRow) {
      lastCol = col;
      lastRow = row;
      last = tiles.get(squareName({ col, row })) ?? null;
    }
    return last;
  };

  /** Where a street of ours goes on inside the model to the first of its own. */
  const apronAt = (x: number, z: number): SfGround | null => {
    const { minX, maxX, minZ, maxZ } = MODEL_BOX;
    if (Math.min(x - minX, maxX - x, z - minZ, maxZ - z) >= APRON_M) return null;
    const tile = tileAt(x, z);
    return tile?.isRoad(x, z) === true && !model.isRoad(x, z) ? tile : null;
  };

  return {
    field: {
      cellM: OUTER_CELL_M,
      minX: OUTER_BOX.minX,
      minZ: OUTER_BOX.minZ,
      cols: (OUTER_BOX.maxX - OUTER_BOX.minX) / OUTER_CELL_M,
      rows: (OUTER_BOX.maxZ - OUTER_BOX.minZ) / OUTER_CELL_M,
      bytes: model.heightfield.bytes + coarse.heights.byteLength,
      heightAt(x, z): number {
        if (isInBox(MODEL_BOX, x, z)) {
          return apronAt(x, z)?.heightfield.heightAt(x, z) ?? model.heightfield.heightAt(x, z);
        }
        return tileAt(x, z)?.heightfield.heightAt(x, z) ?? coarseHeight(coarse, x, z);
      },
    },
    isRoad(x, z): boolean {
      if (isInBox(MODEL_BOX, x, z)) {
        return model.isRoad(x, z) || apronAt(x, z) !== null;
      }
      return tileAt(x, z)?.isRoad(x, z) === true;
    },
    use(name): boolean {
      const ground = tiles.get(name);
      if (ground === undefined) return false;
      tiles.delete(name);
      tiles.set(name, ground);
      return true;
    },
    put(name, ground): void {
      tiles.delete(name);
      tiles.set(name, ground);
      for (const oldest of tiles.keys()) {
        if (tiles.size <= kept) break;
        tiles.delete(oldest);
      }
      lastCol = NaN;
    },
  };
}

/**
 * The city's heights and its road mask as one small file.
 *
 * Measuring the ground means rasterising every triangle in the full model, which takes about a
 * second of frozen page and needs the full model to do it. The answer never changes, so it is
 * worked out once, by `scripts/optimise-sf.mjs`, and shipped: 8.2 million cells that would be
 * 33 MB as floats and come to a few when each is stored as its difference from what its three
 * neighbours suggest.
 *
 * Heights are kept in steps of {@link STEP_M}, in memory too, which halves what the grid holds.
 */
import { giveBack } from '../render/give-back.js';
import type { SfHeightfield } from './sf-heightfield.js';

/** 3 cm: a fifth of a kerb, and half of that is the most a foot can be out by. */
const STEP_M = 1 / 32;
const MAX_STEPS = 65_535;
/** `SFG1`, so that a page of HTML served in the file's place is told apart from it. */
const MAGIC = 0x31474653;
/** magic, cols, rows, then cellM, minX, minZ, baseY as doubles. */
const HEADER_BYTES = 48;

export interface SfGround {
  readonly heightfield: SfHeightfield;
  readonly isRoad: (x: number, z: number) => boolean;
}

/** What the cell will probably be, from the ones west, south and south-west of it. */
function guess(west: number, south: number, corner: number): number {
  // The LOCO-I predictor: exact on a plane and on either side of a wall, which between them are
  // every cell of a city.
  if (corner >= Math.max(west, south)) {
    return Math.min(west, south);
  }
  return corner <= Math.min(west, south) ? Math.max(west, south) : west + south - corner;
}

function through(
  bytes: Uint8Array<ArrayBuffer>,
  via: GenericTransformStream,
): Promise<ArrayBuffer> {
  const flow = new Blob([bytes]).stream().pipeThrough(via);
  return new Response(flow as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer();
}

export async function encodeSfGround(ground: SfGround): Promise<Uint8Array<ArrayBuffer>> {
  const { cellM, minX, minZ, cols, rows } = ground.heightfield;
  const cells = cols * rows;
  const heights = new Float64Array(cells);
  let baseY = Infinity;
  for (let cell = 0; cell < cells; cell++) {
    const col = cell % cols;
    const x = minX + (col + 0.5) * cellM;
    const z = minZ + ((cell - col) / cols + 0.5) * cellM;
    const y = ground.heightfield.heightAt(x, z);
    heights[cell] = y;
    baseY = Math.min(baseY, y);
  }

  const steps = new Uint16Array(cells);
  // Low bytes, then high bytes, then a bit a cell for roads: alike beside alike packs better.
  const plain = new Uint8Array(cells * 2 + Math.ceil(cells / 8));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cell = row * cols + col;
      const value = Math.min(MAX_STEPS, Math.round(((heights[cell] ?? 0) - baseY) / STEP_M));
      steps[cell] = value;
      const west = col > 0 ? (steps[cell - 1] ?? 0) : 0;
      const south = row > 0 ? (steps[cell - cols] ?? 0) : 0;
      const corner = col > 0 && row > 0 ? (steps[cell - cols - 1] ?? 0) : 0;
      // Wrapped to 16 bits and then folded, so that small errors either way are small numbers.
      const error = ((value - guess(west, south, corner)) << 16) >> 16;
      const folded = ((error << 1) ^ (error >> 31)) & 0xffff;
      plain[cell] = folded & 255;
      plain[cells + cell] = folded >> 8;
      if (ground.isRoad(minX + (col + 0.5) * cellM, minZ + (row + 0.5) * cellM)) {
        plain[cells * 2 + (cell >> 3)]! |= 1 << (cell & 7);
      }
    }
  }

  const packed = await through(plain, new CompressionStream('deflate-raw'));
  const file = new Uint8Array(HEADER_BYTES + packed.byteLength);
  const header = new DataView(file.buffer);
  header.setUint32(0, MAGIC, true);
  header.setUint32(4, cols, true);
  header.setUint32(8, rows, true);
  [cellM, minX, minZ, baseY].forEach((value, slot) => {
    header.setFloat64(16 + slot * 8, value, true);
  });
  file.set(new Uint8Array(packed), HEADER_BYTES);
  return file;
}

/** Whether these bytes are a ground file at all, rather than a 404 page. */
export function isSfGround(file: ArrayBuffer): boolean {
  return file.byteLength > HEADER_BYTES && new DataView(file).getUint32(0, true) === MAGIC;
}

export async function decodeSfGround(file: ArrayBuffer): Promise<SfGround> {
  const header = new DataView(file);
  const cols = header.getUint32(4, true);
  const rows = header.getUint32(8, true);
  const cellM = header.getFloat64(16, true);
  const minX = header.getFloat64(24, true);
  const minZ = header.getFloat64(32, true);
  const baseY = header.getFloat64(40, true);
  const cells = cols * rows;

  const plain = new Uint8Array(
    await through(new Uint8Array(file, HEADER_BYTES), new DecompressionStream('deflate-raw')),
  );
  if (plain.length !== cells * 2 + Math.ceil(cells / 8)) {
    throw new Error('The ground file is cut short.');
  }
  const steps = new Uint16Array(cells);
  for (let row = 0; row < rows; row++) {
    let west = 0;
    let corner = 0;
    for (let col = 0; col < cols; col++) {
      const cell = row * cols + col;
      const south = row > 0 ? steps[cell - cols]! : 0;
      const folded = plain[cell]! | (plain[cells + cell]! << 8);
      west = (guess(west, south, corner) + ((folded >>> 1) ^ -(folded & 1))) & 0xffff;
      corner = south;
      steps[cell] = west;
    }
  }
  const roads = plain.slice(cells * 2);
  giveBack(plain.buffer);

  return {
    heightfield: {
      cellM,
      minX,
      minZ,
      cols,
      rows,
      bytes: steps.byteLength + roads.byteLength,
      // Held at the edge past the end of the grid, for the reason `bakeSfHeightfield` gives.
      heightAt(x: number, z: number): number {
        const col = Math.min(cols - 1, Math.max(0, Math.floor((x - minX) / cellM)));
        const row = Math.min(rows - 1, Math.max(0, Math.floor((z - minZ) / cellM)));
        return baseY + steps[row * cols + col]! * STEP_M;
      },
    },
    isRoad(x: number, z: number): boolean {
      const col = Math.floor((x - minX) / cellM);
      const row = Math.floor((z - minZ) / cellM);
      if (col < 0 || col >= cols || row < 0 || row >= rows) {
        return false;
      }
      const cell = row * cols + col;
      return ((roads[cell >> 3]! >> (cell & 7)) & 1) === 1;
    },
  };
}

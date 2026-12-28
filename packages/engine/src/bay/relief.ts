/**
 * Reads the hills of the Bay Area out of `./relief-data.ts`, which `scripts/bay-round.mjs` wrote.
 *
 * The data says for every triangle whether it was halved, and gives every corner a height the first
 * time it comes up. So this has to walk exactly as that script did, and gets exactly its triangles.
 */

import { FAR_LAMPS, RELIEF_CUTS, RELIEF_GRID, RELIEF_HEIGHTS } from './relief-data.js';

export interface Relief {
  /** x, height and z of every corner, in the game's metres. Nothing but the sea is at 0. */
  readonly corners: Float32Array;
  /** Three corners a triangle. Those that are all sea are left out. */
  readonly triangles: Uint32Array;
  /** x, height and z of every lamp of the towns out there. */
  readonly lamps: Float32Array;
}

export function bytesOf(base64: string): Uint8Array {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i);
  return out;
}

const heightOf = (byte: number): number =>
  byte === 0 ? 0 : (byte / 255) * (byte / 255) * RELIEF_GRID.topM;

export function readRelief(): Relief {
  const { levels, cellM, minX, minZ } = RELIEF_GRID;
  const cuts = bytesOf(RELIEF_CUTS);
  const heights = bytesOf(RELIEF_HEIGHTS);
  const corners = new Float32Array(heights.length * 3);
  const known = new Map<number, number>();
  const triangles: number[] = [];
  let bit = 0;

  function corner(x: number, z: number): number {
    const key = z * (levels + 1) + x;
    const found = known.get(key);
    if (found !== undefined) return found;
    const n = known.size;
    known.set(key, n);
    corners[n * 3] = minX + x * cellM;
    corners[n * 3 + 1] = heightOf(heights[n] ?? 0);
    corners[n * 3 + 2] = minZ + z * cellM;
    return n;
  }

  function walk(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): void {
    if (Math.abs(ax - cx) + Math.abs(az - cz) > 1) {
      const isHalved = (((cuts[bit >> 3] ?? 0) >> (bit & 7)) & 1) === 1;
      bit += 1;
      if (isHalved) {
        const mx = (ax + bx) >> 1;
        const mz = (az + bz) >> 1;
        walk(cx, cz, ax, az, mx, mz);
        walk(bx, bz, cx, cz, mx, mz);
        return;
      }
    }
    const a = corner(ax, az);
    const b = corner(bx, bz);
    const c = corner(cx, cz);
    const isLand = (heights[a] ?? 0) + (heights[b] ?? 0) + (heights[c] ?? 0) > 0;
    if (isLand) triangles.push(a, b, c);
  }
  walk(0, 0, levels, levels, levels, 0);
  walk(levels, levels, 0, 0, 0, levels);

  const packed = bytesOf(FAR_LAMPS);
  const read = new DataView(packed.buffer);
  const lamps = new Float32Array(packed.length / 2);
  for (let i = 0; i < lamps.length; i += 3) {
    lamps[i] = minX + read.getUint16(i * 2, true) * cellM;
    lamps[i + 1] = heightOf(read.getUint16(i * 2 + 4, true));
    lamps[i + 2] = minZ + read.getUint16(i * 2 + 2, true) * cellM;
  }
  return { corners, triangles: Uint32Array.from(triangles), lamps };
}

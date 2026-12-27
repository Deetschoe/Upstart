import { describe, expect, it } from 'vitest';

import { SURFACE } from './city-surface.js';
import {
  tilePayloadTransferables,
  type TileGeometryPayload,
  type TileMeshPart,
} from './tile-decode.js';
import { paintTile } from './tile-paint.js';

/** A flat quad in one grey, `bytes` as the bake writes it or as floats. */
function quad(name: string, x: number, bytes: boolean): TileMeshPart {
  const values = Array.from({ length: 16 }, (_, at) => (at % 4 === 3 ? 1 : 0.4));
  return {
    name,
    featureId: null,
    position: new Float32Array([x, 0, 0, x, 0, 9, x + 9, 0, 9, x + 9, 0, 0]),
    color: bytes
      ? {
          array: new Uint8Array(values.map((value) => value * 255)),
          itemSize: 4,
          normalized: true,
        }
      : { array: new Float32Array(values), itemSize: 4, normalized: false },
    index: new Uint16Array([0, 1, 2, 0, 2, 3]),
    triangles: 2,
  };
}

function tile(
  merged: readonly TileMeshPart[],
  batched: readonly TileMeshPart[],
): TileGeometryPayload {
  return { merged, batched, triangles: 2 * (merged.length + batched.length), skipped: [] };
}

describe('paintTile', () => {
  it('gives every part a surface, a colour and an index of the right size', () => {
    const painted = paintTile(tile([quad('ground', 0, true)], [quad('house', 20, true)]));

    for (const part of [...painted.merged, ...painted.batched]) {
      const vertices = part.position.length / 3;
      expect(part.surface?.a).toHaveLength(vertices * 4);
      expect(part.surface?.b).toHaveLength(vertices * 4);
      expect(part.color?.array).toHaveLength(vertices * 4);
      expect(part.index).not.toBeNull();
    }
    expect(Object.values(SURFACE)).toContain(painted.batched[0]?.surface?.b[0]);
  });

  it('joins several ground parts into one and rebases their indices', () => {
    const painted = paintTile(tile([quad('ground', 0, true), quad('roads', 20, false)], []));

    expect(painted.merged).toHaveLength(1);
    expect(painted.merged[0]?.triangles).toBe(4);
    expect([...(painted.merged[0]?.index ?? [])]).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  });

  it('leaves the decoder buffers alone and does nothing the second time', () => {
    const source = quad('ground', 0, true);
    const before = [...(source.color?.array ?? [])];
    const painted = paintTile(tile([source], []));

    expect([...(source.color?.array ?? [])]).toEqual(before);
    expect(paintTile(painted)).toBe(painted);
  });

  it('puts the painted buffers on the transfer list, once each', () => {
    const painted = paintTile(tile([quad('ground', 0, true)], [quad('house', 20, true)]));
    const buffers = tilePayloadTransferables(painted);

    expect(new Set(buffers).size).toBe(buffers.length);
    expect(buffers).toContain(painted.merged[0]?.surface?.a.buffer);
    expect(buffers).toContain(painted.batched[0]?.surface?.b.buffer);
  });
});

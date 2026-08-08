import { describe, expect, it } from 'vitest';
import { clipPolyline, clipSegment } from './clip.js';
import type { Point2, Rect } from './polygon.js';

/** A 100 × 100 tile, in the corner of the local frame for easy arithmetic. */
const TILE: Rect = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };

describe('clipSegment', () => {
  it('leaves a wholly interior segment alone', () => {
    const clipped = clipSegment({ x: 10, z: 10 }, { x: 90, z: 90 }, TILE);
    expect(clipped).toEqual({ a: { x: 10, z: 10 }, b: { x: 90, z: 90 } });
  });

  it('rejects a wholly exterior segment', () => {
    expect(clipSegment({ x: -50, z: 10 }, { x: -10, z: 90 }, TILE)).toBeNull();
    expect(clipSegment({ x: 10, z: 200 }, { x: 90, z: 300 }, TILE)).toBeNull();
  });

  it('rejects a segment that passes outside the corner', () => {
    // Its bounding box overlaps the tile and neither endpoint is inside, so both of the
    // cheap tests everyone reaches for first get this wrong.
    expect(clipSegment({ x: -10, z: 5 }, { x: 5, z: -10 }, TILE)).toBeNull();
  });

  it('lands exactly on the edge, so neighbouring tiles meet with no seam', () => {
    const clipped = clipSegment({ x: -50, z: 50 }, { x: 150, z: 50 }, TILE);
    expect(clipped).toEqual({ a: { x: 0, z: 50 }, b: { x: 100, z: 50 } });
  });

  it('clips one end only', () => {
    expect(clipSegment({ x: 50, z: 50 }, { x: 50, z: 250 }, TILE)).toEqual({
      a: { x: 50, z: 50 },
      b: { x: 50, z: 100 },
    });
  });

  it('keeps a segment running along an edge', () => {
    // Valencia Street sits on a tile boundary for a whole block; dropping it because the
    // parallel-edge case returned null would leave a road-shaped hole in the bake.
    expect(clipSegment({ x: 0, z: 10 }, { x: 0, z: 90 }, TILE)).toEqual({
      a: { x: 0, z: 10 },
      b: { x: 0, z: 90 },
    });
  });

  it('passes a zero-length interior segment through untouched', () => {
    // Liang–Barsky has nothing to say about a point, and it is not `clipSegment`'s job to
    // filter: `clipPolyline`'s length test is the one place short runs get dropped.
    expect(clipSegment({ x: 50, z: 50 }, { x: 50, z: 50 }, TILE)).toEqual({
      a: { x: 50, z: 50 },
      b: { x: 50, z: 50 },
    });
  });
});

describe('clipPolyline', () => {
  it('returns one run for a way that crosses straight through', () => {
    const runs = clipPolyline(
      [
        { x: -50, z: 50 },
        { x: 150, z: 50 },
      ],
      TILE,
    );
    expect(runs).toEqual([
      [
        { x: 0, z: 50 },
        { x: 100, z: 50 },
      ],
    ]);
  });

  it('returns two runs for a way that leaves and re-enters', () => {
    // The reason clipping is per-segment and re-stitched: a single Liang–Barsky over the
    // whole polyline would draw a chord across the excursion.
    const way: Point2[] = [
      { x: 10, z: 50 },
      { x: 40, z: 50 },
      { x: 40, z: -50 },
      { x: 60, z: -50 },
      { x: 60, z: 50 },
      { x: 90, z: 50 },
    ];
    const runs = clipPolyline(way, TILE);
    expect(runs).toHaveLength(2);
    expect(runs[0]).toEqual([
      { x: 10, z: 50 },
      { x: 40, z: 50 },
      { x: 40, z: 0 },
    ]);
    expect(runs[1]).toEqual([
      { x: 60, z: 0 },
      { x: 60, z: 50 },
      { x: 90, z: 50 },
    ]);
  });

  it('drops a stub shorter than the minimum length', () => {
    // A way nicking a tile corner produces two triangles of nothing; a thousand of those is
    // real bytes for no pixels.
    const corner: Point2[] = [
      { x: -0.1, z: 0.2 },
      { x: 0.2, z: -0.1 },
    ];
    expect(clipPolyline(corner, TILE)).toEqual([]);
    expect(clipPolyline(corner, TILE, 0.01)).toHaveLength(1);
  });

  it('returns nothing for a way that misses the tile', () => {
    expect(
      clipPolyline(
        [
          { x: 200, z: 200 },
          { x: 300, z: 300 },
        ],
        TILE,
      ),
    ).toEqual([]);
  });

  it('ignores inputs too short to be a line', () => {
    expect(clipPolyline([{ x: 50, z: 50 }], TILE)).toEqual([]);
    expect(clipPolyline([], TILE)).toEqual([]);
  });
});

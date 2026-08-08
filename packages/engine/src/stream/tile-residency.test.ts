import { describe, expect, it } from 'vitest';
import { tileIdFromCoord } from '@grandfun/shared';
import type { TileCoord } from '@grandfun/shared';
import {
  RING_RADII_M,
  createTileResidency,
  ringForDistance,
  tileLoadPriority,
} from './tile-residency.js';

const TILE_A = tileIdFromCoord({ x: 0, z: 0 });
const TILE_B = tileIdFromCoord({ x: 1, z: -2 });

const COST = { triangles: 1200, drawCalls: 3 };

describe('createTileResidency', () => {
  it('starts empty', () => {
    const residency = createTileResidency();
    expect(residency.counts()).toEqual({
      resident: 0,
      pending: 0,
      failed: 0,
      triangles: 0,
      drawCalls: 0,
    });
    expect(residency.list()).toHaveLength(0);
    expect(residency.get(TILE_A)).toBeNull();
  });

  it('decodes the coord from the id and keeps the ring', () => {
    const residency = createTileResidency();
    residency.markPending(TILE_B, 1);

    const entry = residency.get(TILE_B);
    expect(entry?.coord).toEqual({ x: 1, z: -2 });
    expect(entry?.ring).toBe(1);
    expect(entry?.state).toBe('pending');
    // A tile in flight has no geometry in the scene yet.
    expect(entry?.triangles).toBe(0);
  });

  it('keeps totals correct across pending -> resident -> evicted', () => {
    const residency = createTileResidency();

    residency.markPending(TILE_A, 0);
    expect(residency.counts()).toMatchObject({ pending: 1, resident: 0, triangles: 0 });

    residency.markResident(TILE_A, 0, COST);
    expect(residency.counts()).toMatchObject({
      pending: 0,
      resident: 1,
      triangles: 1200,
      drawCalls: 3,
    });

    residency.evict(TILE_A);
    expect(residency.counts()).toEqual({
      resident: 0,
      pending: 0,
      failed: 0,
      triangles: 0,
      drawCalls: 0,
    });
    expect(residency.get(TILE_A)).toBeNull();
  });

  it('drops the geometry cost when a resident tile fails', () => {
    const residency = createTileResidency();
    residency.markResident(TILE_A, 0, COST);
    residency.markFailed(TILE_A, 0);

    expect(residency.counts()).toEqual({
      resident: 0,
      pending: 0,
      failed: 1,
      triangles: 0,
      drawCalls: 0,
    });
  });

  it('is idempotent when the same tile is marked twice', () => {
    const residency = createTileResidency();

    residency.markPending(TILE_A, 0);
    residency.markPending(TILE_A, 0);
    expect(residency.counts()).toMatchObject({ pending: 1 });

    residency.markResident(TILE_A, 0, COST);
    residency.markResident(TILE_A, 0, COST);
    expect(residency.counts()).toMatchObject({ resident: 1, triangles: 1200, drawCalls: 3 });
    expect(residency.list()).toHaveLength(1);
  });

  it('replaces the cost when a resident tile is re-marked at a cheaper LOD', () => {
    const residency = createTileResidency();
    residency.markResident(TILE_A, 0, COST);
    residency.markResident(TILE_A, 1, { triangles: 200, drawCalls: 1 });

    expect(residency.counts()).toMatchObject({ resident: 1, triangles: 200, drawCalls: 1 });
    expect(residency.get(TILE_A)?.ring).toBe(1);
  });

  it('evicts a pending tile without leaking a count', () => {
    const residency = createTileResidency();
    residency.markPending(TILE_A, 0);
    residency.markResident(TILE_B, 1, COST);

    residency.evict(TILE_A);

    expect(residency.counts()).toMatchObject({ pending: 0, resident: 1, triangles: 1200 });
    expect(residency.list()).toHaveLength(1);
  });

  it('treats eviction of an unknown tile as a no-op', () => {
    const residency = createTileResidency();
    residency.markResident(TILE_A, 0, COST);

    expect(() => {
      residency.evict(TILE_B);
    }).not.toThrow();
    expect(residency.counts()).toMatchObject({ resident: 1, triangles: 1200 });
  });

  it('admits a tile that was never pending', () => {
    const residency = createTileResidency();
    residency.markResident(TILE_A, 0, COST);

    expect(residency.get(TILE_A)?.state).toBe('resident');
    expect(residency.counts()).toMatchObject({ resident: 1, pending: 0 });
  });

  it('clears back to the empty state', () => {
    const residency = createTileResidency();
    residency.markResident(TILE_A, 0, COST);
    residency.markPending(TILE_B, 1);

    residency.clear();

    expect(residency.counts()).toEqual({
      resident: 0,
      pending: 0,
      failed: 0,
      triangles: 0,
      drawCalls: 0,
    });
    expect(residency.list()).toHaveLength(0);
  });
});

describe('ringForDistance', () => {
  it('places the camera tile in ring 0', () => {
    expect(ringForDistance(0)).toBe(0);
    expect(ringForDistance(749.9)).toBe(0);
  });

  it('treats the ring boundaries as half-open, matching the tile grid', () => {
    expect(ringForDistance(RING_RADII_M.ring0)).toBe(1);
    expect(ringForDistance(RING_RADII_M.ring1)).toBe(2);
  });

  it('falls back to imposters beyond 1.5 km', () => {
    expect(ringForDistance(1499.9)).toBe(1);
    expect(ringForDistance(12_000)).toBe(2);
  });
});

describe('tileLoadPriority', () => {
  // Heading 0 in the local ENU frame: forward is (sin 0, cos 0) = (0, 1), i.e. +z South.
  const facingSouth = { cameraX: 125, cameraZ: 0, forwardX: 0, forwardZ: 1 } as const;

  /** Tile centres sit at coord * 250 + 125, so these are exactly ahead of / behind us. */
  const AHEAD: TileCoord = { x: 0, z: 4 };
  const BEHIND: TileCoord = { x: 0, z: -5 };

  it('loads the near tile before the far one', () => {
    const near = tileLoadPriority({ ...facingSouth, tile: { x: 0, z: 1 }, ring: 0 });
    const far = tileLoadPriority({ ...facingSouth, tile: { x: 0, z: 8 }, ring: 0 });
    expect(near).toBeLessThan(far);
  });

  it('loads the tile in front before an equidistant tile behind', () => {
    const ahead = tileLoadPriority({ ...facingSouth, tile: AHEAD, ring: 0 });
    const behind = tileLoadPriority({ ...facingSouth, tile: BEHIND, ring: 0 });

    expect(ahead).toBeLessThan(behind);
    // Both centres are 1125 m away; the one behind must sort as roughly twice that.
    expect(ahead).toBeCloseTo(1125, 3);
    expect(behind / ahead).toBeCloseTo(2, 6);
  });

  it('ranks a distant tile ahead over a much nearer tile behind', () => {
    const farAhead = tileLoadPriority({ ...facingSouth, tile: { x: 0, z: 5 }, ring: 1 });
    const nearBehind = tileLoadPriority({ ...facingSouth, tile: { x: 0, z: -4 }, ring: 1 });
    // 1375 m ahead beats 875 m behind: 875 * 2 = 1750.
    expect(farAhead).toBeLessThan(nearBehind);
  });

  it('breaks a tie in favour of the lower LOD ring', () => {
    const ring0 = tileLoadPriority({ ...facingSouth, tile: AHEAD, ring: 0 });
    const ring1 = tileLoadPriority({ ...facingSouth, tile: AHEAD, ring: 1 });

    expect(ring0).toBeLessThan(ring1);
    // The tie-break must not be strong enough to outrank a real distance difference.
    expect(ring1 - ring0).toBeLessThan(0.01);
  });

  it('gives the tile the camera stands in the lowest score of all', () => {
    const here = tileLoadPriority({
      cameraX: 125,
      cameraZ: 125,
      forwardX: 0,
      forwardZ: 1,
      tile: { x: 0, z: 0 },
      ring: 0,
    });
    expect(here).toBe(0);
  });

  it('degrades to pure distance when the forward vector is degenerate', () => {
    const stationary = { cameraX: 125, cameraZ: 0, forwardX: 0, forwardZ: 0 } as const;
    const ahead = tileLoadPriority({ ...stationary, tile: AHEAD, ring: 0 });
    const behind = tileLoadPriority({ ...stationary, tile: BEHIND, ring: 0 });
    expect(ahead).toBeCloseTo(behind, 6);
  });
});

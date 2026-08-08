/**
 * Tile residency: what the streamer has, what it is still waiting on, and what it should
 * fetch next.
 *
 * This is the runtime half of the tile contract in `@grandfun/shared`, and it is the API
 * the GrandCity Pipeline is told to target. It deliberately contains **no fetcher, no
 * glTF decoder and no worker**: Phase 0 does not stream a city. What it does contain is
 * the bookkeeping the F3 overlay reads ("tiles resident" is one of the five numbers the
 * overlay is required to show) and the pure priority function that decides load order.
 *
 * Keeping the decision pure and separate from the transport is the point. Load order is
 * the part that is easy to get wrong and impossible to eyeball at 60 fps, so it lives in
 * a function that Node can test without a GPU, a network or a clock.
 *
 * Grid maths, ids and LOD ring definitions all come from `@grandfun/shared`. Nothing here
 * redefines them — a second, subtly different notion of "which tile is this" is exactly
 * the bug the shared contract exists to prevent.
 */

import { TILE_SIZE_M, tileCoordFromId, tileOriginLocal } from '@grandfun/shared';
import type { TileCoord, TileId, TileLodRing } from '@grandfun/shared';
import { clamp } from '../core/math.js';

// ---------------------------------------------------------------------------
// Residency bookkeeping
// ---------------------------------------------------------------------------

/**
 * Where a tile is in its lifecycle.
 *
 * `failed` is a terminal state the overlay can show rather than a silent absence: a tile
 * that 404s and a tile that has simply not been requested yet look identical from the
 * outside, and confusing the two turns a broken bake into "the streamer feels slow".
 */
export type TileResidencyState = 'pending' | 'resident' | 'failed';

export interface TileResidencyEntry {
  readonly tileId: TileId;
  readonly coord: TileCoord;
  readonly ring: TileLodRing;
  readonly state: TileResidencyState;
  /** Triangles this tile currently contributes to the scene. Zero unless `resident`. */
  readonly triangles: number;
  /** Draw calls this tile currently contributes to the scene. Zero unless `resident`. */
  readonly drawCalls: number;
}

export interface TileResidencyCounts {
  readonly resident: number;
  readonly pending: number;
  readonly failed: number;
  /** Triangles across resident tiles only — checked against the 350,000 budget. */
  readonly triangles: number;
  /** Draw calls across resident tiles only — checked against the 150 budget. */
  readonly drawCalls: number;
}

export interface TileResidency {
  markPending(tileId: TileId, ring: TileLodRing): void;
  markResident(
    tileId: TileId,
    ring: TileLodRing,
    cost: { readonly triangles: number; readonly drawCalls: number },
  ): void;
  markFailed(tileId: TileId, ring: TileLodRing): void;
  evict(tileId: TileId): void;
  get(tileId: TileId): TileResidencyEntry | null;
  counts(): TileResidencyCounts;
  list(): readonly TileResidencyEntry[];
  clear(): void;
}

/**
 * `TileId` is a template literal type, so `sf_nonsense` type-checks while being outside
 * the grid the id encodes. Pinning such an id to (0, 0) would put a tile on the overlay
 * at a place it is not, so this is a throw: it can only ever be a caller bug.
 */
function coordOf(tileId: TileId): TileCoord {
  const coord = tileCoordFromId(tileId);
  if (coord === null) {
    throw new RangeError(`Not a positional tile id: ${tileId}`);
  }
  return coord;
}

export function createTileResidency(): TileResidency {
  const entries = new Map<TileId, TileResidencyEntry>();

  // The overlay calls counts() several times a second, and by mid-Phase-1 there are
  // ~1,900 tiles in the city. Running totals keep that read O(1) instead of O(tiles);
  // every mutation below pays a constant cost to maintain them.
  let residentCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let triangleTotal = 0;
  let drawCallTotal = 0;

  /** Removes an entry's contribution to the running totals. */
  function untally(entry: TileResidencyEntry): void {
    if (entry.state === 'resident') {
      residentCount -= 1;
      triangleTotal -= entry.triangles;
      drawCallTotal -= entry.drawCalls;
    } else if (entry.state === 'pending') {
      pendingCount -= 1;
    } else {
      failedCount -= 1;
    }
  }

  /** Adds an entry's contribution to the running totals. */
  function tally(entry: TileResidencyEntry): void {
    if (entry.state === 'resident') {
      residentCount += 1;
      triangleTotal += entry.triangles;
      drawCallTotal += entry.drawCalls;
    } else if (entry.state === 'pending') {
      pendingCount += 1;
    } else {
      failedCount += 1;
    }
  }

  /**
   * The single write path. Every transition is "drop the old contribution, store the new
   * entry, add the new contribution", so double-marking a tile in the same state is
   * idempotent and no sequence of marks can leave the totals drifting.
   */
  function put(
    tileId: TileId,
    ring: TileLodRing,
    state: TileResidencyState,
    triangles: number,
    drawCalls: number,
  ): void {
    const previous = entries.get(tileId);
    if (previous !== undefined) {
      untally(previous);
    }
    const entry: TileResidencyEntry = {
      tileId,
      // Decoding the id is the expensive part of a mark; a known tile already has it.
      coord: previous?.coord ?? coordOf(tileId),
      ring,
      state,
      triangles,
      drawCalls,
    };
    entries.set(tileId, entry);
    tally(entry);
  }

  return {
    markPending(tileId, ring) {
      // A pending tile is a promise, not geometry: it costs the scene nothing yet.
      put(tileId, ring, 'pending', 0, 0);
    },

    markResident(tileId, ring, cost) {
      // Legal on an unknown tile: a cache hit can go straight to resident without ever
      // having been in flight.
      put(tileId, ring, 'resident', cost.triangles, cost.drawCalls);
    },

    markFailed(tileId, ring) {
      put(tileId, ring, 'failed', 0, 0);
    },

    evict(tileId) {
      const entry = entries.get(tileId);
      if (entry === undefined) {
        // Evicting a tile that was never resident is normal — the ring shrank while a
        // fetch was in flight — so it is a no-op, never a throw.
        return;
      }
      untally(entry);
      entries.delete(tileId);
    },

    get(tileId) {
      return entries.get(tileId) ?? null;
    },

    counts() {
      return {
        resident: residentCount,
        pending: pendingCount,
        failed: failedCount,
        triangles: triangleTotal,
        drawCalls: drawCallTotal,
      };
    },

    list() {
      return Array.from(entries.values());
    },

    clear() {
      entries.clear();
      residentCount = 0;
      pendingCount = 0;
      failedCount = 0;
      triangleTotal = 0;
      drawCallTotal = 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Load order
// ---------------------------------------------------------------------------

/**
 * LOD ring radii in metres, straight from ENGINE.md's LOD table:
 * ring 0 to 750 m is full detail with collision and props, ring 1 to 1.5 km is LOD1
 * geometry only, and everything beyond is skyline imposters.
 */
export const RING_RADII_M = Object.freeze({ ring0: 750, ring1: 1500 });

/** Which ring a tile at `distanceM` from the camera belongs in. Bounds are half-open. */
export function ringForDistance(distanceM: number): TileLodRing {
  if (distanceM < RING_RADII_M.ring0) return 0;
  if (distanceM < RING_RADII_M.ring1) return 1;
  return 2;
}

export interface TilePriorityInput {
  readonly cameraX: number;
  readonly cameraZ: number;
  /** Unit forward vector on the ground plane. For heading θ this is (sin θ, cos θ). */
  readonly forwardX: number;
  readonly forwardZ: number;
  readonly tile: TileCoord;
  readonly ring: TileLodRing;
}

/**
 * How much further a tile directly behind the camera is treated as being. ENGINE.md asks
 * for load order "by distance and by whether the tile is in front of the camera"; 2 is
 * the weakest multiplier that reliably drains the road ahead before the road behind, and
 * anything larger starves the tiles a U-turn is about to need.
 */
const BEHIND_PENALTY = 2;

/**
 * A millimetre. Large enough to order two otherwise identical scores deterministically,
 * far too small to reorder tiles that are genuinely different distances away.
 */
const RING_TIE_BREAK_M = 0.001;

const HALF_TILE_M = TILE_SIZE_M / 2;

/**
 * Score for the streamer's priority queue. **Lower loads first.**
 *
 * ```
 *   facing  = normalise(tileCentre - camera) · forward        ∈ [-1, 1]
 *   penalty = 1 + (BEHIND_PENALTY - 1) * (1 - facing) / 2     ∈ [1, 2]
 *   score   = distance * penalty + ring * RING_TIE_BREAK_M
 * ```
 *
 * - `distance` is to the tile *centre*, not its corner, so the four tiles around the
 *   camera are ranked by where their content actually is rather than by grid parity.
 * - `penalty` is the "in front of the camera" term. It ramps linearly with the dot
 *   product rather than switching on a half-space test: a hard front/back split makes
 *   priorities flip violently as the player steers, which thrashes the queue. Directly
 *   ahead scores its true distance, abeam 1.5×, directly behind 2× — a tile behind you
 *   sorts as though it were roughly twice as far away, which is the intent.
 * - The ring term only breaks exact ties, where it puts the lower (more detailed, closer)
 *   ring first. Detail the player is standing in beats detail on the horizon.
 *
 * Pure and deterministic: no clock, no allocation beyond the tile origin, no `three`.
 */
export function tileLoadPriority(input: TilePriorityInput): number {
  const origin = tileOriginLocal(input.tile);
  const toTileX = origin.x + HALF_TILE_M - input.cameraX;
  const toTileZ = origin.z + HALF_TILE_M - input.cameraZ;
  const distanceM = Math.hypot(toTileX, toTileZ);

  // Standing inside the tile: there is no direction to it, and it must load first anyway.
  if (distanceM === 0) {
    return input.ring * RING_TIE_BREAK_M;
  }

  // clamp absorbs both float error and a caller whose forward vector is not quite unit.
  const facing = clamp((toTileX * input.forwardX + toTileZ * input.forwardZ) / distanceM, -1, 1);
  const penalty = 1 + ((BEHIND_PENALTY - 1) * (1 - facing)) / 2;
  return distanceM * penalty + input.ring * RING_TIE_BREAK_M;
}

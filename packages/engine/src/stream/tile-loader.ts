/**
 * The streamer: the thing that decides which tiles exist right now.
 *
 * Everything under `./` up to this point is a piece with no policy in it — a reader over a
 * static host, a pure priority function, a decoder, a builder. This file is the policy. It
 * owns the answer to four questions, and nothing else in the engine is allowed to have an
 * opinion about any of them:
 *
 * 1. **Which tiles should be resident?** Ring 0 to 750 m, ring 1 to 1.5 km, nothing beyond
 *    — ring 2 is skyline imposters and those do not exist yet, so a distant tile is simply
 *    not loaded rather than loaded at the wrong detail.
 * 2. **In what order?** `tileLoadPriority`, which sorts by distance with a penalty for
 *    being behind the camera. The road ahead drains before the road behind.
 * 3. **How many at once?** Three. Enough to keep the connection busy, few enough that a
 *    hard turn can re-prioritise within a second rather than after a queue of twelve.
 * 4. **When does a tile go away?** The moment it leaves ring 1 — and going away means the
 *    geometry is disposed, not merely hidden. "Heap growth ~0 MB/min" is a budget row.
 *
 * ## What the caller does
 *
 * ```ts
 * const loader = createTileLoader({ source, budget, materials });
 * loader.update({ x, z, forwardX, forwardZ });   // every frame; cheap when nothing moved
 * loader.residency.counts();                     // what the F3 overlay reads
 * loader.dispose();
 * ```
 *
 * `update` is deliberately synchronous and returns nothing. Streaming is a background
 * process with its own failure modes; a frame loop that awaited it would stall on a slow
 * CDN, and one that checked its return value would be making the streamer's decisions
 * twice.
 */

import {
  tileOriginLocal,
  TILE_SIZE_M,
  type SourceFeatureId,
  type TileId,
  type TileLodEntry,
  type TileLodRing,
  type TileManifest,
} from '@grandfun/shared';
import type { Object3D } from 'three';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { buildTileScene, type TileScene } from './tile-scene.js';
import { createTileModelLibrary, type TileModelLibrary } from './tile-models.js';
import { createTileDecoder, type TileDecoder } from './tile-decoder.js';
import {
  createTileResidency,
  ringForDistance,
  tileLoadPriority,
  type TileResidency,
} from './tile-residency.js';
import type { TileSource } from './tile-source.js';

/** Where the camera is and which way it is pointing, on the ground plane. */
export interface TileViewpoint {
  readonly x: number;
  readonly z: number;
  /** Unit forward vector on the ground plane. For heading θ this is `(sin θ, cos θ)`. */
  readonly forwardX: number;
  readonly forwardZ: number;
}

/** A tile that is in the scene right now. */
export interface ResidentTile {
  readonly tileId: TileId;
  /** The ring the streamer wanted. `scene.ring` is the LOD the bake actually had. */
  readonly ring: TileLodRing;
  readonly manifest: TileManifest;
  readonly scene: TileScene;
}

export interface TileLoaderStats {
  readonly mode: 'worker' | 'inline';
  readonly resident: number;
  readonly pending: number;
  readonly failed: number;
  readonly triangles: number;
  readonly drawCalls: number;
  /** Wall-clock milliseconds for the most recent decode, and the mean over the session. */
  readonly lastDecodeMs: number;
  readonly meanDecodeMs: number;
  readonly decodedTiles: number;
}

export interface TileLoaderOptions {
  readonly source: TileSource;
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
  /** Supply one to share the F3 overlay's view of residency. Created if omitted. */
  readonly residency?: TileResidency;
  /** Created if omitted: a worker in the browser, main-thread decode everywhere else. */
  readonly decoder?: TileDecoder;
  /** Geometry for instanced props. Created if omitted, with the default street tree. */
  readonly models?: TileModelLibrary;
  readonly maxConcurrentLoads?: number;
  /**
   * Called for every load failure with the tile it belonged to.
   *
   * There is no default handler that throws: a 404 on one tile of nineteen hundred is a
   * hole in the city, not a reason to stop the game.
   */
  readonly onTileError?: (tileId: TileId | null, error: unknown) => void;
}

export interface TileLoader {
  /** Call once a frame with the camera's ground position and heading. */
  update(view: TileViewpoint): void;
  readonly residency: TileResidency;
  stats(): TileLoaderStats;
  /** Every resident tile. The same array until a tile arrives or leaves. */
  tiles(): readonly ResidentTile[];
  tile(tileId: TileId): ResidentTile | null;
  /**
   * Resolves a `BatchedMesh` raycast hit to the stable id of the thing that was clicked.
   *
   * `object` is `intersection.object` and `batchId` is `intersection.batchId` from a
   * three.js raycast. This is the payoff for keeping `extras.grandfunFeatureId` intact
   * through decode and through `BatchedMesh.addInstance`.
   */
  featureAt(object: Object3D, batchId: number): SourceFeatureId | null;
  /** The tile an object in the scene belongs to, or `null` if it is not a tile's. */
  tileOf(object: Object3D): ResidentTile | null;
  /** Resolves once nothing is in flight. For tests and for "time to first drive". */
  whenIdle(): Promise<void>;
  dispose(): void;
}

/** Three at a time. See the header — this is a re-prioritisation latency decision. */
const DEFAULT_MAX_CONCURRENT_LOADS = 3;

/**
 * How far the camera must move before the resident set is recomputed.
 *
 * The plan only changes when a tile crosses a ring boundary, and a ring boundary is 750 m
 * from the camera, so replanning on every frame is 169 distance computations to discover
 * nothing. An eighth of a tile is frequent enough that a tile is queued long before it is
 * visible at any speed a car reaches, and rare enough that the planner is invisible in a
 * profile.
 */
const REPLAN_DISTANCE_M = TILE_SIZE_M / 8;

/**
 * Attempts before a tile is left alone.
 *
 * A tile that 404s will 404 again, and retrying it every replan turns one bad path into a
 * request storm. The count resets when the tile leaves ring 1, so a genuinely transient
 * failure recovers on the next approach.
 */
const MAX_ATTEMPTS = 2;

/**
 * The least time between two tiles being built on the main thread, a frame and a half at 60 Hz.
 *
 * Three loads that finish together would otherwise build three tiles inside one frame. That is
 * the hitch a driver feels when a new row of blocks arrives at once.
 */
const BUILD_GAP_MS = 25;

const HALF_TILE_M = TILE_SIZE_M / 2;

function now(): number {
  return globalThis.performance.now();
}

/**
 * The LOD to load for a requested ring.
 *
 * Exact match first. Failing that, the most detailed LOD that is no more detailed than
 * asked for — a bake that ships only ring 0 should still fill ring 1 rather than leave a
 * hole — and failing *that*, whatever the tile does have.
 */
export function pickLod(manifest: TileManifest, ring: TileLodRing): TileLodEntry | null {
  let best: TileLodEntry | null = null;
  for (const lod of manifest.lods) {
    if (lod.ring === ring) {
      return lod;
    }
    if (lod.ring < ring && (best === null || lod.ring > best.ring)) {
      best = lod;
    }
  }
  if (best !== null) {
    return best;
  }
  return manifest.lods[0] ?? null;
}

interface PlannedTile {
  readonly tileId: TileId;
  readonly ring: TileLodRing;
  readonly priority: number;
}

interface LoadingTile {
  readonly ring: TileLodRing;
  /** Set when the tile leaves range mid-load; checked after every await. */
  cancelled: boolean;
}

export function createTileLoader(options: TileLoaderOptions): TileLoader {
  const { source, budget, materials } = options;
  const residency = options.residency ?? createTileResidency();
  const decoder = options.decoder ?? createTileDecoder();
  const models = options.models ?? createTileModelLibrary();
  const ownsDecoder = options.decoder === undefined;
  const ownsModels = options.models === undefined;
  const maxConcurrent = Math.max(1, options.maxConcurrentLoads ?? DEFAULT_MAX_CONCURRENT_LOADS);

  const resident = new Map<TileId, ResidentTile>();
  // The same tiles as a list. It is asked for every frame, so it is made only when one changes.
  let residentList: readonly ResidentTile[] | null = null;
  let nextBuildAtMs = 0;
  const loading = new Map<TileId, LoadingTile>();
  const attempts = new Map<TileId, number>();
  // Every object a tile declared, not just its `BatchedMesh`. A raycast can land on the
  // ground or on a tree, and "which tile did I hit" is a question the editor asks of all
  // three buckets even though only one of them carries feature ids.
  const byObject = new Map<Object3D, ResidentTile>();

  let plan: readonly PlannedTile[] = [];
  let lastView: TileViewpoint | null = null;
  let indexTiles: readonly { readonly tileId: TileId; readonly x: number; readonly z: number }[] =
    [];
  let indexLoad: Promise<void> | null = null;
  let indexReady = false;
  let hasPlanned = false;
  let disposed = false;

  let decodedTiles = 0;
  let decodeTotalMs = 0;
  let lastDecodeMs = 0;

  const idleWaiters: (() => void)[] = [];

  function settleIdle(force = false): void {
    if (!force && loading.size > 0) {
      return;
    }
    const waiters = idleWaiters.splice(0, idleWaiters.length);
    for (const waiter of waiters) {
      waiter();
    }
  }

  function loadIndexOnce(): Promise<void> {
    if (indexLoad !== null) {
      return indexLoad;
    }
    // `Promise.try`, spelled out: `TileSource.loadIndex` returns a promise, but nothing
    // stops an implementation from throwing on the way to building one — the reference
    // implementation resolves its URI before it opens a request, and a bad base threw
    // there. A synchronous throw skips the `.catch` below entirely and escapes into the
    // caller, which is the render loop. The whole point of `onTileError` is that a city
    // that will not load is a hole in the world, not a dead frame.
    indexLoad = (async () => source.loadIndex())()
      .then((index) => {
        indexTiles = index.tiles.map((entry) => ({
          tileId: entry.tileId,
          x: entry.coord.x,
          z: entry.coord.z,
        }));
        indexReady = true;
      })
      .catch((cause: unknown) => {
        // Retried on the next frame: without an index there is no city at all, so this is
        // the one failure worth attempting again indefinitely.
        indexLoad = null;
        options.onTileError?.(null, cause);
      });
    return indexLoad;
  }

  function replan(view: TileViewpoint): void {
    const planned: PlannedTile[] = [];
    const next = new Map<TileId, TileLodRing>();

    for (const entry of indexTiles) {
      const origin = tileOriginLocal({ x: entry.x, z: entry.z });
      const distanceM = Math.hypot(
        origin.x + HALF_TILE_M - view.x,
        origin.z + HALF_TILE_M - view.z,
      );
      const ring = ringForDistance(distanceM);
      if (ring === 2) {
        // Ring 2 is skyline imposters, and there are none. Loading ring 1 geometry out to
        // the horizon instead would blow the triangle budget to draw a smudge.
        continue;
      }
      next.set(entry.tileId, ring);
      planned.push({
        tileId: entry.tileId,
        ring,
        priority: tileLoadPriority({
          cameraX: view.x,
          cameraZ: view.z,
          forwardX: view.forwardX,
          forwardZ: view.forwardZ,
          tile: { x: entry.x, z: entry.z },
          ring,
        }),
      });
    }

    planned.sort((left, right) => left.priority - right.priority);
    plan = planned;
    hasPlanned = true;

    for (const tileId of [...resident.keys()]) {
      if (!next.has(tileId)) {
        evict(tileId);
      }
    }
    for (const [tileId, inFlight] of loading) {
      if (next.get(tileId) !== inFlight.ring) {
        // Either it left the disc or it changed ring while in flight. Both mean the work
        // in progress is for the wrong thing; the next pump will start the right one.
        inFlight.cancelled = true;
      }
    }
    for (const tileId of [...attempts.keys()]) {
      if (!next.has(tileId)) {
        attempts.delete(tileId);
      }
    }
  }

  function evict(tileId: TileId): void {
    const tile = resident.get(tileId);
    if (tile === undefined) {
      return;
    }
    resident.delete(tileId);
    residentList = null;
    for (const object of tile.scene.objects) {
      byObject.delete(object);
    }
    tile.scene.dispose();
    residency.evict(tileId);
  }

  function pump(): void {
    if (disposed) {
      return;
    }
    for (const planned of plan) {
      if (loading.size >= maxConcurrent) {
        return;
      }
      if (loading.has(planned.tileId)) {
        continue;
      }
      const current = resident.get(planned.tileId);
      if (current !== undefined && current.ring === planned.ring) {
        continue;
      }
      if ((attempts.get(planned.tileId) ?? 0) >= MAX_ATTEMPTS) {
        continue;
      }
      void load(planned.tileId, planned.ring);
    }
  }

  /**
   * The binary placement buffers this LOD needs, keyed by the uri that named them.
   *
   * Only fetched when the LOD carries props, which by contract is ring 0 alone: 4 KB a
   * tile is nothing on its own and 1,900 requests for foliage nobody can resolve is not.
   * A set this build has no model for is still fetched — `buildTileScene` is the one that
   * knows which models exist, and skipping the request here would mean deciding that
   * twice, in two files, from two different tables.
   */
  async function fetchInstanceBuffers(
    manifest: TileManifest,
    lod: TileLodEntry,
  ): Promise<ReadonlyMap<string, ArrayBuffer>> {
    const buffers = new Map<string, ArrayBuffer>();
    if (!lod.hasProps) {
      return buffers;
    }
    for (const set of manifest.instanceSets) {
      if (set.kind !== 'binary') {
        continue;
      }
      buffers.set(set.asset.uri, await source.fetchInstances(manifest, set.asset.uri));
    }
    return buffers;
  }

  /** Resolves when this tile may be built: at once, unless another was built a moment ago. */
  async function buildTurn(): Promise<void> {
    const at = now();
    const waitMs = nextBuildAtMs - at;
    nextBuildAtMs = Math.max(at, nextBuildAtMs) + BUILD_GAP_MS;
    if (waitMs > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, waitMs);
      });
    }
  }

  async function load(tileId: TileId, ring: TileLodRing): Promise<void> {
    const job: LoadingTile = { ring, cancelled: false };
    loading.set(tileId, job);
    attempts.set(tileId, (attempts.get(tileId) ?? 0) + 1);
    // A tile already resident at another ring stays marked resident while its replacement
    // loads. Marking it pending would zero its triangles in the overlay's totals while its
    // geometry is still on screen — the accounting would be describing a different scene
    // from the one being drawn.
    if (!resident.has(tileId)) {
      residency.markPending(tileId, ring);
    }

    try {
      const manifest = await source.loadManifest(tileId);
      const lod = pickLod(manifest, ring);
      if (lod === null) {
        throw new Error(`Tile "${tileId}" declares no LOD at all`);
      }
      if (job.cancelled) {
        return;
      }

      const bytes = await source.fetchGeometry(manifest, lod.ring);
      if (job.cancelled) {
        return;
      }

      const startedAt = now();
      const payload = await decoder.decode(bytes);
      lastDecodeMs = now() - startedAt;
      decodeTotalMs += lastDecodeMs;
      decodedTiles += 1;
      if (job.cancelled) {
        return;
      }

      const instanceBuffers = await fetchInstanceBuffers(manifest, lod);
      if (job.cancelled) {
        return;
      }

      await buildTurn();
      if (job.cancelled) {
        return;
      }

      // The old LOD is dropped only once the new one is ready to take its place, so a tile
      // crossing a ring boundary never blinks out and back.
      evict(tileId);

      const scene = buildTileScene({
        manifest,
        ring: lod.ring,
        payload,
        instanceBuffers,
        models,
        materials,
        budget,
      });

      const tile: ResidentTile = { tileId, ring, manifest, scene };
      resident.set(tileId, tile);
      residentList = null;
      for (const object of scene.objects) {
        byObject.set(object, tile);
      }
      residency.markResident(tileId, ring, scene.cost);
      attempts.delete(tileId);
    } catch (cause) {
      // A failed *upgrade* leaves the tile as it was. Only a tile with nothing on screen
      // is recorded as failed.
      if (!resident.has(tileId)) {
        residency.markFailed(tileId, ring);
      }
      options.onTileError?.(tileId, cause);
    } finally {
      loading.delete(tileId);
      if (job.cancelled && !resident.has(tileId)) {
        residency.evict(tileId);
      }
      // Freeing a slot is the only moment a queued tile can start, so the pump runs here
      // rather than waiting for the next frame's `update` — and it runs *before* idle is
      // settled, so `whenIdle` cannot resolve in the gap between one load finishing and
      // its successor starting.
      pump();
      settleIdle();
    }
  }

  return {
    update(view: TileViewpoint): void {
      if (disposed) {
        return;
      }
      if (!indexReady) {
        void loadIndexOnce().then(() => {
          if (!disposed && indexReady && lastView !== null) {
            replan(lastView);
            pump();
          }
        });
      }

      const moved =
        lastView === null ||
        Math.hypot(view.x - lastView.x, view.z - lastView.z) >= REPLAN_DISTANCE_M;
      lastView = view;
      if (!moved && hasPlanned) {
        return;
      }
      if (indexReady) {
        replan(view);
        pump();
      }
    },

    residency,

    stats(): TileLoaderStats {
      const counts = residency.counts();
      return {
        mode: decoder.mode,
        resident: counts.resident,
        pending: counts.pending,
        failed: counts.failed,
        triangles: counts.triangles,
        drawCalls: counts.drawCalls,
        lastDecodeMs,
        meanDecodeMs: decodedTiles === 0 ? 0 : decodeTotalMs / decodedTiles,
        decodedTiles,
      };
    },

    tiles(): readonly ResidentTile[] {
      residentList ??= [...resident.values()];
      return residentList;
    },

    tile(tileId: TileId): ResidentTile | null {
      return resident.get(tileId) ?? null;
    },

    featureAt(object: Object3D, batchId: number): SourceFeatureId | null {
      const tile = byObject.get(object);
      if (tile === undefined) {
        return null;
      }
      // The index is only meaningful against the mesh the map was keyed by. Props are
      // `InstancedMesh`es that number from zero exactly as the `BatchedMesh` does, and both
      // reach here as a bare integer, so without this identity check a click on the seventh
      // tree resolves to the seventh building — and an edit delta would then target it.
      // Identity, not `instanceof`: pnpm resolves `three` per package, so a class compared
      // across the engine/editor boundary is not the same class.
      if (object !== tile.scene.batched) {
        return null;
      }
      return tile.scene.features.get(batchId) ?? null;
    },

    tileOf(object: Object3D): ResidentTile | null {
      return byObject.get(object) ?? null;
    },

    whenIdle(): Promise<void> {
      if (loading.size === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },

    dispose(): void {
      disposed = true;
      for (const job of loading.values()) {
        job.cancelled = true;
      }
      source.abortAll();
      for (const tileId of [...resident.keys()]) {
        evict(tileId);
      }
      if (ownsDecoder) {
        decoder.dispose();
      }
      if (ownsModels) {
        models.dispose();
      }
      plan = [];
      hasPlanned = false;
      // Forced: the cancelled jobs are still in `loading` until their promises unwind, and
      // a caller awaiting `whenIdle()` across a teardown would otherwise never be resolved.
      settleIdle(true);
    },
  };
}

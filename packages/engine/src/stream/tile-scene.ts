/**
 * A manifest and a decoded payload in; a tile standing in the right place out.
 *
 * Everything under `stream/` up to this point handles one half of a tile each —
 * `tile-source.ts` fetches bytes, `tile-decode.ts` turns geometry bytes into arrays,
 * `tile-instances.ts` turns a placement buffer into transforms, `tile-models.ts` supplies
 * the prop geometry the placements refer to, `tile-mesh.ts` turns all of that into the
 * three buckets. None of them reads a {@link TileManifest}. This file is the one that
 * does, and it is therefore the one that answers the two questions a manifest exists to
 * answer: **where does this tile go**, and **what is it allowed to contain at this LOD**.
 *
 * ## Where the tile goes
 *
 * The world offset is derived from `manifest.coord`, not read from `manifest.originLocal`.
 * They should agree, and {@link tileSceneOrigin} throws if they do not — but only one of
 * them is load-bearing. `isTileManifest` already checks `tileIdFromCoord(coord) === tileId`,
 * so `coord` is welded to the id the streamer asked for, while `originLocal` is a free
 * field that a bake can compute wrongly without any validator noticing. Trusting the
 * derived value makes a 250 m placement error a loud failure at load instead of a
 * neighbourhood that is quietly one block east of where the streamer thinks it is.
 *
 * The exception is height. `tileOriginLocal` reports `y = 0` because the grid is flat and
 * says nothing about terrain; the manifest's `y` is measured by the bake. So `x`/`z` come
 * from the grid and `y` comes from the manifest, which is also the only combination under
 * which a tile on a hill lands at the right altitude.
 *
 * ## What the tile may contain
 *
 * `instanceSets` are a property of the *tile*, but props are a property of the *ring* —
 * `TileLodEntry.hasProps` is false for ring 1 and above. A tile 1.2 km away that placed its
 * 203 street trees anyway would cost the same 3,248 triangles as the one under the camera,
 * for foliage two pixels across. So the LOD entry gates the instance sets, and a manifest
 * that lists props at ring 1 gets them dropped rather than drawn.
 */

import {
  tileOriginLocal,
  type LocalPosition,
  type ModelId,
  type SourceFeatureId,
  type TileId,
  type TileLodEntry,
  type TileLodRing,
  type TileManifest,
} from '@grandfun/shared';
import type { Object3D } from 'three';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import type { Blocker } from '../vehicle/collision.js';
import type { TileGeometryPayload } from './tile-decode.js';
import { readInstancePlacements, relativeToOrigin } from './tile-instances.js';
import { buildTileMeshes, type TilePropSet } from './tile-mesh.js';
import type { TileModelLibrary } from './tile-models.js';

/** Thrown when a manifest cannot be turned into a tile that belongs anywhere. */
export class TileSceneError extends Error {
  readonly tileId: TileId;

  constructor(message: string, tileId: TileId) {
    super(`${message} (${tileId})`);
    this.name = 'TileSceneError';
    this.tileId = tileId;
  }
}

/**
 * What one resident tile costs the frame.
 *
 * `triangles` and `drawCalls` are named to match
 * {@link import('./tile-residency.js').TileResidency.markResident}'s `cost`, so a loader
 * hands this straight to the residency table and the F3 overlay's "tiles resident" line
 * and its triangle total cannot disagree about the same tile.
 */
export interface TileSceneCost {
  readonly triangles: number;
  readonly drawCalls: number;
  /** Buildings in the `BatchedMesh` — one individually pickable, cullable instance each. */
  readonly buildings: number;
  /** Prop instances placed. Not one draw call each; that is what bucket 2 is for. */
  readonly props: number;
}

/** One tile, resident in the scene. */
export interface TileScene {
  readonly tileId: TileId;
  readonly ring: TileLodRing;
  /** The point every object below is parented at, in local ENU metres. */
  readonly originLocal: LocalPosition;
  /**
   * The objects this tile put in the scene.
   *
   * Not a `Group`. {@link SceneBudget} is the only supported route into the scene graph
   * and it declares and parents each element itself, so a tile that hid its meshes inside
   * a group of its own would be three findings in `budget.audit()` rather than a tidier
   * hierarchy. `dispose` is the handle for removing a tile; this list is for inspection.
   */
  readonly objects: readonly Object3D[];
  /** `BatchedMesh` instance id → stable upstream id. The editor's picking contract. */
  readonly features: ReadonlyMap<number, SourceFeatureId>;
  /**
   * The one mesh {@link TileScene.features} is keyed by, or `null` for a tile with no
   * buildings.
   *
   * Held so a lookup can check *which* object was hit before trusting the index. A tile's
   * `BatchedMesh` numbers its instances from zero and so does every `InstancedMesh` of
   * props beside it, and both arrive at `featureAt` as a bare integer — so without this,
   * clicking the seventh tree returns the seventh building.
   */
  readonly batched: Object3D | null;
  /** This tile's building footprints in world metres — see {@link TileMeshes.blockers}. */
  readonly blockers: readonly Blocker[];
  readonly cost: TileSceneCost;
  /**
   * Instance sets this build of the runtime has no model for.
   *
   * Not an error — a bake may name props whose art ships later, and a missing bench is
   * not a reason to fail the tile it stands on. Surfaced so the overlay can say so.
   */
  readonly missingModels: readonly ModelId[];
  /** Removes the tile from the scene and frees the geometry it owns. Shared state stays. */
  dispose(): void;
}

export interface BuildTileSceneOptions {
  readonly manifest: TileManifest;
  readonly ring: TileLodRing;
  /** The decoded contents of this ring's GLB, from `decodeTileGeometry`. */
  readonly payload: TileGeometryPayload;
  /**
   * Bytes for each *binary* instance set, keyed by the set's `asset.uri` — exactly the uri
   * `TileSource.fetchInstances` was called with. Inline sets need no entry.
   */
  readonly instanceBuffers?: ReadonlyMap<string, ArrayBuffer>;
  readonly models: TileModelLibrary;
  readonly materials: MaterialRegistry;
  readonly budget: SceneBudget;
}

/**
 * Where this tile's geometry is parented, in local ENU metres.
 *
 * `x`/`z` from the grid, `y` from the bake — see this file's header for why the two
 * sources are not interchangeable.
 */
export function tileSceneOrigin(manifest: TileManifest): LocalPosition {
  const grid = tileOriginLocal(manifest.coord, manifest.tileSizeM);
  if (grid.x !== manifest.originLocal.x || grid.z !== manifest.originLocal.z) {
    throw new TileSceneError(
      `Manifest origin (${String(manifest.originLocal.x)}, ${String(manifest.originLocal.z)}) ` +
        `is not tile (${String(manifest.coord.x)}, ${String(manifest.coord.z)}) at ` +
        `${String(manifest.tileSizeM)} m, which is ` +
        `(${String(grid.x)}, ${String(grid.z)})`,
      manifest.tileId,
    );
  }
  return { x: grid.x, y: manifest.originLocal.y, z: grid.z };
}

function lodEntry(manifest: TileManifest, ring: TileLodRing): TileLodEntry {
  const entry = manifest.lods.find((candidate) => candidate.ring === ring);
  if (entry === undefined) {
    throw new TileSceneError(`Manifest has no LOD ring ${String(ring)}`, manifest.tileId);
  }
  return entry;
}

/**
 * The manifest's instance sets, expanded and rebased onto the tile origin.
 *
 * Mutates `missingModels` rather than returning a second value: it is diagnostics, and
 * threading a tuple through for it would make the caller read worse than the thing it
 * reports.
 */
function propSetsFor(
  options: BuildTileSceneOptions,
  originLocal: LocalPosition,
  missingModels: ModelId[],
): TilePropSet[] {
  const sets: TilePropSet[] = [];
  for (const set of options.manifest.instanceSets) {
    const geometry = options.models.geometry(set.modelId);
    if (geometry === null) {
      missingModels.push(set.modelId);
      continue;
    }
    const bytes =
      set.kind === 'binary' ? (options.instanceBuffers?.get(set.asset.uri) ?? null) : null;
    // Placements are absolute local-frame metres; the mesh is parented at the origin.
    const placements = readInstancePlacements(set, bytes).map((placement) =>
      relativeToOrigin(placement, originLocal),
    );
    sets.push({ modelId: set.modelId, geometry, placements });
  }
  return sets;
}

/**
 * Builds one tile at one LOD and declares it to the budget.
 *
 * Synchronous and free of I/O: the bytes are already fetched and already decoded, so this
 * runs on the main thread between two frames and its cost is one `BatchedMesh` allocation
 * plus one matrix write per prop. Nothing here constructs a material — they come from the
 * capped registry by key, so the fortieth resident tile still costs the same three
 * programs as the first.
 */
export function buildTileScene(options: BuildTileSceneOptions): TileScene {
  const { manifest, ring, payload } = options;
  const entry = lodEntry(manifest, ring);
  const originLocal = tileSceneOrigin(manifest);

  const missingModels: ModelId[] = [];
  // Ring 1 and beyond carry no props, whatever the manifest lists — see the header.
  const props = entry.hasProps ? propSetsFor(options, originLocal, missingModels) : [];

  const meshes = buildTileMeshes({
    // Unique per resident LOD, because a tile crossing a ring boundary has both its old
    // and its new LOD declared for the frame between the build and the eviction.
    elementPrefix: `${manifest.tileId}:lod${String(ring)}`,
    originLocal,
    payload,
    props,
    budget: options.budget,
    materials: options.materials,
  });

  let placed = 0;
  for (const set of props) {
    placed += set.placements.length;
  }

  return {
    tileId: manifest.tileId,
    ring,
    originLocal,
    objects: meshes.objects,
    features: meshes.features,
    batched: meshes.batched,
    blockers: meshes.blockers,
    cost: {
      triangles: meshes.triangles,
      drawCalls: meshes.drawCalls,
      buildings: payload.batched.length,
      props: placed,
    },
    missingModels,
    dispose(): void {
      meshes.dispose();
    },
  };
}

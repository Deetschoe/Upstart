/**
 * The delta read path: `final tile = generated_base + rules + ordered human deltas`,
 * with this file being the runtime's implementation of the third term.
 *
 * Until now deltas were write-only — the editor published them and nothing ever read
 * them back, so a saved block vanished on reload. This layer watches the resident tile
 * set, fetches each tile's `TileDeltaDocument` once, folds the ordered ops into a net
 * state, and renders it:
 *
 *   - `add`      → grouped by model, one `InstancedMesh` per model per tile;
 *   - `delete`   → the baked `BatchedMesh` instance is hidden (never destroyed — the
 *                  base geometry must survive, deltas are a layer, not a bake edit);
 *   - `replace`  → the baked instance is hidden and the named model drawn in its place,
 *                  at the baked position when the delta's transform is null;
 *   - `move`     → applied to delta-added features; a move of a *baked* feature is
 *                  logged and skipped (the runtime draws bakes as-is).
 *   - `setHeight`→ logged and skipped, same reason.
 *
 * ponytail: move/setHeight on baked features render as no-ops here; the authoring loop
 * this goal ships only writes add/replace. Wire baked-instance matrix edits when an
 * editor workflow actually saves one.
 *
 * A delta position with `y === 0` is snapped to the ground by raycast against the
 * tile's own meshes: authored placements come from 2-D census data that knows the
 * street plan but not the terrain.
 */

import {
  compareDeltas,
  isTileDeltaDocument,
  type EditDelta,
  type LocalTransform,
  type ModelId,
  type SourceFeatureId,
  type TileDeltaDocument,
  type TileId,
} from '@grandfun/shared';
import {
  BatchedMesh,
  InstancedMesh,
  Mesh,
  Matrix4,
  Quaternion,
  Raycaster,
  Vector3,
  type BufferGeometry,
} from 'three';
import { setStreetLamps } from '../render/city-shader.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { pushOut, type Blocker } from '../world/blockers.js';
import { footprintBlocker } from '../world/footprint.js';
import type { ContentModels } from './content-models.js';
import { LAMP_HEAD_OFFSET, LAMP_POST_MODEL_ID } from './lamp-post.js';
import type { ResidentTile } from './tile-loader.js';

/** One delta-placed feature, resident in the scene. The gameplay layer's contract. */
export interface PlacedFeature {
  readonly featureId: SourceFeatureId;
  readonly modelId: ModelId;
  readonly tileId: TileId;
  /** Final position in absolute local metres, after any ground snap. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
}

export interface DeltaLayerOptions {
  /** `GET {deltasUri}{tileId}` returns the tile's delta document (404/empty ok). */
  readonly deltasUri: string;
  /** Model folders to resolve geometry from, first match wins. */
  readonly libraries: readonly ContentModels[];
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
}

export interface DeltaLayer {
  /** Call once a frame with the loader's resident tiles. Cheap when nothing changed. */
  update(tiles: readonly ResidentTile[]): void;
  /** Every delta-placed feature currently in the scene. */
  features(): readonly PlacedFeature[];
  /**
   * The walls of a tile as edited: a replaced building's are those of the model standing there
   * now, and a deleted one's are gone. Rebuilt whenever {@link version} says something changed.
   */
  blockers(tile: ResidentTile): readonly Blocker[];
  /**
   * The roof of the replacement model over a point, or `null` where there is none.
   *
   * A height probe casts rays at the tile, where the building that was replaced is hidden.
   */
  roofAt(x: number, z: number): number | null;
  /** Bumped whenever the placed set changes, so consumers can rebuild lazily. */
  readonly version: number;
  /**
   * Hides or restores one placed feature's instance (a stolen bike, an emptied can).
   * Visual only — the delta log is untouched. Returns false for unknown ids.
   */
  setFeatureVisible(featureId: SourceFeatureId, visible: boolean): boolean;
  /**
   * Shows or hides everything this layer has drawn, for as long as another world is up. Asked
   * every frame, like the tiles: a document already on its way lands after the change.
   */
  setVisible(visible: boolean): void;
  /**
   * Leans one placed feature away from a push, about its own base: a punched can rocking.
   *
   * `0` puts it back exactly. {@link version} is left alone, because this runs on every frame of
   * a wobble and nothing has been added or removed. Returns false for unknown ids.
   */
  tiltFeature(
    featureId: SourceFeatureId,
    directionX: number,
    directionZ: number,
    angleRad: number,
  ): boolean;
  dispose(): void;
}

interface NetAdd {
  modelId: ModelId;
  transform: LocalTransform;
}

interface NetState {
  readonly adds: ReadonlyMap<SourceFeatureId, NetAdd>;
  readonly hiddenBaked: ReadonlySet<SourceFeatureId>;
  readonly replacements: readonly {
    readonly target: SourceFeatureId;
    readonly modelId: ModelId;
    readonly transform: LocalTransform | null;
  }[];
}

/** Folds an ordered delta log into the net state the scene should show. */
export function foldDeltas(deltas: readonly EditDelta[]): NetState {
  const adds = new Map<SourceFeatureId, NetAdd>();
  const hiddenBaked = new Set<SourceFeatureId>();
  const replacements: {
    target: SourceFeatureId;
    modelId: ModelId;
    transform: LocalTransform | null;
  }[] = [];

  for (const delta of [...deltas].sort(compareDeltas)) {
    switch (delta.op) {
      case 'add':
        adds.set(delta.featureId, { modelId: delta.modelId, transform: delta.transform });
        break;
      case 'move': {
        const added = adds.get(delta.target);
        if (added !== undefined) {
          added.transform = delta.transform;
        } else {
          console.warn(`delta move of baked feature ${delta.target} is not rendered`);
        }
        break;
      }
      case 'delete':
        if (!adds.delete(delta.target)) {
          hiddenBaked.add(delta.target);
        }
        break;
      case 'replace': {
        const added = adds.get(delta.target);
        if (added !== undefined) {
          added.modelId = delta.modelId;
          if (delta.transform !== null) {
            added.transform = delta.transform;
          }
        } else {
          hiddenBaked.add(delta.target);
          replacements.push({
            target: delta.target,
            modelId: delta.modelId,
            transform: delta.transform,
          });
        }
        break;
      }
      case 'setHeight':
        console.warn(`delta setHeight on ${delta.target} is not rendered`);
        break;
    }
  }
  return { adds, hiddenBaked, replacements };
}

interface AppliedTile {
  /** Identity of the TileScene the application was made against. */
  readonly scene: ResidentTile['scene'];
  readonly declaredIds: readonly string[];
  readonly meshes: readonly InstancedMesh[];
  readonly placed: readonly PlacedFeature[];
  /** featureId → its instanced slot, for setFeatureVisible. */
  readonly slots: ReadonlyMap<
    SourceFeatureId,
    { readonly mesh: InstancedMesh; readonly index: number; readonly matrix: Matrix4 }
  >;
  /** Baked BatchedMesh instances hidden by this application, to restore on dispose. */
  readonly hiddenInstances: readonly number[];
  readonly blockers: readonly Blocker[];
  /** The part of `blockers` that belongs to replacement models. */
  readonly modelled: readonly Blocker[];
}

const DOWN = new Vector3(0, -1, 0);
/** Scratch for `tiltFeature`, which runs every frame a can is rocking. */
const tilted = new Matrix4();
const tiltAxis = new Vector3();
const tiltBase = new Vector3();
/** Cast from well above any roof on the block; the DEM keeps y under ~40 m here. */
const SNAP_FROM_M = 120;

export function createDeltaLayer(options: DeltaLayerOptions): DeltaLayer {
  const docs = new Map<TileId, TileDeltaDocument | null>();
  const fetching = new Set<TileId>();
  const applied = new Map<TileId, AppliedTile>();
  let version = 0;
  let disposed = false;
  let shown = true;
  // The tile list that has nothing left to do, so a frame with no news costs one comparison.
  let settledTiles: readonly ResidentTile[] | null = null;
  let featureList: readonly PlacedFeature[] | null = null;
  let featureListVersion = -1;

  const raycaster = new Raycaster();

  function fetchDoc(tileId: TileId): void {
    if (fetching.has(tileId)) {
      return;
    }
    fetching.add(tileId);
    void (async () => {
      try {
        const response = await fetch(`${options.deltasUri}${tileId}`);
        if (!response.ok) {
          docs.set(tileId, null);
          return;
        }
        const parsed: unknown = await response.json();
        docs.set(tileId, isTileDeltaDocument(parsed) ? parsed : null);
      } catch {
        // Same posture as a tile 404: no deltas is a plainer city, not a failure.
        docs.set(tileId, null);
      } finally {
        fetching.delete(tileId);
      }
    })();
  }

  function groundYAt(tile: ResidentTile, x: number, z: number): number {
    raycaster.set(new Vector3(x, SNAP_FROM_M, z), DOWN);
    let best: number | null = null;
    for (const object of tile.scene.objects) {
      // Terrain only: the merged ground/roads mesh. Casting against the instanced props
      // once stood a whole facade on top of a street tree's canopy, and the batched
      // buildings would answer with their roofs.
      if (
        !(object instanceof Mesh) ||
        object instanceof BatchedMesh ||
        object instanceof InstancedMesh
      ) {
        continue;
      }
      object.updateWorldMatrix(true, false);
      const hits = raycaster.intersectObject(object, false);
      const hit = hits[0];
      if (hit !== undefined && (best === null || hit.point.y > best)) {
        best = hit.point.y;
      }
    }
    return best ?? tile.scene.originLocal.y;
  }

  function geometryFor(
    modelId: ModelId,
  ): { geometry: BufferGeometry; library: ContentModels } | null {
    for (const library of options.libraries) {
      const geometry = library.geometry(modelId);
      if (geometry !== null) {
        return { geometry, library };
      }
    }
    return null;
  }

  function apply(tile: ResidentTile, doc: TileDeltaDocument | null): void {
    const declaredIds: string[] = [];
    const meshes: InstancedMesh[] = [];
    const placed: PlacedFeature[] = [];
    const slots = new Map<
      SourceFeatureId,
      { mesh: InstancedMesh; index: number; matrix: Matrix4 }
    >();
    const hiddenInstances: number[] = [];
    const modelled: Blocker[] = [];
    let blockers = tile.scene.blockers;

    if (doc !== null && doc.deltas.length > 0) {
      const net = foldDeltas(doc.deltas);
      const origin = tile.scene.originLocal;
      const batched = tile.scene.batched instanceof BatchedMesh ? tile.scene.batched : null;

      // featureId → BatchedMesh instance id, inverted once.
      const instanceOf = new Map<SourceFeatureId, number>();
      for (const [instanceId, featureId] of tile.scene.features) {
        instanceOf.set(featureId, instanceId);
      }

      const toHide = new Set(net.hiddenBaked);
      if (batched !== null) {
        for (const featureId of toHide) {
          const instanceId = instanceOf.get(featureId);
          if (instanceId !== undefined) {
            batched.setVisibleAt(instanceId, false);
            hiddenInstances.push(instanceId);
          }
        }
      }

      // Replacements first, then adds — both are instanced, and a replacement whose
      // transform is null inherits the baked instance's translation.
      interface Placement {
        readonly featureId: SourceFeatureId;
        readonly modelId: ModelId;
        readonly transform: LocalTransform | null;
        readonly bakedInstance: number | null;
      }
      const placements: Placement[] = [];
      for (const replacement of net.replacements) {
        placements.push({
          featureId: replacement.target,
          modelId: replacement.modelId,
          transform: replacement.transform,
          bakedInstance: instanceOf.get(replacement.target) ?? null,
        });
      }
      for (const [featureId, add] of net.adds) {
        placements.push({
          featureId,
          modelId: add.modelId,
          transform: add.transform,
          bakedInstance: null,
        });
      }

      // A replacement whose model has not shipped keeps the walls it had: nothing is drawn there,
      // but the lot is still not somewhere to walk.
      const standing = new Set<number>();
      const byModel = new Map<ModelId, Placement[]>();
      for (const placement of placements) {
        const group = byModel.get(placement.modelId);
        if (group === undefined) {
          byModel.set(placement.modelId, [placement]);
        } else {
          group.push(placement);
        }
      }

      const translation = new Vector3();
      const rotation = new Quaternion();
      const scaling = new Vector3();
      const bakedMatrix = new Matrix4();
      const worldMatrix = new Matrix4();

      for (const [modelId, group] of byModel) {
        const resolved = geometryFor(modelId);
        if (resolved === null) {
          // Same posture as tile-models: art that ships later, not a failed tile.
          for (const { bakedInstance } of group) {
            if (bakedInstance !== null) {
              standing.add(bakedInstance);
            }
          }
          continue;
        }
        const mesh = new InstancedMesh(
          resolved.geometry,
          options.materials.get(resolved.library.materialKey),
          group.length,
        );
        mesh.castShadow = false;
        mesh.receiveShadow = false;

        for (let index = 0; index < group.length; index += 1) {
          const placement = group[index];
          if (placement === undefined) {
            continue;
          }
          let yawRad = 0;
          if (placement.transform !== null) {
            const position = placement.transform.position;
            const snappedY =
              position.y === 0 ? groundYAt(tile, position.x, position.z) : position.y;
            translation.set(position.x - origin.x, snappedY - origin.y, position.z - origin.z);
            const q = placement.transform.rotation;
            rotation.set(q.x, q.y, q.z, q.w);
            scaling.set(
              placement.transform.scale.x,
              placement.transform.scale.y,
              placement.transform.scale.z,
            );
            yawRad = 2 * Math.atan2(q.y, q.w);
          } else if (placement.bakedInstance !== null && batched !== null) {
            batched.getMatrixAt(placement.bakedInstance, bakedMatrix);
            translation.setFromMatrixPosition(bakedMatrix);
            rotation.identity();
            scaling.setScalar(1);
          } else {
            continue;
          }
          const matrix = new Matrix4().compose(translation, rotation, scaling);
          mesh.setMatrixAt(index, matrix);
          slots.set(placement.featureId, { mesh, index, matrix });
          if (placement.bakedInstance !== null) {
            worldMatrix.makeTranslation(origin.x, origin.y, origin.z).multiply(matrix);
            modelled.push(
              footprintBlocker(
                resolved.geometry.getAttribute('position').array,
                resolved.geometry.index?.array ?? null,
                worldMatrix.elements,
              ),
            );
          }
          placed.push({
            featureId: placement.featureId,
            modelId,
            tileId: tile.tileId,
            x: translation.x + origin.x,
            y: translation.y + origin.y,
            z: translation.z + origin.z,
            yawRad,
          });
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.position.set(origin.x, origin.y, origin.z);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();

        const id = `${tile.tileId}:lod${String(tile.scene.ring)}:delta:${modelId}`;
        options.budget.addInstanced(
          id,
          mesh,
          `${tile.tileId} ${String(group.length)}× ${modelId} (deltas)`,
        );
        declaredIds.push(id);
        meshes.push(mesh);
      }
      const gone = new Set(hiddenInstances.filter((instanceId) => !standing.has(instanceId)));
      blockers = [
        ...tile.scene.blockers.filter((_, instanceId) => !gone.has(instanceId)),
        ...modelled,
      ];
    }

    applied.set(tile.tileId, {
      scene: tile.scene,
      declaredIds,
      meshes,
      placed,
      slots,
      hiddenInstances,
      blockers,
      modelled,
    });
    version += 1;
    publishLamps();
  }

  /** What has been knocked down or taken: a post that is gone gives no light. */
  const hidden = new Set<SourceFeatureId>();
  const lampAt = new Vector3();
  const lampTurn = new Quaternion();
  const UP = new Vector3(0, 1, 0);

  /** Hands the ground shader every lantern that is standing, so its light falls where it hangs. */
  function publishLamps(): void {
    const lanterns: Vector3[] = [];
    for (const entry of shown ? applied.values() : []) {
      for (const feature of entry.placed) {
        if (feature.modelId === LAMP_POST_MODEL_ID && !hidden.has(feature.featureId)) {
          lampTurn.setFromAxisAngle(UP, feature.yawRad);
          lampAt.copy(LAMP_HEAD_OFFSET).applyQuaternion(lampTurn);
          lanterns.push(new Vector3(feature.x, feature.y, feature.z).add(lampAt));
        }
      }
    }
    setStreetLamps(lanterns);
  }

  function unapply(tileId: TileId): void {
    const entry = applied.get(tileId);
    if (entry === undefined) {
      return;
    }
    applied.delete(tileId);
    // Built again, everything on it stands again.
    for (const { featureId } of entry.placed) {
      hidden.delete(featureId);
    }
    for (const id of entry.declaredIds) {
      options.budget.remove(id);
    }
    for (const mesh of entry.meshes) {
      mesh.dispose();
    }
    // The batched mesh may already be disposed if the tile itself was evicted; restoring
    // visibility is only meaningful when this layer outlives the application (re-apply).
    version += 1;
    publishLamps();
  }

  return {
    update(tiles: readonly ResidentTile[]): void {
      if (disposed || tiles === settledTiles) {
        return;
      }
      let waiting = false;
      const current = new Map<TileId, ResidentTile>();
      for (const tile of tiles) {
        current.set(tile.tileId, tile);
      }

      for (const [tileId, entry] of applied) {
        const tile = current.get(tileId);
        if (tile === undefined || tile.scene !== entry.scene) {
          unapply(tileId);
        }
      }

      for (const tile of tiles) {
        if (applied.has(tile.tileId)) {
          continue;
        }
        const doc = docs.get(tile.tileId);
        if (doc === undefined) {
          fetchDoc(tile.tileId);
          waiting = true;
          continue;
        }
        const librariesReady = options.libraries.every((library) => library.ready);
        if (!librariesReady) {
          waiting = true;
          continue;
        }
        apply(tile, doc);
      }
      settledTiles = waiting ? null : tiles;
    },

    features(): readonly PlacedFeature[] {
      // Asked for every frame by the driving code, and `version` moves whenever the answer does.
      if (featureList === null || featureListVersion !== version) {
        const all: PlacedFeature[] = [];
        for (const entry of applied.values()) {
          all.push(...entry.placed);
        }
        featureList = all;
        featureListVersion = version;
      }
      return featureList;
    },

    blockers(tile: ResidentTile): readonly Blocker[] {
      const entry = applied.get(tile.tileId);
      return entry?.scene === tile.scene ? entry.blockers : tile.scene.blockers;
    },

    roofAt(x: number, z: number): number | null {
      for (const entry of applied.values()) {
        for (const blocker of entry.modelled) {
          if (pushOut(x, z, 0, blocker) !== null) {
            return blocker.maxY;
          }
        }
      }
      return null;
    },

    get version(): number {
      return version;
    },

    setFeatureVisible(featureId: SourceFeatureId, visible: boolean): boolean {
      for (const entry of applied.values()) {
        const slot = entry.slots.get(featureId);
        if (slot !== undefined) {
          if (visible) {
            slot.mesh.setMatrixAt(slot.index, slot.matrix);
          } else {
            // Zero scale rather than removal: instance counts are fixed at build time.
            const zero = new Matrix4().makeScale(0, 0, 0).copyPosition(slot.matrix);
            slot.mesh.setMatrixAt(slot.index, zero);
          }
          slot.mesh.instanceMatrix.needsUpdate = true;
          version += 1;
          if (hidden.has(featureId) === visible) {
            if (visible) hidden.delete(featureId);
            else hidden.add(featureId);
            publishLamps();
          }
          return true;
        }
      }
      return false;
    },

    setVisible(visible: boolean): void {
      if (visible !== shown) {
        shown = visible;
        publishLamps();
      }
      for (const entry of applied.values()) {
        for (const mesh of entry.meshes) {
          mesh.visible = visible;
        }
      }
    },

    tiltFeature(
      featureId: SourceFeatureId,
      directionX: number,
      directionZ: number,
      angleRad: number,
    ): boolean {
      for (const entry of applied.values()) {
        const slot = entry.slots.get(featureId);
        if (slot === undefined) {
          continue;
        }
        const length = Math.hypot(directionX, directionZ);
        if (angleRad === 0 || length === 0) {
          tilted.copy(slot.matrix);
        } else {
          tiltBase.setFromMatrixPosition(slot.matrix);
          tiltAxis.set(directionZ / length, 0, -directionX / length);
          tilted.makeRotationAxis(tiltAxis, angleRad).multiply(slot.matrix);
          // The rotation swung the base round the tile's origin; the can turns on its own foot.
          tilted.setPosition(tiltBase);
        }
        slot.mesh.setMatrixAt(slot.index, tilted);
        slot.mesh.instanceMatrix.needsUpdate = true;
        return true;
      }
      return false;
    },

    dispose(): void {
      disposed = true;
      for (const tileId of [...applied.keys()]) {
        unapply(tileId);
      }
      docs.clear();
    },
  };
}

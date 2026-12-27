/**
 * Decoded buffers in, declared scene elements out.
 *
 * This file is where a tile stops being data and starts costing frame time, so it is also
 * where the three-bucket rule is obeyed literally. A tile produces at most three kinds of
 * object and nothing else:
 *
 * | Bucket          | What goes in it                     | Why that one                        |
 * | --------------- | ----------------------------------- | ----------------------------------- |
 * | merged static   | ground, roads, kerbs                | one buffer, one call, never picked  |
 * | `BatchedMesh`   | every building                      | individually culled, and *pickable* |
 * | `InstancedMesh` | street trees and other props        | one geometry, N transforms          |
 *
 * Buildings are bucket 3 rather than bucket 1 for one reason: the editor has to be able to
 * click one. A merged tile is a single `Mesh` whose raycast hit tells you a triangle index
 * and nothing else, whereas `BatchedMesh` reports the instance that was hit — and this
 * file keeps the instance-to-{@link SourceFeatureId} map that turns that number into the
 * stable id an edit delta targets. Dropping that map is the same as dropping the ids out
 * of the glTF: picking silently becomes impossible.
 *
 * Everything is parented at the manifest's `originLocal` and holds tile-relative vertices.
 * Positions inside the GLB are already relative; instance placements are not, and
 * `relativeToOrigin` in `./tile-instances.js` reconciles the two.
 */

import { type InstancePlacement, type LocalPosition, type SourceFeatureId } from '@grandfun/shared';
import {
  BatchedMesh,
  BufferAttribute,
  BufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Object3D,
} from 'three';
import type { MaterialRegistry } from '../render/materials.js';
import { triangleCount, type SceneBudget } from '../render/scene-budget.js';
import type { Blocker } from '../world/blockers.js';
import { footprintBlocker } from '../world/footprint.js';
import type { TileGeometryPayload, TileMeshPart } from './tile-decode.js';
import { paintTile } from './tile-paint.js';

const UP_AXIS = new Vector3(0, 1, 0);

/** One instance set, already expanded and rebased onto the tile origin. */
export interface TilePropSet {
  readonly modelId: string;
  readonly geometry: BufferGeometry;
  readonly placements: readonly InstancePlacement[];
}

export interface BuildTileMeshesOptions {
  /** Used to name the elements declared to the budget. Must be unique per resident LOD. */
  readonly elementPrefix: string;
  readonly originLocal: LocalPosition;
  readonly payload: TileGeometryPayload;
  readonly props: readonly TilePropSet[];
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
}

export interface TileMeshes {
  readonly objects: readonly Object3D[];
  readonly merged: Mesh | null;
  readonly batched: BatchedMesh | null;
  readonly instanced: readonly InstancedMesh[];
  /**
   * `BatchedMesh` instance id → stable upstream id.
   *
   * This is the entire picking contract. A raycast against `batched` yields
   * `intersection.batchId`; this map turns it into the id an edit delta can target.
   */
  readonly features: ReadonlyMap<number, SourceFeatureId>;
  /**
   * One world-space footprint per building, for anything that has to not drive into them.
   *
   * Only bucket 3 contributes. Ground and roads are the surface you move *on* and props are
   * street furniture a car is expected to flatten, so neither belongs here — this is the
   * same three-bucket split the rest of the file turns on, read for collision instead of
   * for draw calls.
   *
   * Indexed by `BatchedMesh` instance id, so an edit that hides a building can drop its walls.
   */
  readonly blockers: readonly Blocker[];
  readonly triangles: number;
  readonly drawCalls: number;
  /** Removes every element from the budget and releases the geometry this tile owns. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Geometry assembly
// ---------------------------------------------------------------------------

/** One painted part as a standalone geometry. */
function partGeometry(part: TileMeshPart): BufferGeometry {
  const { position, color, index, surface } = part;
  if (color === null || index === null || surface === undefined) {
    throw new Error(`Tile part "${part.name}" reached the scene without being painted`);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute(
    'color',
    new BufferAttribute(color.array, color.itemSize, color.normalized),
  );
  geometry.setAttribute('surfaceA', new BufferAttribute(surface.a, 4));
  geometry.setAttribute('surfaceB', new BufferAttribute(surface.b, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  // `BatchedMesh` needs a per-geometry bounding box to cull instances independently —
  // which is the only reason buildings are in bucket 3 rather than bucket 1.
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function placeAt(object: Object3D, originLocal: LocalPosition): void {
  object.position.set(originLocal.x, originLocal.y, originLocal.z);
  // Tiles never move, so their world matrices are computed once instead of every frame.
  object.matrixAutoUpdate = false;
  object.updateMatrix();
}

// ---------------------------------------------------------------------------
// Which bucket is a floor
// ---------------------------------------------------------------------------

/**
 * Whether a tile object is a surface a character can stand on.
 *
 * A height probe is a ray cast straight down that takes the nearest hit, so this predicate
 * is the whole of the rule about what counts as a floor — and it is written against the
 * bucket table above rather than against a mesh name a re-bake could change.
 *
 * Roofs count. Walk onto one and you are on it, and the blocker resolver is what stops a
 * walker reaching a footprint it did not climb to. Props do not count: they are the
 * instanced bucket, and counting them made a street tree's canopy a floor five metres over
 * the pavement. On Valencia between 16th and 17th — two rows of trees 6 m apart, canopies
 * meeting over the centre line — that was 276 of 7,067 half-metre samples of the
 * carriageway, with a worst lift of 7.32 m. It looked exactly like what it was: the
 * character standing in mid-air above the road.
 */
export function isStandableSurface(object: Object3D): boolean {
  return !(object instanceof InstancedMesh);
}

/**
 * Whether a tile object is a surface a car can be standing on.
 *
 * Stricter than {@link isStandableSurface} by one bucket. A car is placed on this probe
 * every frame, and counting roofs meant that clipping a wall snapped it up to roof height
 * and drew it through the building on the way; only the merged ground bucket is a street.
 */
export function isDrivableSurface(object: Object3D): boolean {
  return !(object instanceof BatchedMesh) && !(object instanceof InstancedMesh);
}

// ---------------------------------------------------------------------------
// The build
// ---------------------------------------------------------------------------

/**
 * Turns one decoded LOD into declared scene elements.
 *
 * Every object goes through {@link SceneBudget}, which is the only supported route into
 * the scene: an undeclared mesh is a finding in `audit()`, not a code-review note.
 * Nothing here constructs a material — they come from the capped registry by key, so a
 * hundred resident tiles still cost three programs.
 */
export function buildTileMeshes(options: BuildTileMeshesOptions): TileMeshes {
  const { budget, materials, originLocal, elementPrefix } = options;
  // Already done when the worker decoded the tile, and then this returns what it was given.
  const payload = paintTile(options.payload);
  const objects: Object3D[] = [];
  const ownedGeometries: BufferGeometry[] = [];
  const declaredIds: string[] = [];
  const features = new Map<number, SourceFeatureId>();
  const instanced: InstancedMesh[] = [];

  const blockers: Blocker[] = [];
  const tileMatrix = new Matrix4().makeTranslation(originLocal.x, originLocal.y, originLocal.z);

  let merged: Mesh | null = null;
  let batched: BatchedMesh | null = null;
  let triangles = 0;
  let drawCalls = 0;

  const ground = payload.merged[0];
  if (ground !== undefined) {
    const geometry = partGeometry(ground);
    const mesh = new Mesh(geometry, materials.get('terrain'));
    // Exactly one realtime shadow caster is budgeted for the whole game and it is the
    // player. The ground receives his shadow; it never casts one of its own.
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    placeAt(mesh, originLocal);
    const id = `${elementPrefix}:merged`;
    budget.addMergedStatic(id, mesh, `${elementPrefix} ground and roads, one merged buffer`);
    declaredIds.push(id);
    ownedGeometries.push(geometry);
    objects.push(mesh);
    merged = mesh;
    triangles += triangleCount(geometry);
    drawCalls += 1;
  }

  if (payload.batched.length > 0) {
    let vertices = 0;
    let indices = 0;
    let batchedTriangles = 0;
    for (const part of payload.batched) {
      vertices += part.position.length / 3;
      indices += part.index === null ? part.position.length / 3 : part.index.length;
      batchedTriangles += part.triangles;
    }

    // Sized exactly, not generously. `BatchedMesh` allocates its vertex and index buffers
    // up front, and a tile's contents never change after it is built — the next bake is a
    // new tile, not an edit to this one.
    const mesh = new BatchedMesh(
      payload.batched.length,
      vertices,
      indices,
      materials.get('buildings'),
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;

    for (const part of payload.batched) {
      const geometry = partGeometry(part);
      const geometryId = mesh.addGeometry(geometry);
      const instanceId = mesh.addInstance(geometryId);
      if (part.featureId !== null) {
        features.set(instanceId, part.featureId);
      }
      // Harvested here because this is the only place one building's walls are by themselves:
      // two lines down the staging geometry is gone, and reading them back later would mean
      // digging in the batch's shared buffer. In world metres already, so a consumer never has
      // to know which tile a footprint came from. One per instance, in instance order.
      blockers.push(footprintBlocker(part.position, part.index, tileMatrix.elements));
      // `addGeometry` copies into the batch's own buffers, so the staging geometry is
      // dead the moment it returns. Keeping it would double a tile's vertex memory.
      geometry.dispose();
    }

    placeAt(mesh, originLocal);
    const id = `${elementPrefix}:batched`;
    budget.addBatched(
      id,
      mesh,
      { triangles: batchedTriangles, instances: payload.batched.length },
      `${elementPrefix} ${String(payload.batched.length)} buildings, individually pickable`,
    );
    declaredIds.push(id);
    objects.push(mesh);
    batched = mesh;
    triangles += batchedTriangles;
    drawCalls += 1;
  }

  // Hoisted: a tile places ~200 trees and these would otherwise be 600 short-lived objects
  // per tile, against a heap-growth budget of ~0 MB/min.
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const translation = new Vector3();
  const scaling = new Vector3();

  for (const set of options.props) {
    if (set.placements.length === 0) {
      continue;
    }
    const mesh = new InstancedMesh(set.geometry, materials.get('props'), set.placements.length);
    // Not a shadow caster, for the same reason `world/props.ts` gives: street furniture is
    // sub-texel at the shadow map's resolution and buys a shimmer, not a shadow.
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    for (let instance = 0; instance < set.placements.length; instance += 1) {
      const placement = set.placements[instance];
      if (placement === undefined) {
        continue;
      }
      translation.set(placement.position.x, placement.position.y, placement.position.z);
      // Yaw θ sends the forward axis to (sin θ, 0, cos θ) — the engine's one heading
      // convention, shared with the vehicle and the character.
      rotation.setFromAxisAngle(UP_AXIS, placement.yawRad);
      scaling.setScalar(placement.scale);
      matrix.compose(translation, rotation, scaling);
      mesh.setMatrixAt(instance, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    // Without this the bounds stay at one tree's and the whole set is culled as soon as
    // the camera looks away from the tile origin.
    mesh.computeBoundingSphere();
    placeAt(mesh, originLocal);

    const id = `${elementPrefix}:instanced:${set.modelId}`;
    budget.addInstanced(
      id,
      mesh,
      `${elementPrefix} ${String(set.placements.length)}× ${set.modelId}, one draw call`,
    );
    declaredIds.push(id);
    objects.push(mesh);
    instanced.push(mesh);
    // The model geometry is shared across every tile, so it is deliberately not in
    // `ownedGeometries`: the library that made it disposes it, once, at teardown.
    triangles += triangleCount(set.geometry) * set.placements.length;
    drawCalls += 1;
  }

  return {
    objects,
    merged,
    batched,
    instanced,
    features,
    blockers,
    triangles,
    drawCalls,
    dispose(): void {
      for (const id of declaredIds) {
        // `SceneBudget.remove` detaches without disposing, which is correct: materials are
        // shared registry singletons and disposing one would blank every other tile.
        budget.remove(id);
      }
      for (const geometry of ownedGeometries) {
        geometry.dispose();
      }
      if (batched !== null) {
        batched.dispose();
      }
      for (const mesh of instanced) {
        // Releases the instance matrix texture. The geometry belongs to the model library.
        mesh.dispose();
      }
      features.clear();
    },
  };
}

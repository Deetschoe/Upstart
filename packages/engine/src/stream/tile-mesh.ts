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
import type { TileColorAttribute, TileGeometryPayload, TileMeshPart } from './tile-decode.js';

const UP_AXIS = new Vector3(0, 1, 0);

/** The widest index a `Uint16Array` can address. Beyond this a merge needs 32-bit indices. */
const UINT16_VERTEX_LIMIT = 65_535;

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
   */
  readonly blockers: readonly Blocker[];
  readonly triangles: number;
  readonly drawCalls: number;
  /** Removes every element from the budget and releases the geometry this tile owns. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Vertex colours
// ---------------------------------------------------------------------------

/**
 * The colour layout every part of one tile is normalised to.
 *
 * `BatchedMesh` demands that every geometry it swallows share an attribute layout, and a
 * merged buffer obviously does too. The bake writes normalised `uint8` RGBA throughout, so
 * the common case is "they already agree" and costs nothing; a mixed tile is converted
 * once, here, rather than producing a `DataCloneError`-flavoured crash three frames later.
 */
interface ColorForm {
  readonly bytes: boolean;
  readonly itemSize: number;
  readonly normalized: boolean;
}

const WHITE_FORM: ColorForm = { bytes: false, itemSize: 3, normalized: false };

function formOf(color: TileColorAttribute): ColorForm {
  return {
    bytes: color.array instanceof Uint8Array,
    itemSize: color.itemSize,
    normalized: color.normalized,
  };
}

function sameForm(left: ColorForm, right: ColorForm): boolean {
  return (
    left.bytes === right.bytes &&
    left.itemSize === right.itemSize &&
    left.normalized === right.normalized
  );
}

function resolveColorForm(parts: readonly TileMeshPart[]): ColorForm {
  const first = parts[0]?.color;
  if (first === undefined || first === null) {
    return WHITE_FORM;
  }
  const candidate = formOf(first);
  for (const part of parts) {
    if (part.color === null || !sameForm(formOf(part.color), candidate)) {
      // Anything inconsistent collapses to float RGB, which every source can be expressed
      // in without loss and which no source can disagree about.
      return WHITE_FORM;
    }
  }
  return candidate;
}

/** One colour component of one vertex, as a float in 0..1. Missing data reads as white. */
function componentAt(color: TileColorAttribute | null, vertex: number, component: number): number {
  if (color === null || component >= color.itemSize) {
    return 1;
  }
  const raw = color.array[vertex * color.itemSize + component] ?? 1;
  if (color.array instanceof Uint8Array) {
    return color.normalized ? raw / 255 : raw;
  }
  return raw;
}

/** Colours for one part, in `form`. Returns the source array untouched when it already fits. */
function colorsFor(part: TileMeshPart, form: ColorForm): Uint8Array | Float32Array {
  const vertices = part.position.length / 3;
  if (part.color !== null && sameForm(formOf(part.color), form)) {
    return part.color.array;
  }
  const values = vertices * form.itemSize;
  const target = form.bytes ? new Uint8Array(values) : new Float32Array(values);
  for (let vertex = 0; vertex < vertices; vertex += 1) {
    for (let component = 0; component < form.itemSize; component += 1) {
      const value = componentAt(part.color, vertex, component);
      target[vertex * form.itemSize + component] = form.bytes ? Math.round(value * 255) : value;
    }
  }
  return target;
}

/** Sequential indices for a part that arrived non-indexed, so every part can be merged. */
function indicesFor(part: TileMeshPart): Uint16Array | Uint32Array {
  if (part.index !== null) {
    return part.index;
  }
  const vertices = part.position.length / 3;
  const generated =
    vertices > UINT16_VERTEX_LIMIT ? new Uint32Array(vertices) : new Uint16Array(vertices);
  for (let vertex = 0; vertex < vertices; vertex += 1) {
    generated[vertex] = vertex;
  }
  return generated;
}

// ---------------------------------------------------------------------------
// Geometry assembly
// ---------------------------------------------------------------------------

/** One part as a standalone geometry, in the tile's shared colour layout. */
function partGeometry(part: TileMeshPart, form: ColorForm): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(part.position, 3));
  geometry.setAttribute(
    'color',
    new BufferAttribute(colorsFor(part, form), form.itemSize, form.normalized),
  );
  geometry.setIndex(new BufferAttribute(indicesFor(part), 1));
  // `BatchedMesh` needs a per-geometry bounding box to cull instances independently —
  // which is the only reason buildings are in bucket 3 rather than bucket 1.
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Every merged part concatenated into one buffer.
 *
 * The parts are already one node in the current bake (ground and roads are merged by the
 * pipeline), so this is usually a single-element concatenation that copies nothing but the
 * index. It stays general because "the bake merges everything" is a property of today's
 * pipeline, not of the contract.
 */
function mergeParts(parts: readonly TileMeshPart[], form: ColorForm): BufferGeometry {
  if (parts.length === 1 && parts[0] !== undefined) {
    return partGeometry(parts[0], form);
  }

  let vertices = 0;
  let indices = 0;
  for (const part of parts) {
    vertices += part.position.length / 3;
    indices += part.index === null ? part.position.length / 3 : part.index.length;
  }

  const positions = new Float32Array(vertices * 3);
  const colours = form.bytes
    ? new Uint8Array(vertices * form.itemSize)
    : new Float32Array(vertices * form.itemSize);
  const index =
    vertices > UINT16_VERTEX_LIMIT ? new Uint32Array(indices) : new Uint16Array(indices);

  let vertexOffset = 0;
  let indexOffset = 0;
  for (const part of parts) {
    const partVertices = part.position.length / 3;
    positions.set(part.position, vertexOffset * 3);
    colours.set(colorsFor(part, form), vertexOffset * form.itemSize);
    const source = indicesFor(part);
    for (let element = 0; element < source.length; element += 1) {
      index[indexOffset + element] = (source[element] ?? 0) + vertexOffset;
    }
    vertexOffset += partVertices;
    indexOffset += source.length;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, form.itemSize, form.normalized));
  geometry.setIndex(new BufferAttribute(index, 1));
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
  const { payload, budget, materials, originLocal, elementPrefix } = options;
  const objects: Object3D[] = [];
  const ownedGeometries: BufferGeometry[] = [];
  const declaredIds: string[] = [];
  const features = new Map<number, SourceFeatureId>();
  const instanced: InstancedMesh[] = [];

  const blockers: Blocker[] = [];

  let merged: Mesh | null = null;
  let batched: BatchedMesh | null = null;
  let triangles = 0;
  let drawCalls = 0;

  if (payload.merged.length > 0) {
    const geometry = mergeParts(payload.merged, resolveColorForm(payload.merged));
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
    const form = resolveColorForm(payload.batched);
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
      const geometry = partGeometry(part, form);
      const geometryId = mesh.addGeometry(geometry);
      const instanceId = mesh.addInstance(geometryId);
      if (part.featureId !== null) {
        features.set(instanceId, part.featureId);
      }
      // Harvested here because this is the only place the per-building box exists: it is
      // computed for `BatchedMesh`'s own culling and then thrown away with the staging
      // geometry two lines down. Rebuilding it later would mean reading vertices back out
      // of the batch's shared buffer. Rebased to world metres now so a consumer never has
      // to know which tile a footprint came from.
      const box = geometry.boundingBox;
      if (box !== null) {
        blockers.push({
          minX: originLocal.x + box.min.x,
          maxX: originLocal.x + box.max.x,
          minZ: originLocal.z + box.min.z,
          maxZ: originLocal.z + box.max.z,
          // The roof, so a flying player can land on it instead of being shoved off — see
          // `Blocker.maxY`. Free here and unrecoverable later, for the same reason as the
          // footprint itself.
          maxY: originLocal.y + box.max.y,
        });
      }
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

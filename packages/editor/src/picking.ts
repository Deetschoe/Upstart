/**
 * A click, in CSS pixels, to the id an `EditDelta` can name.
 *
 * The last mile of this already exists in the engine: `stream/tile-mesh.ts` keeps every
 * building's `SourceFeatureId` alongside the `BatchedMesh` instance it became, and
 * `TileLoader.featureAt` looks that up. What is missing is everything before it — turning
 * a pointer position into a ray, sorting the hits, and deciding which hit the user meant.
 * That is this file, and it is the difference between "the editor can raycast" and "the
 * editor knows you clicked 1237 Valencia".
 *
 * ## Why a resolver port rather than a `TileLoader`
 *
 * {@link EditorPickResolver} is two methods wide and `TileLoader` satisfies it
 * structurally, so the runtime passes its live loader and the tests pass a stub. Depending
 * on the loader itself would mean a picking test needed a tile source, a decoder, a
 * material registry and a scene budget to assert that clicking a box selects the box.
 *
 * ## Why the first hit is not the answer
 *
 * A raycast against the scene returns the ground plane, gizmo helpers and anything else
 * standing in the way, none of which resolves to a feature. Stopping at the first hit
 * would make a building unclickable from any angle where a street tree overlaps it. So the
 * hits are walked in depth order and the first one that *resolves* wins — click a building
 * through a tree and you select the tree, because the tree is what is in front.
 */

import type { SourceFeatureId, TileId, Vec3 } from '@grandfun/shared';
import {
  Box3,
  Matrix4,
  Raycaster,
  Vector2,
  Vector3,
  type Intersection,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import type { DragRay } from './gizmo.js';
import { freezeVec3 } from './transform.js';

/** Pointer position in CSS pixels, relative to the top-left of the canvas element. */
export interface PointerPosition {
  readonly x: number;
  readonly y: number;
}

/** The canvas's CSS size. Not its backing-store size — device pixel ratio cancels out. */
export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

/** The part of a `ResidentTile` a pick needs: which tile document the edit belongs in. */
export interface PickedTile {
  readonly tileId: TileId;
}

/**
 * Structurally satisfied by `TileLoader` from `@grandfun/engine`.
 *
 * `featureAt`'s second argument is the instance the ray hit — a `BatchedMesh` batch id or
 * an `InstancedMesh` instance id — and {@link NO_INSTANCE_INDEX} for an object that has no
 * instances at all.
 */
export interface EditorPickResolver {
  featureAt(object: Object3D, batchId: number): SourceFeatureId | null;
  tileOf(object: Object3D): PickedTile | null;
}

export const PICK_SOURCES = Object.freeze(['batch', 'instance', 'object'] as const);

/**
 * How the hit was addressed. `batch` is a `BatchedMesh` (buildings), `instance` an
 * `InstancedMesh` (street trees and other props), `object` a plain merged `Mesh`, which
 * carries no per-instance identity and resolves by the object alone.
 */
export type PickSource = (typeof PICK_SOURCES)[number];

/**
 * The index passed to {@link EditorPickResolver.featureAt} for a hit with no instance.
 *
 * `-1` rather than `0`: a resolver keyed by instance id must miss on this, and `0` is a
 * real instance in every tile that has one.
 */
export const NO_INSTANCE_INDEX = -1;

export interface EditorPick {
  readonly featureId: SourceFeatureId;
  readonly tileId: TileId;
  /** Where the ray met the surface, in local ENU metres. */
  readonly point: Vec3;
  /** Distance from the camera, in metres. Ties are broken by three's own depth sort. */
  readonly distanceM: number;
  readonly object: Object3D;
  readonly source: PickSource;
  /** The batch or instance id, or {@link NO_INSTANCE_INDEX}. */
  readonly index: number;
}

export interface EditorPickerOptions {
  readonly camera: PerspectiveCamera;
  /** Raycast against this, recursively. In practice the scene root. */
  readonly root: Object3D;
  readonly resolver: EditorPickResolver;
  readonly maxDistanceM?: number;
}

/** A drag box in CSS pixels, normalised so `min` really is the smaller corner. */
export interface PickRect {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export function pickRectFromDrag(from: PointerPosition, to: PointerPosition): PickRect {
  return Object.freeze({
    minX: Math.min(from.x, to.x),
    minY: Math.min(from.y, to.y),
    maxX: Math.max(from.x, to.x),
    maxY: Math.max(from.y, to.y),
  });
}

/**
 * Below this, a drag is a click.
 *
 * 3 CSS px is roughly the slop a pointer picks up between button-down and button-up when
 * the user meant to click and did not mean to move. Treating those as a box would make
 * every second click select nothing, because a 2 px box usually contains no object centre.
 */
export const BOX_SELECT_MIN_PX = 3;

export function isBoxDrag(from: PointerPosition, to: PointerPosition): boolean {
  return (
    Math.abs(to.x - from.x) >= BOX_SELECT_MIN_PX || Math.abs(to.y - from.y) >= BOX_SELECT_MIN_PX
  );
}

export interface EditorPicker {
  /** The frontmost hit that resolves to a feature, or `null` if nothing does. */
  pickAt(pointer: PointerPosition, viewport: ViewportSize): EditorPick | null;
  /**
   * Everything whose centre falls inside a drag box, nearest first.
   *
   * Centres, not silhouettes, and no occlusion test: a box select in every editor that has
   * one takes what is inside the box, including what is behind something else. Testing
   * silhouettes would mean a raycast per pixel, and testing occlusion would mean the user
   * could not rubber-band a row of buildings from street level, which is the gesture.
   *
   * `point` on each result is that centre and `distanceM` its distance from the camera —
   * a box select has no ray and therefore no surface hit.
   */
  pickInRect(rect: PickRect, viewport: ViewportSize): readonly EditorPick[];
  /**
   * The pointer ray, for {@link import('./gizmo.js').createGizmoDrag}.
   *
   * The returned ray is the picker's own scratch and is overwritten by the next call to
   * either method. Callers that keep it past that must copy the six numbers out — the
   * gizmo reads it immediately and does not.
   */
  rayAt(pointer: PointerPosition, viewport: ViewportSize): DragRay | null;
}

/**
 * Ring 1's outer radius, from `tile-residency.ts`.
 *
 * Nothing beyond it is resident, so a ray that travels further can only hit whatever the
 * game itself put there. Bounding the ray also bounds the hit list a grazing click
 * produces, which is the one that walks the most geometry.
 */
const DEFAULT_MAX_DISTANCE_M = 1500;

/**
 * The two per-instance APIs a box select has to enumerate, matched structurally.
 *
 * pnpm resolves `three` per package, so the `BatchedMesh` the engine constructed and the
 * class this file could import are not guaranteed to be the same constructor and
 * `instanceof` between them is silently false. `getGeometryIdAt` is what tells the two
 * apart: only `BatchedMesh` has one.
 */
interface BatchedInstances {
  readonly instanceCount: number;
  getVisibleAt(instanceId: number): boolean;
  getGeometryIdAt(instanceId: number): number;
  getBoundingBoxAt(geometryId: number, target: Box3): Box3 | null;
  getMatrixAt(instanceId: number, target: Matrix4): Matrix4;
}

interface MeshInstances {
  readonly count: number;
  getMatrixAt(index: number, target: Matrix4): Matrix4;
}

/**
 * `Partial`, but readable by an `exactOptionalPropertyTypes` build: an absent member has to
 * be typed as `undefined` rather than merely optional before it can be tested for.
 */
type Probe<T> = { [K in keyof T]?: T[K] | undefined };

function asBatched(object: Object3D): BatchedInstances | null {
  const candidate: Object3D & Probe<BatchedInstances> = object;
  return typeof candidate.getGeometryIdAt === 'function' &&
    typeof candidate.getBoundingBoxAt === 'function' &&
    typeof candidate.getMatrixAt === 'function' &&
    typeof candidate.getVisibleAt === 'function' &&
    typeof candidate.instanceCount === 'number'
    ? (candidate as Object3D & BatchedInstances)
    : null;
}

function asInstanced(object: Object3D): MeshInstances | null {
  const candidate: Object3D & Probe<MeshInstances> = object;
  return typeof candidate.getMatrixAt === 'function' && typeof candidate.count === 'number'
    ? (candidate as Object3D & MeshInstances)
    : null;
}

function isMesh(object: Object3D): boolean {
  return (object as Object3D & { readonly isMesh?: boolean }).isMesh === true;
}

/** Shared, so a box that selects nothing costs no allocation on a pointer-up. */
const EMPTY_PICKS: readonly EditorPick[] = Object.freeze([]);

function isUsableViewport(viewport: ViewportSize): boolean {
  return (
    Number.isFinite(viewport.width) &&
    Number.isFinite(viewport.height) &&
    viewport.width > 0 &&
    viewport.height > 0
  );
}

export function createEditorPicker(options: EditorPickerOptions): EditorPicker {
  const { camera, root, resolver } = options;

  // One of each, for the life of the picker. `pickAt` runs on every hover, and three
  // allocates an `Intersection` per hit already; adding a raycaster, a vector and an array
  // on top of that is a measurable share of a ~0 MB/min heap-growth budget.
  const raycaster = new Raycaster();
  raycaster.far = options.maxDistanceM ?? DEFAULT_MAX_DISTANCE_M;
  const ndc = new Vector2();
  const hits: Intersection[] = [];
  // Scratch for the box select. It walks every resident instance, so one allocation per
  // instance would be tens of thousands of objects per drag.
  const scratchBox = new Box3();
  const scratchMatrix = new Matrix4();
  const scratchCentre = new Vector3();
  const scratchProjected = new Vector3();
  const scratchEye = new Vector3();

  function aim(pointer: PointerPosition, viewport: ViewportSize): boolean {
    if (!isUsableViewport(viewport) || !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) {
      return false;
    }
    // Deliberately unclamped: a drag that leaves the canvas keeps producing a ray, which is
    // what makes flinging a building past the window edge behave instead of stopping dead.
    ndc.set((pointer.x / viewport.width) * 2 - 1, -(pointer.y / viewport.height) * 2 + 1);
    // A pick happens in a pointer event, between two renders, and the camera may have moved
    // since the last one. Without this the ray is aimed one frame behind the picture.
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    return true;
  }

  function resolve(hit: Intersection): EditorPick | null {
    const source: PickSource =
      hit.batchId !== undefined ? 'batch' : hit.instanceId !== undefined ? 'instance' : 'object';
    const index = hit.batchId ?? hit.instanceId ?? NO_INSTANCE_INDEX;

    const featureId = resolver.featureAt(hit.object, index);
    if (featureId === null) {
      return null;
    }
    const tile = resolver.tileOf(hit.object);
    if (tile === null) {
      // A feature with no tile has nowhere to write its delta. Treating it as a miss lets
      // the walk continue to something editable rather than selecting an unsavable thing.
      return null;
    }

    return Object.freeze({
      featureId,
      tileId: tile.tileId,
      point: freezeVec3(hit.point),
      distanceM: hit.distance,
      object: hit.object,
      source,
      index,
    });
  }

  /**
   * Adds `scratchCentre` to `found` if it projects inside the box.
   *
   * Nearest wins on a duplicate id: one feature can appear twice when a tile is resident at
   * two LODs during a cross-fade, and the copy the user can see is the near one.
   */
  function considerCentre(
    object: Object3D,
    source: PickSource,
    index: number,
    ndcMinX: number,
    ndcMinY: number,
    ndcMaxX: number,
    ndcMaxY: number,
    found: Map<SourceFeatureId, EditorPick>,
  ): void {
    scratchProjected.copy(scratchCentre).project(camera);
    // `project` divides by w, which flips the sign of everything behind the eye. Without the
    // depth test a box drawn over the sky selects the block standing behind the camera.
    if (scratchProjected.z < -1 || scratchProjected.z > 1) {
      return;
    }
    if (
      scratchProjected.x < ndcMinX ||
      scratchProjected.x > ndcMaxX ||
      scratchProjected.y < ndcMinY ||
      scratchProjected.y > ndcMaxY
    ) {
      return;
    }
    const distanceM = scratchCentre.distanceTo(scratchEye);
    if (distanceM > raycaster.far) {
      return;
    }

    const featureId = resolver.featureAt(object, index);
    if (featureId === null) {
      return;
    }
    const existing = found.get(featureId);
    if (existing !== undefined && existing.distanceM <= distanceM) {
      return;
    }
    const tile = resolver.tileOf(object);
    if (tile === null) {
      return;
    }
    found.set(
      featureId,
      Object.freeze({
        featureId,
        tileId: tile.tileId,
        point: freezeVec3(scratchCentre),
        distanceM,
        object,
        source,
        index,
      }),
    );
  }

  return {
    pickAt(pointer: PointerPosition, viewport: ViewportSize): EditorPick | null {
      if (!aim(pointer, viewport)) {
        return null;
      }

      // `intersectObject` appends to the array it is given and sorts the whole thing, so it
      // has to start empty.
      hits.length = 0;
      root.updateMatrixWorld();
      raycaster.intersectObject(root, true, hits);

      let pick: EditorPick | null = null;
      for (const hit of hits) {
        pick = resolve(hit);
        if (pick !== null) {
          break;
        }
      }

      // Emptied on the way out as well: a tile evicted between two clicks must not be held
      // resident by the previous raycast's references to its meshes.
      hits.length = 0;
      return pick;
    },

    pickInRect(rect: PickRect, viewport: ViewportSize): readonly EditorPick[] {
      if (!isUsableViewport(viewport)) {
        return EMPTY_PICKS;
      }
      const ndcMinX = (rect.minX / viewport.width) * 2 - 1;
      const ndcMaxX = (rect.maxX / viewport.width) * 2 - 1;
      // Screen y grows downward and NDC y grows upward, so the corners swap.
      const ndcMinY = -(rect.maxY / viewport.height) * 2 + 1;
      const ndcMaxY = -(rect.minY / viewport.height) * 2 + 1;

      camera.updateMatrixWorld();
      camera.getWorldPosition(scratchEye);
      root.updateMatrixWorld();

      const found = new Map<SourceFeatureId, EditorPick>();
      root.traverseVisible((object) => {
        const batched = asBatched(object);
        if (batched !== null) {
          for (let id = 0; id < batched.instanceCount; id += 1) {
            if (!batched.getVisibleAt(id)) {
              continue;
            }
            // The bounding box, not the instance matrix: a baked building's geometry sits at
            // its own place in tile-local space under an identity matrix, so the matrix
            // translation is the tile origin for every building in the tile.
            if (batched.getBoundingBoxAt(batched.getGeometryIdAt(id), scratchBox) === null) {
              continue;
            }
            scratchBox.getCenter(scratchCentre);
            batched.getMatrixAt(id, scratchMatrix);
            scratchCentre.applyMatrix4(scratchMatrix).applyMatrix4(object.matrixWorld);
            considerCentre(object, 'batch', id, ndcMinX, ndcMinY, ndcMaxX, ndcMaxY, found);
          }
          return;
        }

        const instanced = asInstanced(object);
        if (instanced !== null) {
          for (let id = 0; id < instanced.count; id += 1) {
            instanced.getMatrixAt(id, scratchMatrix);
            // The placement point rather than the model's centre. A street tree is modelled
            // about its trunk base, which is the point the editor placed and the point the
            // user is aiming the box at.
            scratchCentre.setFromMatrixPosition(scratchMatrix).applyMatrix4(object.matrixWorld);
            considerCentre(object, 'instance', id, ndcMinX, ndcMinY, ndcMaxX, ndcMaxY, found);
          }
          return;
        }

        if (isMesh(object)) {
          object.getWorldPosition(scratchCentre);
          considerCentre(
            object,
            'object',
            NO_INSTANCE_INDEX,
            ndcMinX,
            ndcMinY,
            ndcMaxX,
            ndcMaxY,
            found,
          );
        }
      });

      if (found.size === 0) {
        return EMPTY_PICKS;
      }
      // Nearest first, to match `pickAt`: a caller that takes the head of either list gets
      // the same object under the same pointer.
      return Object.freeze([...found.values()].sort((a, b) => a.distanceM - b.distanceM));
    },

    rayAt(pointer: PointerPosition, viewport: ViewportSize): DragRay | null {
      return aim(pointer, viewport) ? raycaster.ray : null;
    },
  };
}

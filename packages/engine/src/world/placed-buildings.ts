/**
 * Buildings the player puts down, as opposed to the ones the pipeline baked.
 *
 * The editor in `packages/editor` already places arbitrary models, and this is deliberately
 * not that. It is dev-only, it loads from a drop folder that ships empty, it detaches the
 * camera, and every object it places is walk-through. None of that is a thing to hand a
 * player in creative mode, so this is the in-game half: a fixed catalogue of stylised
 * shapes, placed from the inventory, solid to walk into, and adjustable in place.
 *
 * ## One draw call, no new materials
 *
 * Every placed building lives in a single {@link BatchedMesh} sharing the `buildings`
 * material the city itself uses. That is not an optimisation, it is the only shape this
 * feature can take: ENGINE.md budgets 150 draw calls and 20 materials for the whole frame,
 * and a player who places forty houses would spend a quarter of the draw-call budget on
 * them if each were its own `Mesh`. Colour rides in the vertex buffer, as it does everywhere
 * else here — no textures, no per-kind material. What they look like is `house-geometry.ts`.
 *
 * ## Placed buildings are not tile content
 *
 * They are parented to the scene, not to a tile, so streaming neither disposes them nor
 * rebuilds them — the same arrangement the editor's objects get, and for the same reason:
 * a tile owns what the bake produced, and this did not come from a bake. The cost is that
 * nothing re-applies them on reload; persistence is a delta-schema question and is not
 * settled here.
 */

import {
  BatchedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';

import { surfaceSeed } from '../stream/city-surface.js';
import type { Blocker } from './blockers.js';
import {
  blockGeometry,
  cottageGeometry,
  HOUSE_VARIANTS,
  victorianGeometry,
} from './house-geometry.js';

/**
 * A shape in the catalogue.
 *
 * Footprints are in metres and describe the unrotated, unscaled building. `roofM` is how
 * much of `heightM` the darker cap occupies on the larger kinds. The two houses have a cornice and
 * a gable there instead, and their own paint in place of `wallColour`.
 */
export interface BuildingKind {
  readonly id: string;
  readonly label: string;
  readonly widthM: number;
  readonly depthM: number;
  readonly heightM: number;
  readonly roofM: number;
  readonly wallColour: number;
  readonly roofColour: number;
}

/**
 * Six shapes, spanning a shed to a tower.
 *
 * Six rather than one parametric building because the player is choosing with a number key
 * and a preview, not typing dimensions — and rather than twenty, because every kind is a
 * geometry permanently resident in the batch's vertex buffer whether or not anybody places
 * one. The proportions are San Francisco's: narrow lots, flat roofs, and one thing tall
 * enough to be a landmark from the next block.
 */
export const BUILDING_KINDS: readonly BuildingKind[] = Object.freeze([
  Object.freeze({
    id: 'shed',
    label: 'Shed',
    widthM: 4,
    depthM: 4,
    heightM: 3.2,
    roofM: 0.35,
    wallColour: 0xc9b8a4,
    roofColour: 0x5a5750,
  }),
  Object.freeze({
    id: 'house',
    label: 'House',
    widthM: 8,
    depthM: 7,
    heightM: 6.5,
    roofM: 0.5,
    wallColour: 0xd8d2c6,
    roofColour: 0x5a5750,
  }),
  Object.freeze({
    id: 'store',
    label: 'Store',
    widthM: 12,
    depthM: 10,
    heightM: 8.5,
    roofM: 0.6,
    wallColour: 0xa8b0bb,
    roofColour: 0x4a4f57,
  }),
  Object.freeze({
    id: 'block',
    label: 'Block',
    widthM: 16,
    depthM: 14,
    heightM: 15,
    roofM: 0.8,
    wallColour: 0xc9b8a4,
    roofColour: 0x4a4f57,
  }),
  Object.freeze({
    id: 'tower',
    label: 'Tower',
    widthM: 12,
    depthM: 12,
    heightM: 34,
    roofM: 1,
    wallColour: 0xa8b0bb,
    roofColour: 0x3b3f47,
  }),
  Object.freeze({
    id: 'spire',
    label: 'Spire',
    widthM: 8,
    depthM: 8,
    heightM: 62,
    roofM: 1.4,
    wallColour: 0xd8d2c6,
    roofColour: 0x3b3f47,
  }),
]);

/**
 * How many buildings one session may place.
 *
 * `BatchedMesh` allocates its instance and vertex buffers up front, so this is memory spent
 * whether or not it is used — 128 of them is a few kilobytes of matrices and is more than anybody
 * places by hand in a sitting. Placing past it fails rather than growing the buffer, because
 * growing means reallocating mid-frame.
 */
export const MAX_PLACED_BUILDINGS = 128;

/** A building on the ground: which shape, where, which way round, and how big. */
export interface PlacedBuilding {
  readonly kindId: string;
  readonly x: number;
  /** Ground height at the footprint. The building sits on this, it does not sink into it. */
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly scale: number;
}

/** How far a scale adjustment may take a building from its authored size. */
export const MIN_BUILDING_SCALE = 0.4;
export const MAX_BUILDING_SCALE = 4;
/** Two buildings this far into each other are only touching. */
const PARTY_WALL_M = 0.2;

export interface PlacedBuildingField {
  /** The batch, for the caller to parent into the scene. */
  readonly mesh: BatchedMesh;
  readonly items: readonly PlacedBuilding[];
  /**
   * Bumped on every change.
   *
   * The blocker caches rebuild on a distance threshold, which is wrong the instant a
   * building appears under a stationary player — so they watch this instead, exactly as they
   * already watch the resident tile count.
   */
  readonly revision: number;
  /** Axis-aligned footprints for `world/blockers.ts`. One per placed building. */
  readonly blockers: readonly Blocker[];
  /** Whether one placed here would stand in another. Walls may touch. */
  isTaken(kindId: string, x: number, z: number, yawRad: number): boolean;
  /** Places a building, or returns `null` if the kind is unknown or the batch is full. */
  place(kindId: string, x: number, y: number, z: number, yawRad: number): PlacedBuilding | null;
  /** Index of the building whose footprint centre is nearest, or `-1` past `withinM`. */
  nearest(x: number, z: number, withinM: number): number;
  /** Replaces one building's pose. Out-of-range indices are ignored. */
  adjust(index: number, change: BuildingAdjustment): void;
  /** Removes one building. Out-of-range indices are ignored. */
  remove(index: number): void;
  dispose(): void;
}

/** A relative change to a placed building. Every field is optional and additive. */
export interface BuildingAdjustment {
  readonly yawRad?: number;
  readonly scale?: number;
  readonly y?: number;
}

/**
 * The footprint a placed building occupies, as an axis-aligned box in world metres.
 *
 * Exported and pure because it is the one piece of this file with arithmetic worth asserting:
 * a rotated rectangle's AABB is the half-extents projected onto each axis, which is where a
 * naive implementation quietly uses the unrotated width and lets the player walk through the
 * corner of anything turned 45°.
 */
export function buildingBlocker(kind: BuildingKind, placement: PlacedBuilding): Blocker {
  const halfWidth = (kind.widthM * placement.scale) / 2;
  const halfDepth = (kind.depthM * placement.scale) / 2;
  const cos = Math.abs(Math.cos(placement.yawRad));
  const sin = Math.abs(Math.sin(placement.yawRad));
  const extentX = halfWidth * cos + halfDepth * sin;
  const extentZ = halfWidth * sin + halfDepth * cos;
  return {
    minX: placement.x - extentX,
    maxX: placement.x + extentX,
    minZ: placement.z - extentZ,
    maxZ: placement.z + extentZ,
    maxY: placement.y + kind.heightM * placement.scale,
  };
}

/** Looks a kind up by id. `null` rather than a throw: the id can come from a saved slot. */
export function buildingKind(kindId: string): BuildingKind | null {
  return BUILDING_KINDS.find((kind) => kind.id === kindId) ?? null;
}

/** Every look one kind comes in. All of them fill the same footprint and height. */
function kindGeometries(kind: BuildingKind): readonly BufferGeometry[] {
  switch (kind.id) {
    case 'shed':
      return Array.from({ length: HOUSE_VARIANTS }, (_, at) => cottageGeometry(kind, at));
    case 'house':
      return Array.from({ length: HOUSE_VARIANTS }, (_, at) => victorianGeometry(kind, at));
    case 'store':
      return [blockGeometry(kind, 'shop')];
    default:
      return [blockGeometry(kind, 'home')];
  }
}

/**
 * Which look a building on this spot has.
 *
 * Read from where it stands, because that is all a placement keeps: nothing new to save or send,
 * and turning or resizing a house does not repaint it.
 */
export function buildingVariant(x: number, z: number, count: number): number {
  return Math.min(count - 1, Math.floor(surfaceSeed(x, z) * count));
}

export function createPlacedBuildings(material: Material): PlacedBuildingField {
  const looks = BUILDING_KINDS.map((kind) => kindGeometries(kind));
  const geometries = looks.flat();
  const vertexCount = geometries.reduce((total, geometry) => {
    const position = geometry.getAttribute('position');
    return total + position.count;
  }, 0);
  const indexCount = geometries.reduce((total, geometry) => {
    return total + (geometry.getIndex()?.count ?? 0);
  }, 0);

  const mesh = new BatchedMesh(MAX_PLACED_BUILDINGS, vertexCount, indexCount, material);
  mesh.name = 'placed-buildings';
  // Three measures a batch once, the first time it draws. This one is empty then, so it would be
  // culled for good and nothing placed would ever show. Each building is still culled on its own.
  mesh.frustumCulled = false;
  // The city's own buildings cast into the single shadow map; these are buildings too, and a
  // house that casts no shadow reads as a decal rather than as something standing on a street.
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const geometryIds = new Map<string, readonly number[]>();
  BUILDING_KINDS.forEach((kind, index) => {
    geometryIds.set(
      kind.id,
      (looks[index] ?? []).map((geometry) => mesh.addGeometry(geometry)),
    );
  });

  const items: PlacedBuilding[] = [];
  /** Parallel to `items`: the batch instance backing each one. */
  const instances: number[] = [];
  const blockers: Blocker[] = [];
  let revision = 0;

  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const axis = new Vector3(0, 1, 0);
  const translation = new Vector3();
  const scaling = new Vector3();

  const writePose = (instance: number, placement: PlacedBuilding): void => {
    rotation.setFromAxisAngle(axis, placement.yawRad);
    translation.set(placement.x, placement.y, placement.z);
    scaling.setScalar(placement.scale);
    matrix.compose(translation, rotation, scaling);
    mesh.setMatrixAt(instance, matrix);
  };

  const field: PlacedBuildingField = {
    mesh,
    items,
    blockers,

    get revision(): number {
      return revision;
    },

    isTaken(kindId, x, z, yawRad): boolean {
      const kind = buildingKind(kindId);
      if (kind === null) return false;
      const own = buildingBlocker(kind, { kindId, x, y: 0, z, yawRad, scale: 1 });
      return blockers.some(
        (other) =>
          Math.min(own.maxX, other.maxX) - Math.max(own.minX, other.minX) > PARTY_WALL_M &&
          Math.min(own.maxZ, other.maxZ) - Math.max(own.minZ, other.minZ) > PARTY_WALL_M,
      );
    },

    place(kindId, x, y, z, yawRad): PlacedBuilding | null {
      const kind = buildingKind(kindId);
      const variants = geometryIds.get(kindId) ?? [];
      const geometryId = variants[buildingVariant(x, z, variants.length)];
      if (kind === null || geometryId === undefined || items.length >= MAX_PLACED_BUILDINGS) {
        return null;
      }
      const placement: PlacedBuilding = Object.freeze({ kindId, x, y, z, yawRad, scale: 1 });
      const instance = mesh.addInstance(geometryId);
      writePose(instance, placement);
      items.push(placement);
      instances.push(instance);
      blockers.push(buildingBlocker(kind, placement));
      revision += 1;
      return placement;
    },

    nearest(x, z, withinM): number {
      let best = -1;
      let bestDistance = withinM * withinM;
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (item === undefined) {
          continue;
        }
        const dx = item.x - x;
        const dz = item.z - z;
        const distance = dx * dx + dz * dz;
        if (distance <= bestDistance) {
          bestDistance = distance;
          best = index;
        }
      }
      return best;
    },

    adjust(index, change): void {
      const item = items[index];
      const instance = instances[index];
      if (item === undefined || instance === undefined) {
        return;
      }
      const kind = buildingKind(item.kindId);
      if (kind === null) {
        return;
      }
      const scale = Math.min(
        MAX_BUILDING_SCALE,
        Math.max(MIN_BUILDING_SCALE, item.scale + (change.scale ?? 0)),
      );
      const next: PlacedBuilding = Object.freeze({
        ...item,
        yawRad: item.yawRad + (change.yawRad ?? 0),
        y: item.y + (change.y ?? 0),
        scale,
      });
      items[index] = next;
      blockers[index] = buildingBlocker(kind, next);
      writePose(instance, next);
      revision += 1;
    },

    remove(index): void {
      const instance = instances[index];
      if (instance === undefined) {
        return;
      }
      mesh.deleteInstance(instance);
      items.splice(index, 1);
      instances.splice(index, 1);
      blockers.splice(index, 1);
      revision += 1;
    },

    dispose(): void {
      // The geometries were copied into the batch's buffers by `addGeometry`; these are the
      // staging copies, and they are ours to free.
      for (const geometry of geometries) {
        geometry.dispose();
      }
      mesh.dispose();
      items.length = 0;
      instances.length = 0;
      blockers.length = 0;
    },
  };

  return field;
}

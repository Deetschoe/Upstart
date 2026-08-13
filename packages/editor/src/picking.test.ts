import { beforeEach, describe, expect, it } from 'vitest';
import type { SourceFeatureId, TileId } from '@grandfun/shared';
import { sourceFeatureId, tileIdFromCoord } from '@grandfun/shared';
import {
  BatchedMesh,
  BoxGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  type Object3D,
} from 'three';
import {
  BOX_SELECT_MIN_PX,
  NO_INSTANCE_INDEX,
  createEditorPicker,
  isBoxDrag,
  pickRectFromDrag,
  type EditorPickResolver,
  type EditorPicker,
  type PickedTile,
  type PointerPosition,
} from './picking.js';

const VIEWPORT = { width: 800, height: 600 };

const TILE = tileIdFromCoord({ x: 12, z: -3 });
const BUILDING = sourceFeatureId('osm', 'way/24601');
const TREE = sourceFeatureId('grandfun', 'tree/00000001');

/** 100 m up, looking straight down. `lookAt` from directly above is the degenerate case. */
function createCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, VIEWPORT.width / VIEWPORT.height, 0.1, 2000);
  camera.position.set(0, 100, 0);
  camera.rotation.set(-Math.PI / 2, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

/**
 * The CSS-pixel position a world point appears at — the exact inverse of the mapping
 * `pickAt` performs, so a test can aim at a thing rather than at a number.
 */
function pointerAt(camera: PerspectiveCamera, x: number, z: number, y = 0): PointerPosition {
  const ndc = new Vector3(x, y, z).project(camera);
  return {
    x: ((ndc.x + 1) / 2) * VIEWPORT.width,
    y: ((1 - ndc.y) / 2) * VIEWPORT.height,
  };
}

interface StubResolver extends EditorPickResolver {
  feature(object: Object3D, index: number, featureId: SourceFeatureId): void;
  tile(object: Object3D, tileId: TileId): void;
  /** Every `(object, index)` pair the picker asked about, in the order it asked. */
  readonly asked: readonly (readonly [Object3D, number])[];
}

function createStubResolver(): StubResolver {
  const features = new Map<Object3D, Map<number, SourceFeatureId>>();
  const tiles = new Map<Object3D, TileId>();
  const asked: (readonly [Object3D, number])[] = [];

  return {
    asked,

    feature(object: Object3D, index: number, featureId: SourceFeatureId): void {
      const byIndex = features.get(object) ?? new Map<number, SourceFeatureId>();
      byIndex.set(index, featureId);
      features.set(object, byIndex);
    },

    tile(object: Object3D, tileId: TileId): void {
      tiles.set(object, tileId);
    },

    featureAt(object: Object3D, batchId: number): SourceFeatureId | null {
      asked.push([object, batchId]);
      return features.get(object)?.get(batchId) ?? null;
    },

    tileOf(object: Object3D): PickedTile | null {
      const tileId = tiles.get(object);
      return tileId === undefined ? null : { tileId };
    },
  };
}

const material = new MeshBasicMaterial();

/** A 4 m cube, so its top face is 2 m above wherever it is placed. */
function box(x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(new BoxGeometry(4, 4, 4), material);
  mesh.position.set(x, y, z);
  return mesh;
}

let camera: PerspectiveCamera;
let scene: Scene;
let resolver: StubResolver;

beforeEach(() => {
  camera = createCamera();
  scene = new Scene();
  resolver = createStubResolver();
});

function picker(): EditorPicker {
  return createEditorPicker({ camera, root: scene, resolver });
}

describe('a plain merged mesh', () => {
  it('resolves by object alone, with no instance index', () => {
    const mesh = box(0, 0, 0);
    scene.add(mesh);
    resolver.feature(mesh, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(mesh, TILE);

    const pick = picker().pickAt(pointerAt(camera, 0, 0), VIEWPORT);

    expect(pick).not.toBeNull();
    expect(pick?.featureId).toBe(BUILDING);
    expect(pick?.tileId).toBe(TILE);
    expect(pick?.source).toBe('object');
    expect(pick?.index).toBe(NO_INSTANCE_INDEX);
    expect(pick?.object).toBe(mesh);
  });

  it('reports the hit in local ENU metres, at the surface rather than the origin', () => {
    const mesh = box(12, 0, -30);
    scene.add(mesh);
    resolver.feature(mesh, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(mesh, TILE);

    // Aimed at the centre of the cube's top face, 2 m up: a ray aimed at the ground point
    // below it would meet the same face slightly nearer the camera's axis.
    const pick = picker().pickAt(pointerAt(camera, 12, -30, 2), VIEWPORT);

    expect(pick?.point.x).toBeCloseTo(12, 6);
    expect(pick?.point.z).toBeCloseTo(-30, 6);
    // The top of a 4 m cube standing on the ground plane, not its centre.
    expect(pick?.point.y).toBeCloseTo(2, 6);
    expect(pick?.distanceM).toBeCloseTo(Math.hypot(12, 98, 30), 6);
  });

  it('freezes the result and its point', () => {
    const mesh = box(0, 0, 0);
    scene.add(mesh);
    resolver.feature(mesh, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(mesh, TILE);

    const pick = picker().pickAt(pointerAt(camera, 0, 0), VIEWPORT);
    expect(Object.isFrozen(pick)).toBe(true);
    expect(Object.isFrozen(pick?.point)).toBe(true);
  });
});

describe('an InstancedMesh', () => {
  it('resolves by the instance the ray hit', () => {
    const mesh = new InstancedMesh(new BoxGeometry(4, 4, 4), material, 2);
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(-10, 0, 0));
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(10, 0, 0));
    scene.add(mesh);
    resolver.feature(mesh, 1, TREE);
    resolver.tile(mesh, TILE);

    const pick = picker().pickAt(pointerAt(camera, 10, 0), VIEWPORT);

    expect(pick?.featureId).toBe(TREE);
    expect(pick?.source).toBe('instance');
    expect(pick?.index).toBe(1);
    // The other instance is registered to nothing, so hitting it must not resolve.
    expect(picker().pickAt(pointerAt(camera, -10, 0), VIEWPORT)).toBeNull();
  });
});

describe('a BatchedMesh', () => {
  it('resolves by the batch id, which is what the tile keeps its feature ids against', () => {
    // One 4 m cube geometry: 24 vertices, 36 indices, two instances of it.
    const mesh = new BatchedMesh(2, 24, 36, material);
    const geometryId = mesh.addGeometry(new BoxGeometry(4, 4, 4));
    const west = mesh.addInstance(geometryId);
    const east = mesh.addInstance(geometryId);
    mesh.setMatrixAt(west, new Matrix4().makeTranslation(-10, 0, 0));
    mesh.setMatrixAt(east, new Matrix4().makeTranslation(10, 0, 0));
    scene.add(mesh);
    resolver.feature(mesh, east, BUILDING);
    resolver.tile(mesh, TILE);

    const pick = picker().pickAt(pointerAt(camera, 10, 0), VIEWPORT);

    expect(pick?.featureId).toBe(BUILDING);
    expect(pick?.source).toBe('batch');
    expect(pick?.index).toBe(east);
  });
});

describe('walking the hits', () => {
  it('sees through the ground plane and other unresolvable geometry', () => {
    const ground = box(0, 20, 0);
    const building = box(0, 0, 0);
    scene.add(ground, building);
    resolver.feature(building, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(building, TILE);

    const pick = picker().pickAt(pointerAt(camera, 0, 0), VIEWPORT);

    expect(pick?.object).toBe(building);
    // It asked about the nearer object first and only then about the one behind it.
    expect(resolver.asked[0]?.[0]).toBe(ground);
    expect(resolver.asked[1]?.[0]).toBe(building);
  });

  it('selects the nearer of two things that both resolve', () => {
    const tree = box(0, 20, 0);
    const building = box(0, 0, 0);
    scene.add(tree, building);
    resolver.feature(tree, NO_INSTANCE_INDEX, TREE);
    resolver.tile(tree, TILE);
    resolver.feature(building, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(building, TILE);

    expect(picker().pickAt(pointerAt(camera, 0, 0), VIEWPORT)?.featureId).toBe(TREE);
  });

  it('skips a feature that belongs to no tile, because its edit has nowhere to live', () => {
    const orphan = box(0, 20, 0);
    const building = box(0, 0, 0);
    scene.add(orphan, building);
    resolver.feature(orphan, NO_INSTANCE_INDEX, TREE);
    resolver.feature(building, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(building, TILE);

    expect(picker().pickAt(pointerAt(camera, 0, 0), VIEWPORT)?.featureId).toBe(BUILDING);
  });

  it('returns null when nothing under the pointer resolves', () => {
    scene.add(box(0, 0, 0));
    expect(picker().pickAt(pointerAt(camera, 0, 0), VIEWPORT)).toBeNull();
  });

  it('does not carry the previous pick into a click on empty space', () => {
    const mesh = box(0, 0, 0);
    scene.add(mesh);
    resolver.feature(mesh, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(mesh, TILE);

    const editorPicker = picker();
    expect(editorPicker.pickAt(pointerAt(camera, 0, 0), VIEWPORT)?.featureId).toBe(BUILDING);
    expect(editorPicker.pickAt(pointerAt(camera, 40, 40), VIEWPORT)).toBeNull();
  });
});

describe('the ray', () => {
  it('starts at the camera and points where the pointer does', () => {
    const ray = picker().rayAt(pointerAt(camera, 0, 0), VIEWPORT);

    expect(ray?.origin.y).toBeCloseTo(100, 6);
    expect(ray?.direction.x).toBeCloseTo(0, 6);
    expect(ray?.direction.y).toBeCloseTo(-1, 6);
    expect(ray?.direction.z).toBeCloseTo(0, 6);
  });

  it('is one reused object, as the gizmo is told', () => {
    const editorPicker = picker();
    const first = editorPicker.rayAt({ x: 100, y: 100 }, VIEWPORT);
    const second = editorPicker.rayAt({ x: 700, y: 500 }, VIEWPORT);
    expect(first).toBe(second);
  });

  it('follows the pointer off-centre', () => {
    const ray = picker().rayAt({ x: VIEWPORT.width, y: VIEWPORT.height / 2 }, VIEWPORT);
    // The right edge of the viewport is east of the camera and still pointing downwards.
    expect(ray?.direction.x).toBeGreaterThan(0);
    expect(ray?.direction.y).toBeLessThan(0);
  });
});

describe('degenerate input', () => {
  it('refuses a viewport with no area rather than dividing by it', () => {
    const editorPicker = picker();
    expect(editorPicker.pickAt({ x: 10, y: 10 }, { width: 0, height: 600 })).toBeNull();
    expect(editorPicker.rayAt({ x: 10, y: 10 }, { width: 800, height: 0 })).toBeNull();
  });

  it('refuses a pointer that is not a number', () => {
    expect(picker().pickAt({ x: Number.NaN, y: 10 }, VIEWPORT)).toBeNull();
  });
});

describe('the drag box', () => {
  /** The screen rectangle covering a world-space square on the ground, with a little slack. */
  function rectAround(minX: number, minZ: number, maxX: number, maxZ: number) {
    const a = pointerAt(camera, minX, minZ);
    const b = pointerAt(camera, maxX, maxZ);
    return pickRectFromDrag(a, b);
  }

  it('normalises the corners whichever way the pointer was dragged', () => {
    const rect = pickRectFromDrag({ x: 300, y: 400 }, { x: 100, y: 200 });
    expect(rect).toEqual({ minX: 100, minY: 200, maxX: 300, maxY: 400 });
  });

  it('treats pointer slop as a click, not a box', () => {
    expect(isBoxDrag({ x: 100, y: 100 }, { x: 101, y: 101 })).toBe(false);
    expect(isBoxDrag({ x: 100, y: 100 }, { x: 100 + BOX_SELECT_MIN_PX, y: 100 })).toBe(true);
  });

  it('takes everything whose centre is inside it, nearest first', () => {
    const near = box(-10, 10, 0);
    const far = box(10, 0, 0);
    scene.add(near, far);
    resolver.feature(near, NO_INSTANCE_INDEX, TREE);
    resolver.tile(near, TILE);
    resolver.feature(far, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(far, TILE);

    const picks = picker().pickInRect(rectAround(-30, -30, 30, 30), VIEWPORT);

    expect(picks.map((pick) => pick.featureId)).toEqual([TREE, BUILDING]);
    expect(picks[0]?.distanceM).toBeLessThan(picks[1]?.distanceM ?? 0);
  });

  it('leaves out what the box does not cover', () => {
    const inside = box(0, 0, 0);
    const outside = box(60, 0, 0);
    scene.add(inside, outside);
    resolver.feature(inside, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(inside, TILE);
    resolver.feature(outside, NO_INSTANCE_INDEX, TREE);
    resolver.tile(outside, TILE);

    const picks = picker().pickInRect(rectAround(-20, -20, 20, 20), VIEWPORT);

    expect(picks.map((pick) => pick.featureId)).toEqual([BUILDING]);
  });

  it('addresses BatchedMesh instances one at a time, by their own bounding boxes', () => {
    const mesh = new BatchedMesh(2, 24, 36, material);
    const geometryId = mesh.addGeometry(new BoxGeometry(4, 4, 4));
    const west = mesh.addInstance(geometryId);
    const east = mesh.addInstance(geometryId);
    mesh.setMatrixAt(west, new Matrix4().makeTranslation(-40, 0, 0));
    mesh.setMatrixAt(east, new Matrix4().makeTranslation(4, 0, 0));
    scene.add(mesh);
    resolver.feature(mesh, west, TREE);
    resolver.feature(mesh, east, BUILDING);
    resolver.tile(mesh, TILE);

    const picks = picker().pickInRect(rectAround(-10, -10, 10, 10), VIEWPORT);

    expect(picks.map((pick) => pick.featureId)).toEqual([BUILDING]);
    expect(picks[0]?.source).toBe('batch');
    expect(picks[0]?.index).toBe(east);
  });

  it('addresses InstancedMesh instances by their placement point', () => {
    const mesh = new InstancedMesh(new BoxGeometry(2, 2, 2), material, 2);
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, 5));
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, 90));
    scene.add(mesh);
    resolver.feature(mesh, 0, TREE);
    resolver.feature(mesh, 1, BUILDING);
    resolver.tile(mesh, TILE);

    const picks = picker().pickInRect(rectAround(-20, -20, 20, 20), VIEWPORT);

    expect(picks.map((pick) => pick.featureId)).toEqual([TREE]);
    expect(picks[0]?.source).toBe('instance');
    expect(picks[0]?.index).toBe(0);
  });

  it('does not select what is behind the camera', () => {
    // The camera looks straight down from 100 m, so 300 m up is behind it. Perspective
    // division puts that back inside the box unless the depth is checked.
    const above = box(0, 300, 0);
    scene.add(above);
    resolver.feature(above, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(above, TILE);

    expect(picker().pickInRect({ minX: 0, minY: 0, maxX: 800, maxY: 600 }, VIEWPORT)).toEqual([]);
  });

  it('refuses a viewport with no area', () => {
    expect(
      picker().pickInRect({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, { width: 0, height: 600 }),
    ).toEqual([]);
  });
});

describe('range', () => {
  it('ignores geometry beyond the far distance, where no tile is resident anyway', () => {
    const mesh = box(0, -500, 0);
    scene.add(mesh);
    resolver.feature(mesh, NO_INSTANCE_INDEX, BUILDING);
    resolver.tile(mesh, TILE);

    const near = createEditorPicker({ camera, root: scene, resolver, maxDistanceM: 100 });
    const far = createEditorPicker({ camera, root: scene, resolver, maxDistanceM: 2000 });

    expect(near.pickAt(pointerAt(camera, 0, 0), VIEWPORT)).toBeNull();
    expect(far.pickAt(pointerAt(camera, 0, 0), VIEWPORT)?.featureId).toBe(BUILDING);
  });
});

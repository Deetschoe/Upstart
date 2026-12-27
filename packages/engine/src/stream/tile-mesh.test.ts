import { modelId, type InstancePlacement, type SourceFeatureId } from '@grandfun/shared';
import { BatchedMesh, InstancedMesh, Matrix4, Mesh, Scene, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import type { TileGeometryPayload, TileMeshPart } from './tile-decode.js';
import { buildTileMeshes, type TileMeshes } from './tile-mesh.js';
import { createStreetTreeGeometry } from './tile-models.js';

/** A unit triangle in the xz plane, indexed, with opaque byte colour. */
function part(overrides: Partial<TileMeshPart> = {}): TileMeshPart {
  return {
    name: 'part',
    featureId: null,
    position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
    color: {
      array: new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]),
      itemSize: 4,
      normalized: true,
    },
    index: new Uint16Array([0, 1, 2]),
    triangles: 1,
    ...overrides,
  };
}

function payloadOf(
  merged: readonly TileMeshPart[],
  batched: readonly TileMeshPart[],
): TileGeometryPayload {
  let triangles = 0;
  for (const entry of [...merged, ...batched]) {
    triangles += entry.triangles;
  }
  return { merged, batched, triangles, skipped: [] };
}

const ORIGIN = { x: -500, y: 12, z: 1750 };

interface Harness {
  readonly scene: Scene;
  readonly budget: SceneBudget;
  readonly build: (
    payload: TileGeometryPayload,
    props?: Parameters<typeof buildTileMeshes>[0]['props'],
  ) => TileMeshes;
  dispose(): void;
}

let harnesses: Harness[] = [];

function harness(): Harness {
  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const materials = createMaterialRegistry();
  const created: Harness = {
    scene,
    budget,
    build(payload, props = []) {
      return buildTileMeshes({
        elementPrefix: 'tile:sf_m002_p007:r0',
        originLocal: ORIGIN,
        payload,
        props,
        budget,
        materials,
      });
    },
    dispose(): void {
      budget.dispose();
      materials.dispose();
    },
  };
  harnesses.push(created);
  return created;
}

afterEach(() => {
  for (const created of harnesses) {
    created.dispose();
  }
  harnesses = [];
});

describe('buildTileMeshes', () => {
  it('puts merged geometry in bucket 1 and buildings in bucket 3', () => {
    // The three-bucket rule, checked as arithmetic rather than as prose: what matters is
    // that a tile of one ground plane and two buildings costs two draw calls, not three
    // and not 150.
    const test = harness();
    const meshes = test.build(
      payloadOf([part({ name: 'ground' })], [part({ name: 'a' }), part({ name: 'b' })]),
    );

    expect(meshes.merged).toBeInstanceOf(Mesh);
    expect(meshes.batched).toBeInstanceOf(BatchedMesh);
    expect(meshes.drawCalls).toBe(2);
    expect(meshes.triangles).toBe(3);

    const totals = test.budget.totals();
    expect(totals.byCategory['merged-static'].elements).toBe(1);
    expect(totals.byCategory.batched.elements).toBe(1);
    expect(totals.byCategory.batched.instances).toBe(2);
    expect(totals.triangles).toBe(3);
  });

  it('declares every object it creates and adds nothing behind the budget’s back', () => {
    const test = harness();
    test.build(payloadOf([part()], [part()]), [
      {
        modelId: modelId('streettree'),
        geometry: createStreetTreeGeometry(),
        placements: [{ position: { x: 1, y: 0, z: 2 }, yawRad: 0, scale: 1 }],
      },
    ]);

    // An undeclared renderable in the scene graph is the failure this audit exists for.
    expect(test.budget.audit()).toEqual([]);
    expect(test.scene.children).toHaveLength(3);
  });

  it('parents everything at the tile origin', () => {
    // Geometry inside a GLB is tile-relative; a tile whose objects sat at the world origin
    // would stack the whole city on City Hall.
    const test = harness();
    const meshes = test.build(payloadOf([part()], [part()]));

    for (const object of meshes.objects) {
      expect(object.position.toArray()).toEqual([ORIGIN.x, ORIGIN.y, ORIGIN.z]);
      // Tiles never move: their world matrix is computed once, not every frame.
      expect(object.matrixAutoUpdate).toBe(false);
    }
  });

  it('maps every BatchedMesh instance id back to its stable feature id', () => {
    // The entire picking contract. Without this map a raycast yields an integer that means
    // nothing outside this one build of this one tile, and an edit delta has no target.
    const test = harness();
    const ids = ['datasf:building/201006.0013758', 'osm:way/12345'] as readonly SourceFeatureId[];
    const meshes = test.build(
      payloadOf(
        [],
        ids.map((featureId, index) => part({ name: `b${String(index)}`, featureId })),
      ),
    );

    expect([...meshes.features.values()]).toEqual(ids);
    // Ids are keyed by instance id, and `addInstance` hands them out from zero upward.
    expect([...meshes.features.keys()].sort((a, b) => a - b)).toEqual([0, 1]);
  });

  it('leaves unidentified batched parts out of the feature map', () => {
    const test = harness();
    const meshes = test.build(
      payloadOf([], [part({ featureId: 'osm:way/7' as SourceFeatureId }), part()]),
    );

    expect(meshes.features.size).toBe(1);
  });

  it('concatenates several merged parts into one buffer', () => {
    const test = harness();
    const meshes = test.build(payloadOf([part({ name: 'ground' }), part({ name: 'road' })], []));
    const geometry = meshes.merged?.geometry;

    expect(geometry?.getAttribute('position').count).toBe(6);
    // The second part's indices are rebased past the first part's vertices, or its triangle
    // is drawn on top of the first one.
    expect(Array.from(geometry?.getIndex()?.array ?? [])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(meshes.drawCalls).toBe(1);
  });

  it('keeps a consistent byte colour layout when every part agrees', () => {
    const test = harness();
    const meshes = test.build(payloadOf([part(), part()], []));
    const colour = meshes.merged?.geometry.getAttribute('color');

    expect(colour?.array).toBeInstanceOf(Uint8Array);
    expect(colour?.itemSize).toBe(4);
    expect(colour?.normalized).toBe(true);
  });

  it('collapses a mixed colour layout to float RGB', () => {
    // `BatchedMesh` requires every geometry it swallows to share an attribute layout, so a
    // tile whose parts disagree has to be reconciled here rather than crashing later.
    const test = harness();
    const meshes = test.build(
      payloadOf(
        [
          part(),
          part({
            color: {
              array: new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]),
              itemSize: 3,
              normalized: false,
            },
          }),
        ],
        [],
      ),
    );
    const colour = meshes.merged?.geometry.getAttribute('color');

    expect(colour?.array).toBeInstanceOf(Float32Array);
    expect(colour?.itemSize).toBe(3);
    // The byte part is denormalised on the way in: 255 becomes 1, not 255.
    expect(colour?.getX(0)).toBe(1);
  });

  it('gives a part with no colour white vertices rather than black ones', () => {
    // A missing attribute reads as zero, and zero times a Lambert term is a black building.
    const test = harness();
    const meshes = test.build(payloadOf([part({ color: null })], []));
    const colour = meshes.merged?.geometry.getAttribute('color');

    expect(colour?.getX(0)).toBe(1);
    expect(colour?.getY(0)).toBe(1);
    expect(colour?.getZ(0)).toBe(1);
  });

  it('synthesises indices for a non-indexed part', () => {
    const test = harness();
    const meshes = test.build(payloadOf([part({ index: null })], []));

    expect(Array.from(meshes.merged?.geometry.getIndex()?.array ?? [])).toEqual([0, 1, 2]);
  });

  it('composes an instance matrix from position, yaw and scale', () => {
    const test = harness();
    const placement: InstancePlacement = {
      position: { x: 12, y: 3, z: -4 },
      yawRad: Math.PI / 2,
      scale: 2,
    };
    const meshes = test.build(payloadOf([], []), [
      {
        modelId: modelId('streettree'),
        geometry: createStreetTreeGeometry(),
        placements: [placement],
      },
    ]);

    const instanced = meshes.instanced[0];
    expect(instanced).toBeInstanceOf(InstancedMesh);
    const matrix = new Matrix4();
    instanced?.getMatrixAt(0, matrix);

    const translation = new Vector3().setFromMatrixPosition(matrix);
    expect(translation.toArray()).toEqual([12, 3, -4]);
    // Yaw θ sends the forward axis to (sin θ, 0, cos θ). At θ = π/2 that is +x.
    const forward = new Vector3(0, 0, 1).transformDirection(matrix);
    expect(forward.x).toBeCloseTo(1, 6);
    expect(forward.z).toBeCloseTo(0, 6);
    expect(new Vector3().setFromMatrixScale(matrix).x).toBeCloseTo(2, 6);
  });

  it('counts an instanced set as one draw call and N× its geometry', () => {
    const test = harness();
    const placements: InstancePlacement[] = Array.from({ length: 50 }, (_, index) => ({
      position: { x: index, y: 0, z: 0 },
      yawRad: 0,
      scale: 1,
    }));
    const meshes = test.build(payloadOf([], []), [
      { modelId: modelId('streettree'), geometry: createStreetTreeGeometry(), placements },
    ]);

    expect(meshes.drawCalls).toBe(1);
    // Fifty-four triangles a tree — the number `tile-models.ts` justifies.
    expect(meshes.triangles).toBe(54 * 50);
  });

  it('skips an instance set with no placements rather than declaring an empty mesh', () => {
    const test = harness();
    const meshes = test.build(payloadOf([], []), [
      { modelId: modelId('streettree'), geometry: createStreetTreeGeometry(), placements: [] },
    ]);

    expect(meshes.instanced).toHaveLength(0);
    expect(test.scene.children).toHaveLength(0);
  });

  it('builds nothing at all for an empty payload', () => {
    const test = harness();
    const meshes = test.build(payloadOf([], []));

    expect(meshes.objects).toEqual([]);
    expect(meshes.drawCalls).toBe(0);
    expect(test.budget.totals().triangles).toBe(0);
  });
});

describe('TileMeshes.dispose', () => {
  it('removes every element from the scene and the budget', () => {
    // "Heap growth ~0 MB/min" is a budget row: a tile that leaves ring 1 has to actually go.
    const test = harness();
    const meshes = test.build(payloadOf([part()], [part()]), [
      {
        modelId: modelId('streettree'),
        geometry: createStreetTreeGeometry(),
        placements: [{ position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 1 }],
      },
    ]);

    meshes.dispose();

    expect(test.scene.children).toEqual([]);
    expect(test.budget.list()).toEqual([]);
    expect(test.budget.totals().triangles).toBe(0);
    expect(meshes.features.size).toBe(0);
  });

  it('releases the geometry it owns and leaves the shared material alone', () => {
    // The material is a registry singleton shared by every tile. Disposing it on eviction
    // would recompile the program and blank the rest of the city.
    const test = harness();
    const meshes = test.build(payloadOf([part()], []));
    const geometry = meshes.merged?.geometry;
    const material = meshes.merged?.material;

    let geometryDisposed = false;
    let materialDisposed = false;
    geometry?.addEventListener('dispose', () => {
      geometryDisposed = true;
    });
    if (material !== undefined && !Array.isArray(material)) {
      material.addEventListener('dispose', () => {
        materialDisposed = true;
      });
    }

    meshes.dispose();

    expect(geometryDisposed).toBe(true);
    expect(materialDisposed).toBe(false);
  });

  it('leaves the shared prop geometry for the model library to release', () => {
    // One geometry backs every instance of a model in every tile; a tile that disposed it
    // would blank the trees in its neighbours.
    const test = harness();
    const geometry = createStreetTreeGeometry();
    let disposed = false;
    geometry.addEventListener('dispose', () => {
      disposed = true;
    });

    const meshes = test.build(payloadOf([], []), [
      {
        modelId: modelId('streettree'),
        geometry,
        placements: [{ position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 1 }],
      },
    ]);
    meshes.dispose();

    expect(disposed).toBe(false);
    geometry.dispose();
  });

  it('lets the same tile be rebuilt at another LOD afterwards', () => {
    // A tile crossing a ring boundary reuses its element ids, and `SceneBudget.declare`
    // throws on a duplicate id — so a dispose that failed to deregister would break the
    // first LOD change rather than merely leaking.
    const test = harness();
    test.build(payloadOf([part()], [])).dispose();

    expect(() => test.build(payloadOf([part()], []))).not.toThrow();
  });
});

describe('collision blockers', () => {
  it('emits one world-space footprint per building', () => {
    const test = harness();
    const meshes = test.build(payloadOf([part()], [part(), part()]));

    expect(meshes.blockers).toHaveLength(2);
  });

  it('rebases footprints onto the tile origin', () => {
    // The unit triangle spans x 0..1 and z 0..1 in tile-local space. A blocker still
    // sitting at the origin is the failure this catches, and it is a silent one: the car
    // collides correctly with a building 500 m west of where it is drawn.
    const test = harness();
    const [blocker] = test.build(payloadOf([], [part()])).blockers;

    expect(blocker).toEqual({
      minX: ORIGIN.x,
      maxX: ORIGIN.x + 1,
      minZ: ORIGIN.z,
      maxZ: ORIGIN.z + 1,
      // The unit triangle is flat, so the roof is the tile's own elevation. Rebased the
      // same way as the footprint, for the same reason: a roof at y = 0 is a roof nobody
      // can be standing on, and it would let a walker straight through the wall below it.
      maxY: ORIGIN.y,
    });
  });

  it('does not treat ground, roads or props as obstacles', () => {
    // Bucket 1 is the surface you drive on and bucket 2 is street furniture. A blocker
    // from either would be an invisible wall across the road.
    const test = harness();
    const meshes = test.build(payloadOf([part(), part()], []), [
      {
        modelId: modelId('streettree'),
        geometry: createStreetTreeGeometry(),
        placements: [{ position: { x: 0, y: 0, z: 0 }, yawRad: 0, scale: 1 }],
      },
    ]);

    expect(meshes.blockers).toEqual([]);
  });
});

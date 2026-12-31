import {
  BatchedMesh,
  Color,
  InstancedMesh,
  type Material,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type Object3D,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SceneBudget, triangleCount } from '../render/scene-budget.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Blocker } from './blockers.js';
import { createSfFurnitureLayer, type FurnitureLoader } from './sf-furniture-layer.js';
import { encodeFurniture, SF_FURNITURE, type FurnitureItem } from './sf-furniture.js';

interface Bench {
  readonly layer: WorldLayer;
  readonly scene: Scene;
  readonly budget: SceneBudget;
  readonly material: Material;
  readonly camera: PerspectiveCamera;
  /** Puts the camera somewhere, looking along `yawRad`, 0 being north. */
  look(x: number, z: number, yawRad?: number, world?: WorldFrame['world']): void;
  shown(name: string): number;
}

/** A forest thicker than any in the city, with lamps all through it. */
function forest(): readonly FurnitureItem[] {
  const items: FurnitureItem[] = [];
  for (let x = -600; x <= 600; x += 8) {
    for (let z = -900; z <= 300; z += 8) {
      const kind = (x + z) % 16 === 0 ? SF_FURNITURE.cypress : SF_FURNITURE.parkTree;
      items.push({ kind, x, y: 0, z, headingRad: 0 });
      if (x % 16 === 0) {
        items.push({ kind: SF_FURNITURE.lamp, x: x + 4, y: 0, z: z + 4, headingRad: 0 });
      }
    }
  }
  return items;
}

const made: Bench[] = [];

async function bench(items: readonly FurnitureItem[], load?: FurnitureLoader): Promise<Bench> {
  const file = new Uint8Array(await encodeFurniture(items)).buffer;
  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const material = new MeshBasicMaterial();
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 4000);
  const host = { scene, budget, materials: { get: () => material } };
  const layer = createSfFurnitureLayer(host as unknown as WorldHost, [
    load ?? (() => Promise.resolve(file)),
  ]);
  const self: Bench = {
    layer,
    scene,
    budget,
    material,
    camera,
    look(x, z, yawRad = 0, world = 'city') {
      camera.position.set(x, 1.7, z);
      camera.rotation.set(0, yawRad, 0);
      const player = { x: x - Math.sin(yawRad) * 4, y: 0, z: z - Math.cos(yawRad) * 4 };
      layer.update({ world, camera, player } as unknown as WorldFrame);
    },
    shown(name) {
      const mesh = scene.getObjectByName(name);
      if (mesh?.visible !== true) return 0;
      if (mesh instanceof InstancedMesh) return mesh.count;
      const batch = mesh as BatchedMesh;
      return Array.from({ length: batch.instanceCount }, (_, i) => batch.getVisibleAt(i)).filter(
        Boolean,
      ).length;
    },
  };
  made.push(self);
  self.look(0, 0);
  // Unpacking goes through a stream, which takes a few turns of the loop.
  await vi.waitFor(() => {
    self.look(0, 0);
    if (load === undefined) expect(scene.children.length).toBeGreaterThan(0);
  });
  return self;
}

afterEach(() => {
  for (const { layer } of made.splice(0)) layer.dispose();
  vi.restoreAllMocks();
});

const lampAt = (x: number, z: number): FurnitureItem => ({
  kind: SF_FURNITURE.lamp,
  x,
  y: 0,
  z,
  headingRad: 0,
});
const treeAt = (x: number, z: number): FurnitureItem => ({
  ...lampAt(x, z),
  kind: SF_FURNITURE.streetTree,
});

function solidAt(layer: WorldLayer, x: number, z: number, radiusM = 5): readonly Blocker[] {
  const out: Blocker[] = [];
  layer.collectBlockers?.(x, z, radiusM, out);
  return out;
}

describe('the furniture layer', () => {
  it('opens with the first file and joins the second on once nobody is waiting', async () => {
    const files = await Promise.all(
      [lampAt(3, 0), lampAt(80, 0)].map(
        async (item) => new Uint8Array(await encodeFurniture([item])).buffer,
      ),
    );
    const asked: number[] = [];
    const host = { scene: new Scene(), materials: { get: () => new MeshBasicMaterial() } };
    const layer = createSfFurnitureLayer(
      { ...host, budget: new SceneBudget(host.scene) } as unknown as WorldHost,
      files.map((file, i) => () => {
        asked.push(i);
        return Promise.resolve(file);
      }),
    );
    const step = (held: boolean): void => {
      const camera = new PerspectiveCamera(60, 1, 0.1, 4000);
      const player = { x: 0, y: 0, z: 0 };
      layer.update({ world: 'city', camera, player, held } as unknown as WorldFrame);
    };
    await vi.waitFor(() => {
      step(true);
      expect(solidAt(layer, 0, 0)).toHaveLength(1);
    });
    step(true);
    expect(asked).toEqual([0]);
    expect(solidAt(layer, 80, 0)).toHaveLength(0);
    await vi.waitFor(() => {
      step(false);
      expect(solidAt(layer, 80, 0)).toHaveLength(1);
    });
    expect(solidAt(layer, 0, 0)).toHaveLength(1);
    layer.dispose();
  });

  it('stays within six draw calls and sixty thousand triangles in the thickest of woods', async () => {
    const { look, scene, shown } = await bench(forest());
    for (const yawRad of [0, 0.8, 2.4, 4]) {
      look(0, 0, yawRad);
      let calls = 0;
      let triangles = 0;
      scene.traverse((object: Object3D) => {
        if (object instanceof BatchedMesh) {
          calls += 1;
          for (let i = 0; i < object.instanceCount; i += 1) {
            if (!object.getVisibleAt(i)) continue;
            triangles += object.getGeometryRangeAt(object.getGeometryIdAt(i))!.count / 3;
          }
        } else if (object instanceof InstancedMesh && object.visible) {
          const passes = object.castShadow ? 2 : 1;
          calls += passes;
          triangles += passes * object.count * triangleCount(object.geometry);
        }
      });
      expect(calls).toBeLessThanOrEqual(6);
      expect(triangles).toBeLessThanOrEqual(60_000);
      expect(shown('sf-far-trees')).toBeGreaterThan(1000);
    }
  });

  it('draws a palm as a palm however far off, and nobody walks through its stem', async () => {
    const palmAt = (x: number, z: number): FurnitureItem => ({
      ...lampAt(x, z),
      kind: SF_FURNITURE.palm,
    });
    const { layer, look, shown } = await bench([palmAt(0, -12), palmAt(4, -300), treeAt(6, -20)]);
    look(0, 1);
    expect([shown('sf-palms'), shown('sf-trees'), shown('sf-far-trees')]).toEqual([2, 1, 0]);
    look(0, -5000);
    expect(shown('sf-palms')).toBe(0);
    const [stem] = solidAt(layer, 0, -12, 1).filter(({ maxZ }) => maxZ > -13);
    expect(stem!.maxX - stem!.minX).toBeGreaterThan(0.6);
  });

  it('draws a tree in full up close, simply from afar and not at all beyond that', async () => {
    const { look, shown } = await bench([treeAt(0, -20)]);
    const seen = (): readonly number[] => [shown('sf-trees'), shown('sf-far-trees')];
    expect(seen()).toEqual([1, 0]);
    look(0, 100);
    expect(seen()).toEqual([0, 1]);
    look(0, 700);
    expect(seen()).toEqual([0, 0]);
    look(0, 0);
    expect(seen()).toEqual([1, 0]);
  });

  it('leaves out what is behind the camera, except for what may throw a shadow into view', async () => {
    const { look, shown } = await bench([treeAt(0, -45), treeAt(0, 15), lampAt(3, -20)]);
    expect([shown('sf-trees'), shown('sf-fittings')]).toEqual([2, 1]);
    look(0, 0, Math.PI);
    expect([shown('sf-trees'), shown('sf-fittings')]).toEqual([1, 0]);
  });

  it('clears a lamp out of the way between the camera and the player, and puts it back', async () => {
    const { look, shown } = await bench([lampAt(0, -2), lampAt(2, -12)]);
    expect(shown('sf-fittings')).toBe(1);
    // A step to the side, and not enough of one to have everything chosen again.
    look(2, 0);
    expect(shown('sf-fittings')).toBe(2);
  });

  it('has colours of its own, or it would be drawn in those of the traffic', async () => {
    const { scene } = await bench([lampAt(3, -20)]);
    const batch = scene.getObjectByName('sf-fittings') as BatchedMesh;
    const colour = new Color();
    for (let slot = 0; slot < batch.instanceCount; slot += 1) {
      expect(batch.getColorAt(slot, colour)).toMatchObject({ r: 1, g: 1, b: 1 });
    }
  });

  it('makes trunks and lamp posts solid, near where it is asked', async () => {
    const { layer } = await bench([treeAt(0, -20), lampAt(3, -20), treeAt(0, -80)]);
    const solid = solidAt(layer, 0, -20);
    expect(solid).toHaveLength(2);
    for (const { minX, maxX, minZ, maxZ, maxY } of solid) {
      expect(maxX - minX).toBeLessThan(0.5);
      expect((minZ + maxZ) / 2).toBeCloseTo(-20, 0);
      expect(maxY).toBeGreaterThan(2);
    }
    expect(solidAt(layer, 0, -80)).toHaveLength(1);
    expect(solidAt(layer, 200, 0)).toEqual([]);
  });

  it('is nowhere but in the city', async () => {
    const { look, layer, shown } = await bench([treeAt(0, -20), lampAt(3, -20)]);
    look(0, 0, 0, 'mission');
    expect([shown('sf-trees'), shown('sf-fittings')]).toEqual([0, 0]);
    expect(solidAt(layer, 0, -20)).toEqual([]);
    look(0, 0);
    expect([shown('sf-trees'), shown('sf-fittings')]).toEqual([1, 1]);
  });

  it('declares all it draws, and frees it without touching the shared materials', async () => {
    const { layer, scene, budget, material } = await bench([treeAt(0, -20), lampAt(3, -20)]);
    expect(budget.audit()).toEqual([]);
    const freed = vi.fn();
    const kept = vi.fn();
    material.addEventListener('dispose', kept);
    const meshes = [...scene.children] as (InstancedMesh | BatchedMesh)[];
    for (const mesh of meshes) mesh.geometry.addEventListener('dispose', freed);
    layer.dispose();
    expect(freed).toHaveBeenCalledTimes(meshes.length);
    expect(scene.children).toEqual([]);
    expect(kept).not.toHaveBeenCalled();
    expect(solidAt(layer, 0, -20)).toEqual([]);
  });

  it('does without when there is no file, and stops asking when it is over', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const asked: AbortSignal[] = [];
    const { layer, look, scene } = await bench([lampAt(0, 0)], (signal) => {
      asked.push(signal);
      return Promise.resolve(null);
    });
    look(9, 9);
    expect(asked).toHaveLength(1);
    expect(warn).toHaveBeenCalledOnce();
    expect(scene.children).toEqual([]);
    layer.dispose();
    expect(asked[0]!.aborted).toBe(true);
  });
});

import {
  BatchedMesh,
  BoxGeometry,
  Group,
  InstancedMesh,
  LOD,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import { oneOfEach, showOnly, warmUp, type WarmPicture } from './warm-up.js';

function street() {
  const scene = new Scene();
  const paint = new MeshBasicMaterial();
  const box = new BoxGeometry();
  const first = new Mesh(box, paint);
  const second = new Mesh(box, paint);
  const shaded = new Mesh(box, paint);
  shaded.receiveShadow = true;
  const many = new InstancedMesh(new BoxGeometry(), paint, 8);
  many.count = 0;
  // Something that is only seen later, inside something that is hidden until then.
  const later = new Group();
  later.visible = false;
  const smoke = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  smoke.visible = false;
  later.add(smoke);
  const lod = new LOD();
  lod.addLevel(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), 0);
  lod.addLevel(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), 100);
  scene.add(first, second, shaded, many, later, lod);
  return { scene, first, second, shaded, many, later, smoke, lod, box };
}

/** Everything a look at the whole scene could have changed. */
function stateOf(scene: Scene): unknown {
  const out: unknown[] = [];
  scene.traverse((object) => {
    out.push([
      object.visible,
      object.frustumCulled,
      object.layers.mask,
      object instanceof LOD ? object.autoUpdate : null,
      object instanceof InstancedMesh ? object.count : null,
      object instanceof Mesh ? { ...(object as Mesh).geometry.drawRange } : null,
    ]);
  });
  return out;
}

describe('one of each', () => {
  it('takes one of what is alike, and everything that has its own shader', () => {
    const { scene, first, second, shaded, many, smoke, lod } = street();
    const chosen = oneOfEach(scene);
    expect(chosen.has(first)).toBe(true);
    expect(chosen.has(second)).toBe(false);
    expect(chosen.has(shaded)).toBe(true);
    expect(chosen.has(many)).toBe(true);
    expect(chosen.has(smoke)).toBe(true);
    for (const level of lod.levels) expect(chosen.has(level.object)).toBe(true);
  });
});

describe('showing only those', () => {
  it('shows what is hidden, hides the rest, and puts it all back', () => {
    const { scene, first, second, many, later, smoke, box } = street();
    const before = stateOf(scene);
    const restore = showOnly(scene, oneOfEach(scene));
    expect(first.layers.mask).toBe(1);
    expect(second.layers.mask).toBe(0);
    expect(later.visible && smoke.visible).toBe(true);
    expect(many.count).toBe(1);
    expect(box.drawRange.count).toBe(3);
    restore();
    expect(stateOf(scene)).toEqual(before);
  });

  it('shows one part of a batch that has none to show, whatever was taken out of it', () => {
    const batch = new BatchedMesh(4, 100, 100, new MeshBasicMaterial());
    const shape = batch.addGeometry(new BoxGeometry());
    const ids = [batch.addInstance(shape), batch.addInstance(shape), batch.addInstance(shape)];
    batch.deleteInstance(ids[0] ?? 0);
    batch.setVisibleAt(1, false);
    batch.setVisibleAt(2, false);
    const scene = new Scene().add(batch);
    const restore = showOnly(scene, oneOfEach(scene));
    expect([1, 2].map((id) => batch.getVisibleAt(id))).toEqual([true, false]);
    restore();
    expect([1, 2].map((id) => batch.getVisibleAt(id))).toEqual([false, false]);
  });
});

describe('the warm-up', () => {
  function film(render: () => void = () => undefined) {
    const seen: boolean[] = [];
    const picture: WarmPicture = {
      enabled: true,
      render(): void {
        seen.push(this.enabled);
        render();
      },
      compile: () => Promise.resolve(),
    };
    return { picture, seen };
  }
  const drained = (): Promise<void> => Promise.resolve();

  it('draws with the effects and without, and then the street as it was', async () => {
    const { scene } = street();
    const before = stateOf(scene);
    const { picture, seen } = film();
    const drawExtras = vi.fn();
    const { signal } = new AbortController();
    const camera = new PerspectiveCamera();
    await warmUp({ scene, camera, film: picture, drained, drawExtras, signal });
    expect(seen).toEqual([false, true, true]);
    expect(drawExtras).toHaveBeenCalledTimes(1);
    expect(stateOf(scene)).toEqual(before);
  });

  it('puts everything back when a draw fails, and stops when nobody is waiting', async () => {
    const { scene } = street();
    const before = stateOf(scene);
    const camera = new PerspectiveCamera();
    const failing = film(() => {
      throw new Error('context lost');
    });
    failing.picture.enabled = false;
    const live = new AbortController();
    await expect(
      warmUp({ scene, camera, film: failing.picture, drained, signal: live.signal }),
    ).rejects.toThrow('context lost');
    expect(failing.picture.enabled).toBe(false);
    expect(stateOf(scene)).toEqual(before);

    const { picture, seen } = film();
    const gone = new AbortController();
    gone.abort();
    await warmUp({ scene, camera, film: picture, drained, signal: gone.signal });
    expect(seen).toEqual([]);
  });
});

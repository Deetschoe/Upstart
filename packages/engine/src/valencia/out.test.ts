import { MeshBasicMaterial, PerspectiveCamera, Scene, type Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Place } from '../district/place.js';
import type { WorldHost } from '../runtime/world-layer.js';

import { createFolk } from './folk.js';
import { creamery } from './creamery.js';
import { createOut, CROWD_CORNERS } from './out.js';
import { scenesOf } from './scenes.js';
import { Stage, type Now } from './stage.js';

const NIGHT = 22 * 60 + 30;

/** The street with nothing but its people in it. */
function street(): {
  readonly host: WorldHost;
  readonly place: Place;
  hung(id: string): Mesh | null;
} {
  const scene = new Scene();
  const hung = new Map<string, Mesh>();
  const host = {
    scene,
    materials: { get: () => new MeshBasicMaterial() },
    budget: {
      addMergedStatic(id: string, mesh: Mesh) {
        mesh.name = id;
        hung.set(id, mesh);
        scene.add(mesh);
      },
      remove(id: string) {
        hung.get(id)?.removeFromParent();
        hung.delete(id);
      },
    },
    mixer: { cue: () => true, cueLoop: () => ({ stop: () => undefined }) },
  } as unknown as WorldHost;
  const place = {
    isHere: () => true,
    heightAt: () => 0,
    groundAt: () => 0,
    lift: () => 0,
    houses: [],
  } as unknown as Place;
  return { host, place, hung: (id) => hung.get(id) ?? null };
}

const at = (v: number): Now => ({
  deltaS: 0.25, t: 1, u: 8, v, isAfoot: true, speed: 0, minutes: NIGHT, dark: 1,
  camera: new PerspectiveCamera(),
}); // prettier-ignore

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('everybody out on the street', () => {
  it('finds each scene as much room as it takes, and no table is left half laid', () => {
    const { host, place } = street();
    for (const scene of [...scenesOf(place), creamery({ x: 0, z: 0 })]) {
      const room = scene.isCrowd === true ? CROWD_CORNERS : undefined;
      const folk = createFolk(new MeshBasicMaterial(), { x: 0, z: 0 }, room);
      const stage = new Stage(folk, place, host);
      const work = scene.open(stage);
      while (work.next().done !== true);
      expect(stage.corners).toBeGreaterThan(0);
      expect(stage.corners).toBeLessThanOrEqual(scene.corners);
      if (room !== undefined) expect(scene.corners).toBeLessThanOrEqual(room);
      folk.dispose();
    }
  });

  it('has room for the whole line at the telescope, whoever sat down before it came', () => {
    vi.stubGlobal('location', { search: '?stargazer=on' });
    vi.stubGlobal('window', { clearTimeout });
    const { host, place, hung } = street();
    const out = createOut(host, place, { x: 0, z: 0 });
    // First somewhere with full tables and out of sight of him, and then up the street to him.
    for (let i = 0; i < 120; i += 1) out.step(at(715), 1);
    expect(hung('valencia-crowd')).toBeNull();
    const tables = hung('valencia-folk')?.geometry.drawRange.count ?? 0;
    expect(tables).toBeGreaterThan(9000);
    for (let i = 0; i < 120; i += 1) out.step(at(672), 1);
    // The telescope, the cones, him and twelve more.
    expect(hung('valencia-crowd')?.geometry.drawRange.count).toBeGreaterThan(40_000);
    for (let i = 0; i < 120; i += 1) out.step(at(760), 1);
    expect(hung('valencia-crowd')).toBeNull();
    out.dispose();
  });
});

/**
 * The crowd's shared atlas: that a cell is one person's at a time, and that what happens to
 * one person (a fade, a frown, a change of clothes) reaches nobody else.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { NET_SCHEMA_VERSION } from '@upstart/shared';
import type { PlayerId, PlayerTransformSnapshot } from '@upstart/shared';
import {
  AnimationClip,
  Group,
  Scene,
  SkinnedMesh,
  type BufferAttribute,
  type Material,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRemotePlayers, type RemotePlayers } from '../net/remote-players.js';
import { createMaterialRegistry } from '../render/materials.js';
import { createCrowdPaint, CROWD_CELLS, type CrowdPaint } from './crowd-paint.js';
import { dressCharacter, type DressedCharacter } from './dresser.js';
import type { LoadedCharacter } from './loader.js';
import { strangerLook } from './look.js';

const MODEL = fileURLToPath(
  new URL('../../../../public/models/character-male.glb', import.meta.url),
);

let model: Group;

beforeAll(async () => {
  const file = readFileSync(MODEL);
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  model = (await new GLTFLoader().parseAsync(buffer, '')).scene;
});

/** Corners of the cells drawn into the atlas, in order. Node has no canvas to look at. */
const stamps: string[] = [];

beforeEach(() => {
  stamps.length = 0;
  const gradient = { addColorStop: (): void => undefined };
  const createElement = (): unknown => {
    const canvas = { width: 0, height: 0, getContext: (): unknown => context };
    const context: unknown = new Proxy(
      { canvas },
      {
        get: (target, name) => {
          if (name === 'canvas') return target.canvas;
          if (typeof name === 'string' && name.endsWith('Gradient')) return () => gradient;
          if (name !== 'drawImage') return () => undefined;
          return (...args: readonly unknown[]) => {
            // Nine arguments is a copy of a part, which only the atlas takes.
            if (args.length === 9) stamps.push(`${String(args[5])},${String(args[6])}`);
          };
        },
        set: () => true,
      },
    );
    return canvas;
  };
  vi.stubGlobal('document', { createElement });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

interface Member {
  readonly dressed: DressedCharacter;
  readonly mesh: SkinnedMesh;
}

function join(paint: CrowdPaint, seed: number): Member {
  const root = cloneSkeleton(model);
  const dressed = dressCharacter({ root }, strangerLook(seed), () => null, { crowd: true, paint });
  const mesh = root.getObjectByName('character-body');
  if (!(mesh instanceof SkinnedMesh)) throw new Error('not dressed');
  return { dressed, mesh };
}

/** The one cell all of a mesh's texture coordinates are in, or a failure. */
function cellOf(mesh: SkinnedMesh): string {
  const uv = mesh.geometry.getAttribute('uv') as BufferAttribute;
  const cells = new Set<string>();
  for (let index = 0; index < uv.count; index += 1) {
    const x = Math.floor(uv.getX(index) * 2) * 512;
    const y = Math.floor((1 - uv.getY(index)) * 4) * 256;
    cells.add(`${String(x)},${String(y)}`);
  }
  expect(cells.size).toBe(1);
  return [...cells][0] ?? '';
}

function fadeOf(mesh: SkinnedMesh): readonly number[] {
  const fade = mesh.geometry.getAttribute('crowdFade') as BufferAttribute;
  expect(fade.count).toBe(mesh.geometry.getAttribute('position').count);
  return [...new Set(fade.array)];
}

describe('createCrowdPaint', () => {
  it('dresses somebody in steps exactly as it does in one go', () => {
    const paint = createCrowdPaint();
    const [atOnce, inSteps] = [join(paint, 1), join(paint, 1)];
    const before = inSteps.mesh.geometry.getAttribute('position');
    atOnce.dressed.apply(strangerLook(9));
    const work = inSteps.dressed.applying(strangerLook(9));
    let steps = 0;
    while (work.next().done !== true) steps += 1;
    expect(steps).toBeGreaterThan(5);
    expect(inSteps.mesh.geometry.getAttribute('position')).not.toBe(before);
    for (const name of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) {
      expect(inSteps.mesh.geometry.getAttribute(name).array).toEqual(
        atOnce.mesh.geometry.getAttribute(name).array,
      );
    }
    expect(inSteps.dressed.triangles).toBe(atOnce.dressed.triangles);
    paint.dispose();
  });

  it('gives everybody a cell of their own on one material', () => {
    const paint = createCrowdPaint();
    expect(paint.materialCount).toBe(0);
    const crowd = Array.from({ length: CROWD_CELLS }, (_, seed) => join(paint, seed));
    expect(new Set(crowd.map(({ mesh }) => cellOf(mesh))).size).toBe(CROWD_CELLS);
    expect(new Set(crowd.map(({ mesh }) => mesh.material))).toEqual(new Set([paint.material]));
    // Each face was drawn where its own geometry looks for it.
    expect(stamps).toEqual(crowd.map(({ mesh }) => cellOf(mesh)));
    paint.dispose();
  });

  it('reuses the cells of those who leave, over many more joins than there are cells', () => {
    const paint = createCrowdPaint();
    const crowd: Member[] = [];
    for (let seed = 0; seed < 60; seed += 1) {
      if (crowd.length === CROWD_CELLS) {
        // Not always the oldest: a hole in the middle has to be found too.
        const [gone] = crowd.splice((seed * 5) % CROWD_CELLS, 1);
        gone?.dressed.dispose();
        gone?.dressed.dispose();
      }
      crowd.push(join(paint, seed));
      expect(paint.used).toBe(crowd.length);
      expect(new Set(crowd.map(({ mesh }) => cellOf(mesh))).size).toBe(crowd.length);
    }
    for (const { dressed } of crowd) dressed.dispose();
    expect(paint.used).toBe(0);
    paint.dispose();
  });

  it('gives one too many a material of their own rather than somebody else’s face', () => {
    const paint = createCrowdPaint();
    const crowd = Array.from({ length: CROWD_CELLS + 1 }, (_, seed) => join(paint, seed));
    const extra = crowd[CROWD_CELLS];
    expect(extra?.mesh.material).not.toBe(paint.material);
    const spared = vi.fn();
    paint.material.addEventListener('dispose', spared);
    for (const { dressed } of crowd) dressed.dispose();
    // The shared material outlives everybody who wore it.
    expect(spared).not.toHaveBeenCalled();
    paint.dispose();
    expect(spared).toHaveBeenCalledOnce();
  });

  it('fades each person by their own amount, on one more material between them', () => {
    const paint = createCrowdPaint();
    const [a, b, c] = [join(paint, 1), join(paint, 2), join(paint, 3)];
    a.dressed.setOpacity(0.4);
    b.dressed.setOpacity(0.8);
    expect([a, b, c].map(({ mesh }) => fadeOf(mesh))).toEqual([[102], [204], [255]]);
    expect(a.mesh.material).toBe(b.mesh.material);
    expect(a.mesh.material).not.toBe(c.mesh.material);
    expect((a.mesh.material as Material).transparent).toBe(true);
    expect((c.mesh.material as Material).transparent).toBe(false);

    // A change of clothes halfway out neither resets the fade nor leaves the cell.
    const cell = cellOf(a.mesh);
    for (const seed of [11, 12, 13, 14]) {
      a.dressed.apply(strangerLook(seed));
      expect(fadeOf(a.mesh)).toEqual([102]);
      expect(cellOf(a.mesh)).toBe(cell);
    }
    a.dressed.setOpacity(1);
    expect(a.mesh.material).toBe(paint.material);
    expect(fadeOf(a.mesh)).toEqual([255]);
    expect(fadeOf(b.mesh)).toEqual([204]);
    paint.dispose();
  });

  it('repaints only the face whose expression changed', () => {
    const paint = createCrowdPaint();
    const crowd = [join(paint, 1), join(paint, 2), join(paint, 3)];
    stamps.length = 0;
    crowd[1]?.dressed.setExpression('dead');
    crowd[1]?.dressed.update(0.016);
    const second = crowd[1];
    expect(second).toBeDefined();
    if (second !== undefined) expect(new Set(stamps)).toEqual(new Set([cellOf(second.mesh)]));
    paint.dispose();
  });
});

describe('the remote pool', () => {
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  function snapshot(playerId: PlayerId, serverTimeMs: number): PlayerTransformSnapshot {
    return {
      schemaVersion: NET_SCHEMA_VERSION,
      playerId,
      position: { x: playerId % 8, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      velocity: { x: 0, y: 0, z: 0 },
      state: 'walking',
      vehicleId: null,
      drunk: false,
      airborne: false,
      serverTimeMs,
    };
  }

  function visibleBodies(scene: Scene): SkinnedMesh[] {
    const bodies: SkinnedMesh[] = [];
    scene.traverseVisible((node) => {
      if (node instanceof SkinnedMesh) bodies.push(node);
    });
    return bodies;
  }

  function createPool(scene: Scene): RemotePlayers {
    return createRemotePlayers({
      scene,
      materials: createMaterialRegistry(),
      characterUrl: 'never-fetched.glb',
      drunkClipsUrl: 'never-fetched-drunk.glb',
      load: (): Promise<LoadedCharacter> =>
        Promise.resolve({
          root: new Group().add(cloneSkeleton(model)),
          clips: new Map([['idle', new AnimationClip('idle', 1, [])]]),
          rig: { boneCount: 0, missing: [], sanitised: [] },
          heightM: 1.8,
          unrecognised: [],
        }),
    });
  }

  it('keeps one material and separate faces through forty joins and leaves', async () => {
    const scene = new Scene();
    const pool = createPool(scene);
    let nowMs = 10_000;
    for (let round = 0; round < 5; round += 1) {
      const ids = Array.from({ length: 8 }, (_, index) => 1 + round * 8 + index);
      // Two bodies, so that some rounds have to destroy a pooled avatar for the other kind.
      pool.setRoster(
        ids.map((playerId) => ({
          playerId,
          name: `player ${String(playerId)}`,
          appearance: {
            avatarId: (playerId + round) % 3 === 0 ? 'female' : 'male',
            tints: [null, null, null, null, null],
          },
        })),
      );
      for (let frame = 0; frame < 4; frame += 1) {
        for (const id of ids) pool.push(snapshot(id, nowMs - 100));
        pool.update(nowMs, { x: 0, y: 0, z: 0 });
        await settle();
        nowMs += 50;
      }
      const bodies = visibleBodies(scene);
      expect(bodies).toHaveLength(8);
      expect(new Set(bodies.map(cellOf)).size).toBe(8);
      expect(new Set(bodies.map((body) => body.material)).size).toBe(1);
      for (const id of ids) pool.remove(id);
      pool.update(nowMs, { x: 0, y: 0, z: 0 });
      expect(visibleBodies(scene)).toHaveLength(0);
    }
    pool.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

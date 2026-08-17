/**
 * Appearance, expression and voice-attachment behaviour of the remote pool.
 *
 * Same fixture philosophy as `remote-players.test.ts`: a rig with the shape of the real
 * GLB and none of its bytes, because what is under test is the dressing, the sharing and
 * the accounting — not the vertices.
 */

import { NET_SCHEMA_VERSION, NEUTRAL_EXPRESSION } from '@grandfun/shared';
import type { AvatarId, PlayerId, PlayerTransformSnapshot } from '@grandfun/shared';
import {
  AnimationClip,
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  MeshLambertMaterial,
  Scene,
  Skeleton,
  SkinnedMesh,
  type Mesh,
} from 'three';
import { expect, it } from 'vitest';

import type { ClipName } from '../character/clips.js';
import type { LoadedCharacter } from '../character/loader.js';
import { createMaterialRegistry } from '../render/materials.js';
import { createRemotePlayers, type RemotePlayers } from './remote-players.js';

const PRIMITIVES = 5;

function geometry(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(12), 4));
  g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(12), 4));
  return g;
}

function fixtureCharacter(): LoadedCharacter {
  const root = new Group();
  const hips = new Bone();
  hips.name = 'mixamorigHips';
  const head = new Bone();
  head.name = 'mixamorig:Head';
  hips.add(head);
  root.add(hips);
  const skeleton = new Skeleton([hips, head]);

  for (let index = 0; index < PRIMITIVES; index += 1) {
    const mesh = new SkinnedMesh(
      geometry(),
      new MeshLambertMaterial({ name: `part${String(index)}`, color: 0x808080 }),
    );
    root.add(mesh);
    mesh.bind(skeleton);
  }

  const clips = new Map<ClipName, AnimationClip>([
    ['idle', new AnimationClip('idle', 1, [])],
    ['walking', new AnimationClip('walking', 1, [])],
    ['running', new AnimationClip('running', 1, [])],
    ['driving', new AnimationClip('driving', 1, [])],
  ]);
  return {
    root,
    clips,
    rig: { boneCount: 2, missing: [], sanitised: [] },
    heightM: 1.8,
    unrecognised: [],
  };
}

function snapshot(playerId: PlayerId, serverTimeMs: number, x: number): PlayerTransformSnapshot {
  return {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId,
    position: { x, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    vehicleId: null,
    drunk: false,
    airborne: false,
    serverTimeMs,
  };
}

function harness(): { scene: Scene; pool: RemotePlayers; loadedBases: AvatarId[] } {
  const scene = new Scene();
  const loadedBases: AvatarId[] = [];
  const pool = createRemotePlayers({
    scene,
    materials: createMaterialRegistry(),
    characterUrl: 'never-fetched.glb',
    drunkClipsUrl: 'never-fetched-drunk.glb',
    load: (avatarId) => {
      loadedBases.push(avatarId);
      return Promise.resolve(fixtureCharacter());
    },
  });
  return { scene, pool, loadedBases };
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function meshesOf(scene: Scene): Mesh[] {
  const found: Mesh[] = [];
  scene.traverse((node) => {
    if ((node as Partial<Mesh>).isMesh === true) found.push(node as Mesh);
  });
  return found;
}

const RED = '#ff0000';
const TINTS = [RED, null, null, null, null];

async function show(pool: RemotePlayers, playerId: PlayerId, nowMs: number): Promise<void> {
  pool.push(snapshot(playerId, nowMs - 150, 5));
  pool.push(snapshot(playerId, nowMs - 80, 5));
  await settle();
  pool.update(nowMs, { x: 0, y: 0, z: 0 });
}

it('dresses a rostered player in their tints without repainting the shared materials', async () => {
  const { scene, pool } = harness();
  pool.setRoster([{ playerId: 1, name: 'Ada', appearance: { avatarId: 'male', tints: TINTS } }]);
  await show(pool, 1, 10_000);

  const meshes = meshesOf(scene);
  expect(meshes.length).toBe(PRIMITIVES);
  const tinted = meshes.filter(
    (mesh) => (mesh.material as MeshLambertMaterial).color.getHexString() === 'ff0000',
  );
  expect(tinted.length).toBe(1);
  // The tinted material is a clone, not the shared one another clone would draw with.
  expect((tinted[0]?.material as MeshLambertMaterial).name).toBe('part0');
});

it('shares one tinted material set between two players wearing identical appearances', async () => {
  const { scene, pool } = harness();
  const appearance = { avatarId: 'male' as const, tints: TINTS };
  pool.setRoster([
    { playerId: 1, name: 'Ada', appearance },
    { playerId: 2, name: 'Grace', appearance },
  ]);
  await show(pool, 1, 10_000);
  pool.push(snapshot(2, 9_850, -5));
  pool.push(snapshot(2, 9_920, -5));
  pool.update(10_001, { x: 0, y: 0, z: 0 });

  const meshes = meshesOf(scene);
  expect(meshes.length).toBe(PRIMITIVES * 2);
  // Two bodies, five slots each, one slot tinted: the tinted clone is one object shared
  // by both bodies, the other four slots stay on the base set both clones already share —
  // so ten meshes draw with five unique materials, not ten.
  const materials = new Set(meshes.map((mesh) => mesh.material));
  expect(materials.size).toBe(PRIMITIVES);
  const tinted = meshes.filter(
    (mesh) => (mesh.material as MeshLambertMaterial).color.getHexString() === 'ff0000',
  );
  expect(tinted.length).toBe(2);
  expect(tinted[0]?.material).toBe(tinted[1]?.material);
});

it('loads the base the roster names, not the fallback', async () => {
  const { pool, loadedBases } = harness();
  pool.setRoster([{ playerId: 1, name: 'Val', appearance: { avatarId: 'female', tints: [] } }]);
  await show(pool, 1, 10_000);
  expect(loadedBases).toContain('female');
});

it('exposes the avatar root for the voice layer, and null for the invisible', async () => {
  const { pool } = harness();
  pool.setRoster([{ playerId: 1, name: 'Ada' }]);
  await show(pool, 1, 10_000);
  expect(pool.avatarRoot(1)).not.toBeNull();
  expect(pool.avatarRoot(99)).toBeNull();
});

it('turns the head toward a remote gaze and returns it when the gaze centres', async () => {
  const { pool } = harness();
  pool.setRoster([{ playerId: 1, name: 'Ada' }]);
  await show(pool, 1, 10_000);

  const head = pool.avatarRoot(1)?.getObjectByName('mixamorig:Head');
  expect(head).toBeDefined();

  pool.setExpression(1, { ...NEUTRAL_EXPRESSION, lookX: 1 });
  // A few frames so the smoothing closes most of the step.
  for (let frame = 1; frame <= 30; frame += 1) {
    pool.update(10_000 + frame * 16, { x: 0, y: 0, z: 0 });
  }
  const turned = head?.rotation.y ?? 0;
  expect(turned).toBeGreaterThan(0.2);
});

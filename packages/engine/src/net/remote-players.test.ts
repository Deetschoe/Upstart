import {
  NET_MAX_EXTRAPOLATION_MS,
  NET_SCHEMA_VERSION,
  type PlayerId,
  type PlayerTransformSnapshot,
} from '@upstart/shared';
import {
  AnimationClip,
  AnimationMixer,
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  MeshLambertMaterial,
  Scene,
  Skeleton,
  SkinnedMesh,
  type AnimationAction,
  type Material,
  type Mesh,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { ClipName } from '../character/clips.js';
import type { LoadedCharacter } from '../character/loader.js';
import { createMaterialRegistry } from '../render/materials.js';
import { triangleCount } from '../render/scene-budget.js';
import {
  MAX_VISIBLE_REMOTE_PLAYERS,
  createRemotePlayers,
  remoteAvatarCost,
  remotesCommand,
  type RemotePlayers,
} from './remote-players.js';
import type { RemoteSeatAnchors, SeatWorldPose } from './remote-vehicles.js';

/**
 * A rig with the shape of the real GLB and none of its bytes.
 *
 * `public/models/character-male.glb` is one skinned mesh split across five primitives, so
 * the fixture is five `SkinnedMesh`es over one skeleton. What is under test is the clone,
 * the pool and the accounting, none of which care how many vertices are in the buffers —
 * and the asset itself is gitignored, so a test that read it would pass only on machines
 * that had already run the pipeline. The real file's measured numbers are recorded on
 * {@link MAX_VISIBLE_REMOTE_PLAYERS} and their arithmetic is asserted below.
 */
const FIXTURE_PRIMITIVES = 5;
const FIXTURE_TRIANGLES_PER_PRIMITIVE = 4;

function fixtureGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const vertices = FIXTURE_TRIANGLES_PER_PRIMITIVE * 3;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(vertices * 4), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(vertices * 4), 4));
  geometry.setIndex(
    new BufferAttribute(
      Uint16Array.from({ length: vertices }, (_, i) => i),
      1,
    ),
  );
  return geometry;
}

function fixtureCharacter(): LoadedCharacter {
  const root = new Group();
  const bone = new Bone();
  bone.name = 'mixamorigHips';
  // Parented to the root, not to a mesh: `SkeletonUtils.clone` maps bones by walking the
  // source and the clone in parallel, so every bone has to be in the tree exactly once.
  root.add(bone);
  const skeleton = new Skeleton([bone]);

  for (let index = 0; index < FIXTURE_PRIMITIVES; index += 1) {
    const mesh = new SkinnedMesh(
      fixtureGeometry(),
      new MeshLambertMaterial({ name: `part${String(index)}` }),
    );
    mesh.name = `part${String(index)}`;
    root.add(mesh);
    mesh.bind(skeleton);
  }

  // Duration matters (the mixer divides by it); tracks do not, and an empty clip keeps the
  // fixture to arithmetic. The names are the ones `animator.ts` resolves its gait from.
  const clips = new Map<ClipName, AnimationClip>([
    ['idle', new AnimationClip('idle', 1, [])],
    ['walking', new AnimationClip('walking', 1, [])],
    ['running', new AnimationClip('running', 1, [])],
    ['driving', new AnimationClip('driving', 1, [])],
    ['flying', new AnimationClip('flying', 1, [])],
    ['punch', new AnimationClip('punch', 1, [])],
    // No `punchCombo`, deliberately: the female pack ships without one, and the fallback
    // combo → jab is part of what the swing tests assert.
  ]);

  return {
    root,
    clips,
    rig: { boneCount: 1, missing: [], sanitised: [] },
    heightM: 1.8,
    unrecognised: [],
  };
}

function snapshot(
  playerId: PlayerId,
  serverTimeMs: number,
  x: number,
  z: number,
  speedMps = 0,
  flags: Partial<
    Pick<PlayerTransformSnapshot, 'state' | 'drunk' | 'airborne' | 'vehicleId' | 'rotation'>
  > = {},
): PlayerTransformSnapshot {
  return {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId,
    position: { x, y: 0, z },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: speedMps, y: 0, z: 0 },
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
    serverTimeMs,
    ...flags,
  };
}

/** The clip-only drunk pack, as the loader would hand it over. */
function fixtureDrunkClips(): ReadonlyMap<ClipName, AnimationClip> {
  return new Map<ClipName, AnimationClip>([
    ['drunkIdle', new AnimationClip('drunkIdle', 1, [])],
    ['drunkWalk', new AnimationClip('drunkWalk', 1, [])],
    ['drunkRunForward', new AnimationClip('drunkRunForward', 1, [])],
  ]);
}

function harness(
  loadDrunkClips?: () => Promise<ReadonlyMap<ClipName, AnimationClip>>,
  seats?: RemoteSeatAnchors,
): {
  scene: Scene;
  pool: RemotePlayers;
} {
  const scene = new Scene();
  const pool = createRemotePlayers({
    scene,
    materials: createMaterialRegistry(),
    characterUrl: 'never-fetched.glb',
    drunkClipsUrl: 'never-fetched-drunk.glb',
    load: () => Promise.resolve(fixtureCharacter()),
    ...(loadDrunkClips === undefined ? {} : { loadDrunkClips }),
    ...(seats === undefined ? {} : { seats }),
  });
  return { scene, pool };
}

/** Flushes the microtask queue, which is all the injected loader needs to resolve. */
function settle(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Every renderable under the scene, which for this pool means every avatar primitive. */
function renderables(scene: Scene): Mesh[] {
  const found: Mesh[] = [];
  scene.traverse((node) => {
    if ((node as Partial<Mesh>).isMesh === true) {
      found.push(node as Mesh);
    }
  });
  return found;
}

function visibleAvatars(scene: Scene): readonly Group[] {
  return scene.children.filter((child): child is Group => child instanceof Group && child.visible);
}

describe('createRemotePlayers', () => {
  it('creates exactly one avatar for a snapshot from an unknown player', async () => {
    const { scene, pool } = harness();
    expect(renderables(scene)).toHaveLength(0);

    pool.push(snapshot(1, 1000, 0, 0));
    await settle();

    pool.update(1000, { x: 0, y: 0, z: 0 });
    expect(renderables(scene)).toHaveLength(FIXTURE_PRIMITIVES);
    expect(visibleAvatars(scene)).toHaveLength(1);

    // A second snapshot for the same player reuses the avatar it already has.
    pool.push(snapshot(1, 1067, 1, 0));
    pool.update(1100, { x: 0, y: 0, z: 0 });
    expect(renderables(scene)).toHaveLength(FIXTURE_PRIMITIVES);
    pool.dispose();
  });

  it('recycles the pooled avatar when one player leaves and another joins', async () => {
    const { scene, pool } = harness();
    pool.push(snapshot(1, 1000, 0, 0));
    await settle();
    pool.update(1000, { x: 0, y: 0, z: 0 });
    const first = renderables(scene);

    pool.remove(1);
    pool.update(1100, { x: 0, y: 0, z: 0 });
    expect(visibleAvatars(scene)).toHaveLength(0);

    pool.push(snapshot(2, 1200, 5, 0));
    pool.update(1200, { x: 0, y: 0, z: 0 });
    // The same objects, not a second set: nothing was cloned for the new arrival.
    expect(renderables(scene)).toStrictEqual(first);
    expect(visibleAvatars(scene)).toHaveLength(1);
    pool.dispose();
  });

  it('forgets the buffer entry on remove, so a reused id is not slerped in from the old pose', async () => {
    const { pool } = harness();
    pool.push(snapshot(7, 1000, 100, 100));
    await settle();
    pool.update(1000, { x: 0, y: 0, z: 0 });
    expect(pool.positions().get(7)).toBeDefined();

    pool.remove(7);
    pool.update(1100, { x: 0, y: 0, z: 0 });
    expect(pool.positions().has(7)).toBe(false);

    // Without `forget`, the buffer would still hold (100, 100) and the new occupant of id 7
    // would be drawn interpolating away from the previous player's last known pose.
    pool.push(snapshot(7, 2000, 0, 0));
    pool.update(2000, { x: 0, y: 0, z: 0 });
    expect(pool.positions().get(7)?.x).toBe(0);
    expect(pool.positions().get(7)?.z).toBe(0);
    pool.dispose();
  });

  it('dissolves rather than freezing when the buffer runs dry, and hides at fade 0', async () => {
    const { scene, pool } = harness();
    const startMs = 10_000;
    pool.push(snapshot(1, startMs, 0, 0));
    await settle();
    pool.update(startMs, { x: 0, y: 0, z: 0 });

    const shared = renderables(scene)[0]?.material as Material;
    expect(shared.opacity).toBe(1);

    // Part way through the extrapolation window: still drawn, but transparent, and on its
    // own material clone rather than the one every avatar shares.
    pool.update(startMs + 100 + NET_MAX_EXTRAPOLATION_MS / 2, { x: 0, y: 0, z: 0 });
    const fading = renderables(scene)[0]?.material as Material;
    expect(visibleAvatars(scene)).toHaveLength(1);
    expect(fading).not.toBe(shared);
    expect(fading.transparent).toBe(true);
    expect(fading.opacity).toBeGreaterThan(0);
    expect(fading.opacity).toBeLessThan(1);
    // The shared material every other avatar draws with is untouched.
    expect(shared.opacity).toBe(1);

    // Past it: hidden, and the borrowed materials handed back.
    pool.update(startMs + 200 + NET_MAX_EXTRAPOLATION_MS, { x: 0, y: 0, z: 0 });
    expect(visibleAvatars(scene)).toHaveLength(0);
    expect(pool.positions().size).toBe(0);
    expect(renderables(scene)[0]?.material).toBe(shared);
    pool.dispose();
  });

  it('shows only the nearest MAX_VISIBLE_REMOTE_PLAYERS and hides the rest', async () => {
    const { scene, pool } = harness();
    const count = MAX_VISIBLE_REMOTE_PLAYERS + 4;
    for (let index = 0; index < count; index += 1) {
      // Player `index` stands `index + 1` metres east of the origin, so id order and
      // distance order agree and the expected set is unambiguous.
      pool.push(snapshot(index, 1000, index + 1, 0));
    }
    await settle();
    pool.update(1000, { x: 0, y: 0, z: 0 });

    expect(renderables(scene)).toHaveLength(MAX_VISIBLE_REMOTE_PLAYERS * FIXTURE_PRIMITIVES);
    expect([...pool.positions().keys()].sort((a, b) => a - b)).toStrictEqual(
      Array.from({ length: MAX_VISIBLE_REMOTE_PLAYERS }, (_, index) => index),
    );

    // Move the camera to the far end and the nearest set inverts, on the same pool.
    pool.update(1010, { x: count + 1, y: 0, z: 0 });
    expect([...pool.positions().keys()].sort((a, b) => a - b)).toStrictEqual(
      Array.from(
        { length: MAX_VISIBLE_REMOTE_PLAYERS },
        (_, index) => count - MAX_VISIBLE_REMOTE_PLAYERS + index,
      ),
    );
    expect(visibleAvatars(scene)).toHaveLength(MAX_VISIBLE_REMOTE_PLAYERS);
    pool.dispose();
  });

  it('holds the nearest-8 boundary under oscillation and yields to a 15% winner', async () => {
    const { pool } = harness();
    const count = MAX_VISIBLE_REMOTE_PLAYERS + 1;
    // Players 0..7 stand 2..9 m east; player 8 starts just outside the cap at 10 m.
    const feed = (atMs: number, ninthX: number): void => {
      for (let index = 0; index < count - 1; index += 1) {
        pool.push(snapshot(index, atMs, index + 2, 0));
      }
      pool.push(snapshot(count - 1, atMs, ninthX, 0));
      pool.update(atMs, { x: 0, y: 0, z: 0 });
    };
    feed(1000, 10);
    await settle();
    feed(1010, 10);
    const drawn = (): number[] => [...pool.positions().keys()].sort((a, b) => a - b);
    expect(drawn()).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7]);

    // Player 8 orbits the boundary: alternately just inside and just outside the seated
    // player 7 at 9 m, never by 15%. Without hysteresis this swaps avatars every frame.
    for (let frame = 0; frame < 12; frame += 1) {
      feed(1020 + frame * 16, frame % 2 === 0 ? 8.7 : 9.3);
      expect(drawn()).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    }

    // A real approach beats the margin — 5 m against the farthest incumbent's 9 m — and
    // the seat changes hands. Two frames at the new spot, because the pool draws the
    // *interpolated* position and the buffer renders 100 ms in the past.
    feed(1300, 5);
    feed(1400, 5);
    expect(drawn()).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 8]);
    pool.dispose();
  });

  it('drops a player the roster no longer lists', async () => {
    const { pool } = harness();
    pool.push(snapshot(1, 1000, 0, 0));
    pool.push(snapshot(2, 1000, 1, 0));
    await settle();
    pool.update(1000, { x: 0, y: 0, z: 0 });
    expect(pool.positions().size).toBe(2);

    pool.setRoster([{ playerId: 2, name: 'Ada' }]);
    pool.update(1010, { x: 0, y: 0, z: 0 });
    expect([...pool.positions().keys()]).toStrictEqual([2]);
    expect(pool.names().get(2)).toBe('Ada');
    pool.dispose();
  });

  it('releases what it owns on dispose', async () => {
    const { scene, pool } = harness();
    pool.push(snapshot(1, 1000, 0, 0));
    await settle();
    pool.update(1000, { x: 0, y: 0, z: 0 });
    const disposed = vi.fn();
    for (const mesh of renderables(scene)) {
      mesh.geometry.addEventListener('dispose', disposed);
    }

    pool.dispose();
    expect(renderables(scene)).toHaveLength(0);
    // The clones borrow the source's geometry, so disposing the source is every avatar's.
    expect(disposed).toHaveBeenCalledTimes(FIXTURE_PRIMITIVES);
  });
});

/**
 * The pool exposes no animator — it has no reason to — so the clip driving a pose is read
 * off the mixer by capturing the actions it builds. That keeps the seam in the tests
 * rather than widening the public API for one assertion.
 */
function captureActions(): { actions: AnimationAction[]; restore: () => void } {
  const actions: AnimationAction[] = [];
  const original = AnimationMixer.prototype.clipAction;
  const spy = vi.spyOn(AnimationMixer.prototype, 'clipAction').mockImplementation(function (
    this: AnimationMixer,
    ...args: Parameters<AnimationMixer['clipAction']>
  ): ReturnType<AnimationMixer['clipAction']> {
    const action = original.apply(this, args);
    if (action !== null) {
      actions.push(action);
    }
    return action;
  });
  return {
    actions,
    restore: () => {
      spy.mockRestore();
    },
  };
}

/**
 * `getEffectiveWeight()` is 1 on an action that was never played — the mixer only reads
 * it for actions it is running — so the playing ones are what get compared.
 */
function dominantClip(actions: readonly AnimationAction[]): string {
  const weight = (action: AnimationAction): number =>
    action.isRunning() ? action.getEffectiveWeight() : -1;
  const dominant = actions.reduce((best, action) =>
    weight(action) > weight(best) ? action : best,
  );
  return dominant.getClip().name;
}

describe('gait selection', () => {
  /**
   * The thresholds are `animator.ts`'s and are deliberately not restated here.
   *
   * A remote player runs through the same `createAnimator` the local player does, so this
   * asserts the wiring reaches it at the speeds the local hysteresis bands are built
   * around: start moving at 0.2 m/s, start running at 3.1, stop running at 2.5.
   *
   * Advances one remote player through each speed in turn and returns the clip it settles
   * on. Eight 100 ms steps per speed: the buffer renders 200 ms behind what has been pushed
   * and the locomotion crossfade takes 180 ms, so the last few steps are steady state.
   */
  async function clipAfter(speeds: readonly number[]): Promise<string> {
    const captured = captureActions();
    try {
      const { pool } = harness();
      let serverMs = 1000;
      let x = 0;
      pool.push(snapshot(1, serverMs, x, 0));
      await settle();

      for (const speedMps of speeds) {
        for (let step = 0; step < 8; step += 1) {
          serverMs += 100;
          x += speedMps * 0.1;
          pool.push(snapshot(1, serverMs, x, 0, speedMps));
          pool.update(serverMs - 100, { x: 0, y: 0, z: 0 });
        }
      }

      const clip = dominantClip(captured.actions);
      pool.dispose();
      return clip;
    } finally {
      captured.restore();
    }
  }

  it('idles below the local start-moving threshold', async () => {
    expect(await clipAfter([0.05])).toBe('idle');
  });

  it('walks above it and below the run threshold', async () => {
    expect(await clipAfter([1.5])).toBe('walking');
  });

  it('runs at the local run threshold', async () => {
    expect(await clipAfter([3.5])).toBe('running');
  });

  it('stays running through the hysteresis band on the way down', async () => {
    expect(await clipAfter([3.5, 2.8])).toBe('running');
  });

  it('drops back to a walk below the stop-running threshold', async () => {
    expect(await clipAfter([3.5, 1.5])).toBe('walking');
  });
});

describe('remote state flags and swings', () => {
  /**
   * Drives one remote player (id 1) through `seconds` of snapshots at 15-ish Hz — well,
   * 10 Hz; the exact rate is not under test — with the given flags, returning the driver
   * for further pushes. Mirrors `clipAfter`'s pacing: the buffer renders ~200 ms behind
   * and the crossfade takes 180 ms, so a second of steady pushes is steady state.
   */
  function driver(pool: RemotePlayers): {
    advance(
      seconds: number,
      speedMps: number,
      flags?: Partial<Pick<PlayerTransformSnapshot, 'state' | 'drunk' | 'airborne'>>,
    ): void;
  } {
    let serverMs = 1000;
    let x = 0;
    return {
      advance(seconds, speedMps, flags = {}) {
        const steps = Math.round(seconds * 10);
        for (let step = 0; step < steps; step += 1) {
          serverMs += 100;
          x += speedMps * 0.1;
          pool.push(snapshot(1, serverMs, x, 0, speedMps, flags));
          pool.update(serverMs - 100, { x: 0, y: 0, z: 0 });
        }
      },
    };
  }

  it('staggers a drunk remote and fetches the drunk clip set exactly once', async () => {
    const captured = captureActions();
    try {
      const loadDrunkClips = vi.fn(() => Promise.resolve(fixtureDrunkClips()));
      const { pool } = harness(loadDrunkClips);
      const drive = driver(pool);

      pool.push(snapshot(1, 1000, 0, 0));
      await settle();

      // Sober walk first, then the wire flips the flag mid-session.
      drive.advance(1, 0.6);
      expect(dominantClip(captured.actions)).toBe('walking');

      drive.advance(0.2, 0.6, { drunk: true });
      await settle(); // The lazily fetched clip set arrives.
      drive.advance(1, 0.6, { drunk: true });
      // 0.6 m/s is a walk in both tables; drunk resolves it to the shuffle.
      expect(dominantClip(captured.actions)).toBe('drunkWalk');
      expect(loadDrunkClips).toHaveBeenCalledTimes(1);

      // Sobering up on the wire restores the sober gait.
      drive.advance(1, 0.6, { drunk: false });
      expect(dominantClip(captured.actions)).toBe('walking');
      pool.dispose();
    } finally {
      captured.restore();
    }
  });

  it('holds the flying pose only after airborne persists, and releases it on landing', async () => {
    const captured = captureActions();
    try {
      const { pool } = harness();
      const drive = driver(pool);
      pool.push(snapshot(1, 1000, 0, 0));
      await settle();

      drive.advance(1, 1.5);
      expect(dominantClip(captured.actions)).toBe('walking');

      // 0.2 s airborne is a jump arc: under the 0.4 s debounce, the gait stays.
      drive.advance(0.2, 1.5, { airborne: true });
      expect(dominantClip(captured.actions)).toBe('walking');

      // Sustained flight crosses the debounce and pins the pose.
      drive.advance(1, 1.5, { airborne: true });
      expect(dominantClip(captured.actions)).toBe('flying');

      // Landing releases the hold and speed drives the gait again.
      drive.advance(1, 1.5, { airborne: false });
      expect(dominantClip(captured.actions)).toBe('walking');
      pool.dispose();
    } finally {
      captured.restore();
    }
  });

  it('plays a remote swing, falling back combo → jab when the rig has no punchCombo', async () => {
    const captured = captureActions();
    try {
      const { pool } = harness();
      const drive = driver(pool);
      pool.push(snapshot(1, 1000, 0, 0));
      await settle();
      drive.advance(0.5, 0);

      // The fixture, like the female pack, ships no `punchCombo`.
      pool.playSwing(1, 'punchCombo');
      drive.advance(0.1, 0);
      expect(dominantClip(captured.actions)).toBe('punch');

      // A swing for a player nobody is drawing is silently ignored.
      expect(() => {
        pool.playSwing(999, 'punch');
      }).not.toThrow();
      pool.dispose();
    } finally {
      captured.restore();
    }
  });

  it('keeps a seated remote in the driving pose regardless of ground speed', async () => {
    const captured = captureActions();
    try {
      const { pool } = harness();
      const drive = driver(pool);
      pool.push(snapshot(1, 1000, 0, 0));
      await settle();

      // 8 m/s would be a run on foot; seated it must stay the held driving pose.
      drive.advance(1, 8, { state: 'driving' });
      expect(dominantClip(captured.actions)).toBe('driving');

      drive.advance(1, 8, { state: 'passenger' });
      expect(dominantClip(captured.actions)).toBe('driving');

      // Stepping out returns to speed-driven locomotion.
      drive.advance(1, 3.5, { state: 'walking' });
      expect(dominantClip(captured.actions)).toBe('running');
      pool.dispose();
    } finally {
      captured.restore();
    }
  });
});

describe('remoteAvatarCost', () => {
  /**
   * Step 9's measurement, as arithmetic rather than an F3 screenshot.
   *
   * `SceneBudget` cannot be asked to hold a skinned mesh — its buckets are merged-static,
   * `InstancedMesh` and `BatchedMesh`, and a skinned mesh's vertices change every frame — so
   * the cost is predicted with that module's own {@link triangleCount} over the clone's
   * geometry plus one draw call per renderable, which is what Three.js submits.
   */
  it('predicts one draw call per primitive and the geometry’s own triangles', () => {
    const character = fixtureCharacter();
    const cost = remoteAvatarCost(character.root);
    expect(cost.drawCalls).toBe(FIXTURE_PRIMITIVES);
    expect(cost.triangles).toBe(FIXTURE_PRIMITIVES * FIXTURE_TRIANGLES_PER_PRIMITIVE);

    let triangles = 0;
    character.root.traverse((node) => {
      if ((node as Partial<Mesh>).isMesh === true) {
        triangles += triangleCount((node as Mesh).geometry);
      }
    });
    expect(cost.triangles).toBe(triangles);
  });

  it('costs one avatar per visible player, and the cap fits the budget', async () => {
    const { scene, pool } = harness();
    const per = remoteAvatarCost(fixtureCharacter().root);

    for (let index = 0; index < MAX_VISIBLE_REMOTE_PLAYERS; index += 1) {
      pool.push(snapshot(index, 1000, index + 1, 0));
    }
    await settle();
    pool.update(1000, { x: 0, y: 0, z: 0 });

    const total = remoteAvatarCost(scene);
    expect(total.drawCalls).toBe(per.drawCalls * MAX_VISIBLE_REMOTE_PLAYERS);
    expect(total.triangles).toBe(per.triangles * MAX_VISIBLE_REMOTE_PLAYERS);

    // The real asset's measured cost, and the baseline it is added to — the nine resident
    // ring-0 Mission tiles are 18 draw calls and 47,473 triangles, plus the car, the ground,
    // the grid and the local player. Recorded here so the cap's arithmetic is checkable
    // without the (gitignored) GLB or a browser.
    const MEASURED_DRAW_CALLS_PER_AVATAR = 5;
    const MEASURED_TRIANGLES_PER_AVATAR = 1038;
    const BASELINE_DRAW_CALLS = 35;
    const BASELINE_TRIANGLES = 50_000;
    expect(
      BASELINE_DRAW_CALLS + MEASURED_DRAW_CALLS_PER_AVATAR * MAX_VISIBLE_REMOTE_PLAYERS,
    ).toBeLessThanOrEqual(150);
    expect(
      BASELINE_TRIANGLES + MEASURED_TRIANGLES_PER_AVATAR * MAX_VISIBLE_REMOTE_PLAYERS,
    ).toBeLessThanOrEqual(350_000);
    pool.dispose();
  });
});

describe('remotesCommand', () => {
  it('spawns synthetic remotes and caps them at the visible ceiling', async () => {
    const { scene, pool } = harness();
    const command = remotesCommand(pool);

    expect(command.run([]).tone).toBe('error');
    expect(command.run(['nope']).tone).toBe('error');

    expect(command.run(['4']).tone).toBe('system');
    expect(pool.synthetic).toBe(4);
    // The first update fabricates the snapshots, which is what triggers the load.
    pool.update(1000, { x: 0, y: 2, z: 0 });
    await settle();
    pool.update(1016, { x: 0, y: 2, z: 0 });
    expect(pool.positions().size).toBe(4);
    expect(renderables(scene)).toHaveLength(4 * FIXTURE_PRIMITIVES);

    command.run([String(MAX_VISIBLE_REMOTE_PLAYERS + 10)]);
    expect(pool.synthetic).toBe(MAX_VISIBLE_REMOTE_PLAYERS);

    command.run(['0']);
    pool.update(1032, { x: 0, y: 2, z: 0 });
    expect(pool.positions().size).toBe(0);
    pool.dispose();
  });
});

describe('seat anchoring (shared vehicles)', () => {
  /** A hand-rolled vehicle assembly: records driver publishes, answers seat queries. */
  function fakeAnchors(): {
    driveCalls: Array<{ vehicleId: number; x: number; y: number; z: number; yawRad: number }>;
    setSeat(next: SeatWorldPose | null): void;
    anchors: RemoteSeatAnchors;
  } {
    const driveCalls: Array<{
      vehicleId: number;
      x: number;
      y: number;
      z: number;
      yawRad: number;
    }> = [];
    let seat: SeatWorldPose | null = null;
    return {
      driveCalls,
      setSeat(next: SeatWorldPose | null): void {
        seat = next;
      },
      anchors: {
        driveFromSeat: (vehicleId, x, y, z, yawRad) => {
          driveCalls.push({ vehicleId, x, y, z, yawRad });
        },
        seatWorld: () => seat,
      },
    };
  }

  /** Steady snapshots for player 1 until the buffer is interpolating, not extrapolating. */
  async function stream(pool: RemotePlayers, flags: Parameters<typeof snapshot>[5]): Promise<void> {
    let serverMs = 1000;
    pool.push(snapshot(1, serverMs, 10, 20, 0, flags));
    await settle();
    for (let step = 0; step < 5; step += 1) {
      serverMs += 100;
      pool.push(snapshot(1, serverMs, 10, 20, 0, flags));
      pool.update(serverMs - 100, { x: 0, y: 0, z: 0 });
    }
  }

  it("publishes a remote driver's interpolated seat pose, yaw included, to the car", async () => {
    const fake = fakeAnchors();
    const { pool } = harness(undefined, fake.anchors);
    const yawRad = Math.PI / 2;
    await stream(pool, {
      state: 'driving',
      vehicleId: 3,
      rotation: { x: 0, y: Math.sin(yawRad / 2), z: 0, w: Math.cos(yawRad / 2) },
    });

    const last = fake.driveCalls.at(-1);
    expect(last?.vehicleId).toBe(3);
    expect(last?.x).toBeCloseTo(10, 6);
    expect(last?.z).toBeCloseTo(20, 6);
    // The yaw the assembly subtracts the seat offset along — recovered from the wire
    // quaternion, which a seated sender authors as pure yaw.
    expect(last?.yawRad).toBeCloseTo(yawRad, 6);
    pool.dispose();
  });

  it('anchors a remote passenger to the car seat, not to its own stream', async () => {
    const fake = fakeAnchors();
    fake.setSeat({ x: 50, y: 2, z: -7, headingRad: 1, yawRad: 1 });
    const { pool } = harness(undefined, fake.anchors);
    await stream(pool, { state: 'passenger', vehicleId: 3 });

    // The wire says (10, 20); the car says (50, -7). The car wins — one stream, one
    // rigid assembly — and the name-tag position tracks the seat with it.
    const drawn = pool.positions().get(1);
    expect(drawn?.x).toBe(50);
    expect(drawn?.y).toBe(2);
    expect(drawn?.z).toBe(-7);
    // No driver publish from a passenger: the car is somebody else's to move.
    expect(fake.driveCalls).toHaveLength(0);
    pool.dispose();
  });

  it('falls back to the wire transform while the named car is unknown', async () => {
    const fake = fakeAnchors();
    const { pool } = harness(undefined, fake.anchors);
    await stream(pool, { state: 'passenger', vehicleId: 3 });

    const drawn = pool.positions().get(1);
    expect(drawn?.x).toBeCloseTo(10, 6);
    expect(drawn?.z).toBeCloseTo(20, 6);
    pool.dispose();
  });
});

describe('friends, who bring their own cars', () => {
  function friends() {
    const calls = { follow: vi.fn(), hold: vi.fn(), setRide: vi.fn(), forget: vi.fn() };
    const scene = new Scene();
    const pool = createRemotePlayers({
      scene,
      materials: createMaterialRegistry(),
      characterUrl: 'never-fetched.glb',
      drunkClipsUrl: 'never-fetched-drunk.glb',
      load: () => Promise.resolve(fixtureCharacter()),
      rides: {
        drawn: [],
        solid: [],
        update: vi.fn(),
        release: vi.fn(),
        dispose: vi.fn(),
        rideOf: () => null,
        roll: () => undefined,
        setCars: () => undefined,
        placeOf: () => null,
        bodyOf: () => null,
        ...calls,
      },
    });
    return { scene, pool, ...calls };
  }

  it('keeps somebody standing where they stood, however long nothing is heard of them', async () => {
    const { pool, scene } = friends();
    pool.push(snapshot(4, 1_000, 5, 5));
    await settle();
    pool.update(1_200, { x: 0, y: 0, z: 0 });
    expect(visibleAvatars(scene)).toHaveLength(1);
    pool.update(90_000, { x: 0, y: 0, z: 0 });
    expect(visibleAvatars(scene)).toHaveLength(1);
    expect(pool.whereabouts().get(4)).toMatchObject({ x: 5, z: 5 });
  });

  it('has no body for a friend across town, and still knows where they and their car are', async () => {
    const { pool, scene, follow, setRide } = friends();
    pool.setPresence(4, { ride: { kind: 'bus', paint: 2 } });
    expect(setRide).toHaveBeenCalledWith(4, { kind: 'bus', paint: 2 });
    pool.push(snapshot(4, 1_000, 2_000, 0, 0, { state: 'driving' }));
    await settle();
    pool.update(1_300, { x: 0, y: 0, z: 0 });
    expect(visibleAvatars(scene)).toHaveLength(0);
    expect(pool.whereabouts().get(4)?.x).toBe(2_000);
    expect(follow).toHaveBeenCalled();
  });

  it('moves the car from the moment the body on screen is in it, and not before', async () => {
    const { pool, follow, hold } = friends();
    pool.push(snapshot(4, 1_000, 0, 0));
    await settle();
    pool.push(snapshot(4, 1_066, 1, 0, 0, { state: 'driving' }));
    pool.update(1_070, { x: 0, y: 0, z: 0 });
    expect(follow).not.toHaveBeenCalled();
    pool.update(1_300, { x: 0, y: 0, z: 0 });
    expect(follow).toHaveBeenCalledTimes(1);
    expect(hold).toHaveBeenCalledTimes(1);
  });

  it('forgets the car with its driver', () => {
    const { pool, forget } = friends();
    pool.push(snapshot(4, 1_000, 0, 0));
    pool.setRoster([]);
    expect(forget).toHaveBeenCalledWith(4);
    expect(pool.whereabouts().size).toBe(0);
  });
});

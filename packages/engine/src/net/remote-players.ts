/**
 * Other people, drawn.
 *
 * The socket hands us decoded {@link PlayerTransformSnapshot}s at 15 Hz; this turns them
 * into animated characters at 60. Everything hard about that already exists somewhere else
 * and is reused rather than rebuilt: `@upstart/net`'s interpolation buffer does the
 * lerp/slerp and the fade, `character/loader.ts` loads the GLB, and `character/animator.ts`
 * picks the clip. In particular the gait thresholds are **not** restated here — a remote
 * player runs through the same `createAnimator` the local player does, so "at what speed
 * does a walk become a run" has exactly one answer in the codebase and it is in
 * `animator.ts`.
 *
 * ## What this file is careful about
 *
 * - **One download.** A solo session fetches nothing extra; the character GLB is requested
 *   on the first snapshot for the first remote player and never again. Every avatar after
 *   that is a `SkeletonUtils.clone` — independent bones, shared geometry, shared materials.
 * - **Skinned meshes have no bucket.** `render/scene-budget.ts` categorises merged-static,
 *   `InstancedMesh` and `BatchedMesh`, and a skinned mesh is none of them because its
 *   vertices change every frame. So these are added straight to the scene, exactly as
 *   `runtime.ts` already adds the local player, and their cost is accounted for by hand —
 *   see {@link remoteAvatarCost} and {@link MAX_VISIBLE_REMOTE_PLAYERS}.
 * - **The pool is fixed.** Avatars are recycled between players. A relay id is reused after
 *   its owner leaves, and so is the clone that was drawing them.
 *
 * ## The clock
 *
 * `update(nowMs)` takes the **relay's** clock, because that is what
 * `PlayerTransformSnapshot.serverTimeMs` is stamped on. The runtime passes `Date.now()`,
 * which is right to within the client/server clock skew; a caller that has measured that
 * skew (the relay client learns it from `ack.serverTimeMs`) should correct the snapshots it
 * pushes rather than the clock it passes, so both halves stay on one timeline.
 */

import { createInterpolationBuffer } from '@upstart/net';
import type { InterpolatedTransform } from '@upstart/net';
import {
  DEFAULT_AVATAR_APPEARANCE,
  NET_INTERPOLATION_DELAY_MS,
  NET_SCHEMA_VERSION,
} from '@upstart/shared';
import type {
  AvatarAppearance,
  AvatarId,
  ExpressionValues,
  FriendRide,
  LocalPosition,
  PlainLook,
  PlayerId,
  PlayerTransformSnapshot,
} from '@upstart/shared';
import {
  Mesh,
  SkinnedMesh,
  type AnimationClip,
  type Material,
  type Object3D,
  type Scene,
} from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { createAnimator, type Animator } from '../character/animator.js';
import {
  AVATAR_CHARACTER_URLS,
  appearanceKey,
  collectMaterialSlots,
  isUntinted,
} from '../character/appearance.js';
import type { ClipName } from '../character/clips.js';
import type { SwingClip } from '../character/combat.js';
import { createCrowdPaint } from '../character/crowd-paint.js';
import { dressCharacter, type DressedCharacter, type Expression } from '../character/dresser.js';
import { loadCharacter, loadClipSet, type LoadedCharacter } from '../character/loader.js';
import {
  lookFromAppearance,
  lookFromPlain,
  strangerLook,
  type CharacterLook,
} from '../character/look.js';
import { smoothExpression } from '../face/expression-map.js';
import { MAX_UNIQUE_MATERIALS, type MaterialRegistry } from '../render/materials.js';
import { triangleCount } from '../render/scene-budget.js';
import type { FriendRides } from './friend-rides.js';
import type { RemoteSeatAnchors } from './remote-vehicles.js';
import type { ChatCommand } from '../ui/chat.js';

/**
 * How many remote avatars may be on screen at once. The rest are hidden, nearest first.
 *
 * **Measured, not chosen.** The GLB's own body is five primitives and 1,038 triangles, which
 * `remote-players.test.ts` asserts. It is only drawn when the model has no full skeleton to
 * dress. A dressed avatar (`character/dresser.ts`, `crowd`) is one mesh:
 * **1 draw call and about 2,340 triangles**, 2,880 for the heaviest of 300 strangers.
 *
 * The budgets are 150 draw calls and 350,000 triangles. The resident Mission bake is
 * 18 draw calls and 47,473 triangles across its nine ring-0 tiles (read out of
 * each tile's baked `manifest.json`); the car, the ground plane, the
 * grid and the local player are together under 15 more. Call the baseline 35 draw calls and
 * 50,000 triangles, which leaves **115 draw calls** and **300,000 triangles**.
 *
 *     draw calls:  8 x 1     =      8  of 115 free  (7%)
 *     triangles:   8 x 2,880 = 23,040  of 300,000   (7.7%)
 *     materials:   2 for all of them, one solid and one for whoever is fading
 *
 * The faces share one texture (`character/crowd-paint.ts`), which has 8 cells: raising this
 * past that needs a bigger grid there, or the ninth avatar brings a material of its own. 8 is
 * also the whole instance minus yourself at this goal's stated target of "under ten" players,
 * so in practice nothing is ever hidden.
 * `NET_INSTANCE_CAP` is 30, and the other 21 are culled by distance.
 */
export const MAX_VISIBLE_REMOTE_PLAYERS = 8;

/**
 * Selection hysteresis at the nearest-8 boundary: a challenger must be at least 15%
 * *closer* than the incumbent it would displace, or the incumbent keeps the seat.
 *
 * Without it, two players orbiting the cap boundary swap avatars every frame — each swap
 * is a `release`/`acquire` pair, an animator reset and a name-tag rebuild, and on the F3
 * panel it reads as `draws` oscillating by an avatar's five calls. Compared in squared
 * distance, like the sort, so the constant is the ratio squared.
 */
const HYSTERESIS_DISTANCE_RATIO = 0.85;
const HYSTERESIS_DISTANCE_SQ = HYSTERESIS_DISTANCE_RATIO * HYSTERESIS_DISTANCE_RATIO;

/**
 * Largest step the animator will be advanced by, in seconds.
 *
 * Same reason as `runtime.ts`'s `MAX_STEP_S`: a backgrounded tab resumes with a delta of
 * many seconds, and feeding that to a mixer plays a run cycle forty times in one frame.
 */
const MAX_STEP_S = 0.1;

/**
 * How long a remote player must stay airborne before the held `flying` pose kicks in, ms.
 *
 * A jump's whole arc is ~0.56 s, so 0.4 s lets an ordinary hop keep its gait (with a brief
 * flash of the pose near the apex, which reads fine) while sustained creative flight — or a
 * long fall — visibly stops running in mid-air. Client-side only; the wire carries the raw
 * airborne bit.
 */
const REMOTE_AIRBORNE_HOLD_MS = 400;

/**
 * How long a remote brawler holds the guard stance after their last swing, ms. The same
 * 3 s tail the runtime's `FIGHT_STANCE_TAIL_S` gives the local player, restated because
 * the runtime imports this module and cannot be imported back.
 */
const REMOTE_FIGHT_STANCE_TAIL_MS = 3000;

/** A friend further off than this is a dot on the map, and nothing to animate. */
const FRIEND_DRAWN_M = 320;

/** Moved this far between two frames, somebody has teleported. */
const JUMP_M = 8;

/** Debug player ids start here, well clear of the relay's, which are allocated from 0. */
const SYNTHETIC_ID_BASE = 0xff00;

/** Radius of the first synthetic circle, and the gap between successive ones, in metres. */
const SYNTHETIC_RADIUS_M = 6;
const SYNTHETIC_RADIUS_STEP_M = 2.5;

/**
 * Ground speed of the first synthetic walker and the step between them, in m/s.
 *
 * Chosen to straddle the animator's bands: at these speeds the eight synthetic remotes come
 * out as one idle, several walkers and a couple of runners, so a measurement run exercises
 * the crossfade rather than eight copies of one pose.
 */
const SYNTHETIC_SPEED_MPS = 0.15;
const SYNTHETIC_SPEED_STEP_MPS = 0.5;

/**
 * How far below the camera the synthetic circles sit.
 *
 * A debug approximation, and deliberately so: this module has no terrain query, and the cost
 * this path exists to measure does not depend on `y`. The follow camera rides about this far
 * above the character it is watching, so the ring lands roughly on the pavement.
 */
const SYNTHETIC_CAMERA_DROP_M = 4;

export interface RosterEntry {
  readonly playerId: PlayerId;
  readonly name: string;
  /** From the relay's roster; absent for a client that predates the field. */
  readonly appearance?: AvatarAppearance;
  /** All of what a friend looks like, in a room of friends. */
  readonly look?: PlainLook;
  /** What they are in, or `null` on foot. Left out where the relay looks after the cars. */
  readonly ride?: FriendRide | null;
}

export interface RemotePlayersOptions {
  /** Avatars are added here directly — a skinned mesh has no `SceneBudget` bucket. */
  readonly scene: Scene;
  /**
   * The scene's material registry.
   *
   * Read, never written to: it is how the dissolve knows how much of the 20-material budget
   * is still unspent before it clones anything. See {@link RemotePlayers.update}.
   */
  readonly materials: MaterialRegistry;
  /** Fallback character GLB, for a roster entry with no appearance. */
  readonly characterUrl: string;
  /**
   * Clip-only drunk GLB, fetched once, on the first *drunk* remote player — the same lazy
   * rule the local player's first drink follows, applied to the pool: one fetch ever,
   * merged into every avatar's animator, shared exactly as the base GLB is.
   */
  readonly drunkClipsUrl: string;
  /** Overridable so the tests can supply a rig without a GLB, a fetch or a GPU. */
  readonly load?: (avatarId: AvatarId) => Promise<LoadedCharacter>;
  /** Same override, for the drunk clip set. */
  readonly loadDrunkClips?: () => Promise<ReadonlyMap<ClipName, AnimationClip>>;
  /**
   * The shared-vehicle assembly, when the runtime has one. A remote **driver's** wire
   * transform is published through it — the car's pose is that transform minus the seat
   * offset, so car and driver move as one rigid unit off one interpolated stream — and a
   * remote **passenger** is placed *from* the car it names, never from its own stream:
   * two streams interpolating independently is the swimming this exists to prevent.
   */
  readonly seats?: RemoteSeatAnchors;
  /**
   * Set for a room of friends, where everybody brings their own vehicles and where silence means
   * that somebody is standing still rather than that they are gone.
   */
  readonly rides?: FriendRides;
}

export interface RemotePlayers {
  /** Feed a decoded snapshot in. The first one triggers the character download. */
  push(snapshot: PlayerTransformSnapshot): void;
  /**
   * The instance's membership, from the relay's `roster` message.
   *
   * Also the backstop for a missed `leave`: anyone tracked but absent from the roster is
   * dropped, so a lost control message cannot leave an avatar standing in the street.
   */
  setRoster(entries: readonly RosterEntry[]): void;
  /** A friend has changed clothes, or got into something or out of it. What is left out stays. */
  setPresence(
    playerId: PlayerId,
    presence: { readonly look?: PlainLook; readonly ride?: FriendRide | null },
  ): void;
  /** Drop a player and everything drawing them. Called on `leave`. */
  remove(playerId: PlayerId): void;
  /**
   * Play one swing on a remote avatar, from a `swing` event. Falls back combo → jab when
   * the rig has no `punchCombo`, exactly as the local combat machine does, and arms the
   * same 3 s guard-stance tail. A player with no visible avatar is silently ignored —
   * a punch you cannot see thrown is not worth an avatar you were not drawing.
   */
  playSwing(playerId: PlayerId, clip: SwingClip): void;
  /**
   * Play a combat reaction on a remote avatar, from a server `damage` or `death` fact —
   * the same one-shot path swings ride. `death` clamps and holds, so the avatar stays
   * down until {@link respawnAt} releases it. A player with no visible avatar is silently
   * ignored, exactly as {@link playSwing}: past the pool cap the bar and the kill feed
   * carry the story, not a body nobody was drawing.
   */
  playReaction(playerId: PlayerId, clip: 'ribHit' | 'death'): void;
  /**
   * Stand a dead avatar up at its respawn spot, from a server `respawn` fact: the held
   * death pose is released and the interpolation buffer snapped via forget-and-repush, so
   * nobody watches a corpse slide across the Mission to its spawn point. Height is kept
   * from the last snapshot — the fact's `y` is advisory and the player's own next
   * snapshot corrects it within a tick.
   */
  respawnAt(playerId: PlayerId, x: number, z: number): void;
  /**
   * Friends' cars, on to where they are at `nowMs`. Before the camera, for whoever rides in one;
   * {@link update} does it otherwise.
   */
  moveRides(nowMs: number, deltaS: number): void;
  /** Interpolate, animate and cull. `nowMs` is the relay clock. */
  update(nowMs: number, cameraPosition: LocalPosition): void;
  /** Where each *visible* avatar is, for the shell's name tags. Reused between frames. */
  positions(): ReadonlyMap<PlayerId, LocalPosition>;
  /** Where everybody is, seen or not, for the map. Reused between frames. */
  whereabouts(): ReadonlyMap<PlayerId, LocalPosition>;
  /** Names from the last {@link setRoster}, so a name tag has something to print. */
  names(): ReadonlyMap<PlayerId, string>;
  /**
   * The scene node drawing a player, or null while they are not visible. What the voice
   * layer hangs a `PositionalAudio` off, so a voice comes from where its owner stands.
   */
  avatarRoot(playerId: PlayerId): Object3D | null;
  /**
   * Feed a decoded remote expression frame in. Smoothed at render rate and applied as a
   * head-pose on that player's avatar — the shipped characters carry no facial morph
   * targets, so the head is the part of a face this rig can actually move.
   */
  setExpression(playerId: PlayerId, values: ExpressionValues): void;
  /**
   * Spawn `count` synthetic remotes on scripted circles around the camera, or 0 for none.
   *
   * The measurement harness for Step 9 of `goals/multiplayer/README.md`: it drives the real
   * pool — real clones, real mixers, real draw calls — with fabricated snapshots, so the F3
   * overlay reads the true cost of N remote players without a relay to connect to.
   */
  setSynthetic(count: number): void;
  readonly synthetic: number;
  dispose(): void;
}

/** Triangles and draw calls one avatar submits per frame. */
export interface RemoteAvatarCost {
  readonly triangles: number;
  readonly drawCalls: number;
}

/**
 * The per-avatar cost, predicted from geometry the way `SceneBudget` predicts everything
 * else — {@link triangleCount} is that module's own function, used here on a subtree it
 * cannot be asked to adopt.
 *
 * One draw call per renderable, because nothing merges or instances a skinned mesh: five
 * primitives on one body is five calls.
 */
export function remoteAvatarCost(root: Object3D): RemoteAvatarCost {
  let triangles = 0;
  let drawCalls = 0;
  root.traverse((node) => {
    // A dressed avatar keeps the GLB's own mesh, hidden, and hidden costs nothing.
    if (!(node instanceof Mesh) || !node.visible) {
      return;
    }
    triangles += triangleCount(node.geometry);
    drawCalls += 1;
  });
  return { triangles, drawCalls };
}

interface Avatar {
  readonly avatarId: AvatarId;
  readonly root: Object3D;
  readonly animator: Animator;
  readonly meshes: readonly Mesh[];
  /** Where this avatar was drawn this frame — the wire transform, or the seat it is
   * anchored to. Owned by the avatar and reused, so `positions()` never aliases a
   * scratch object across players. */
  readonly drawn: { x: number; y: number; z: number };
  /** The base materials, shared with every other clone of this base. */
  readonly shared: readonly (Material | Material[])[];
  /** Its face, hair and clothes. Null for a rig the dresser does not know, which is tinted. */
  readonly dressed: DressedCharacter | null;
  /** Down, and staying down until the server says otherwise. */
  dead: boolean;
  /** The head bone, for the expression head-pose. Null if the rig lacks one. */
  readonly head: Object3D | null;
  /**
   * What each mesh draws with when nothing is fading — the tinted set when this player
   * has one, otherwise {@link shared}. The dissolve restores to this, not to `shared`,
   * or a fade would wash a custom paint job off.
   */
  resting: readonly (Material | Material[])[];
  /** The tint-cache key this avatar is currently wearing, for ref-counting. */
  tintKey: string | null;
  /** The whole look they are in, for a friend who sent one. */
  worn: PlainLook | null;
  /** Per-avatar clones, alive only while this avatar is mid-dissolve. */
  fading: Material[] | null;
  playerId: PlayerId | null;
  /** Previous interpolated position, for the frame's ground speed. */
  lastX: number;
  lastZ: number;
  hasLast: boolean;
  /** The clip the locomotion layer is pinned to, or `null` when speed drives the gait. */
  held: ClipName | null;
  /** When the current airborne stretch began, relay clock, or `null` on the ground. */
  airborneSinceMs: number | null;
  /** When the last remote swing played, relay clock. Drives the guard-stance tail. */
  lastSwingAtMs: number | null;
  /** Smoothed expression state, approached toward `expressionTarget` each frame. */
  expression: ExpressionValues | null;
}

/** One cached tinted material set, shared by every player wearing the same appearance. */
interface TintSet {
  readonly bySource: ReadonlyMap<Material, Material>;
  refs: number;
}

/** How far the head turns at full look deflection, in radians. ~30° yaw, ~17° pitch. */
const HEAD_YAW_RAD = 0.5;
const HEAD_PITCH_RAD = 0.3;

/** Above this a tracked expression is meant, and below it a face is just being a face. */
const EXPRESSION_ONSET = 0.45;
/** Re-armed every frame it holds, so this is only how long it takes to let go. */
const TRACKED_FACE_S = 0.25;
const SWING_FACE_S = 0.6;
const HURT_FACE_S = 0.8;

/** The drawn face nearest to a tracked one. */
function trackedExpression(values: ExpressionValues): Expression | null {
  if (values.happy > EXPRESSION_ONSET) return 'happy';
  if (values.angry > EXPRESSION_ONSET) return 'angry';
  if (values.surprised > EXPRESSION_ONSET) return 'talking';
  return null;
}

/** Their own four colours, on a face and a wardrobe that follow from who they are. */
function remoteLook(
  playerId: PlayerId,
  appearance: AvatarAppearance,
  look: PlainLook | null,
): CharacterLook {
  if (look !== null) return lookFromPlain(look);
  return lookFromAppearance(appearance, strangerLook(playerId));
}

const NO_PICTURES = (): null => null;

function materialsOf(source: Material | Material[]): Material[] {
  return Array.isArray(source) ? source : [source];
}

export function createRemotePlayers(options: RemotePlayersOptions): RemotePlayers {
  const { scene, materials, characterUrl, drunkClipsUrl } = options;
  const load =
    options.load ??
    ((avatarId: AvatarId) =>
      loadCharacter({
        url: AVATAR_CHARACTER_URLS[avatarId] ?? characterUrl,
        label: `remote player (${avatarId})`,
      }));
  const loadDrunk =
    options.loadDrunkClips ??
    (() => loadClipSet({ url: drunkClipsUrl, label: 'remote drunk clips' }));

  const { rides } = options;
  const buffer = createInterpolationBuffer({ restful: rides !== undefined });
  /** Latest snapshot per tracked player. Kept for `state`, which the wire carries and the
   * interpolation buffer does not return. */
  const latest = new Map<PlayerId, PlayerTransformSnapshot>();
  const roster = new Map<PlayerId, string>();
  const appearances = new Map<PlayerId, AvatarAppearance>();
  const looks = new Map<PlayerId, PlainLook>();
  const visiblePositions = new Map<PlayerId, LocalPosition>();
  const everywhere = new Map<PlayerId, { x: number; y: number; z: number }>();
  /** Latest wire expression per player, approached by the avatar's smoothed state. */
  const expressionTargets = new Map<PlayerId, ExpressionValues>();

  const pool: Avatar[] = [];
  const byPlayer = new Map<PlayerId, Avatar>();
  /** Clones made for the dissolve. Counted so the material budget stays honest. */
  let fadingMaterialCount = 0;
  /** Tinted sets by appearance key, shared between players wearing the same colours. */
  const tintSets = new Map<string, TintSet>();
  let tintedMaterialCount = 0;
  /** The dressed avatars' faces. Each pooled body keeps its cell until it is destroyed. */
  const paint = createCrowdPaint();

  /** One loaded GLB per base the roster actually wears. Two entries at most. */
  const sources = new Map<AvatarId, LoadedCharacter>();
  const loading = new Map<AvatarId, Promise<void>>();
  /** The drunk clip set once fetched, merged into every avatar present and future. */
  let drunkClips: ReadonlyMap<ClipName, AnimationClip> | null = null;
  let drunkLoading: Promise<void> | null = null;
  let disposed = false;
  let lastNowMs: number | null = null;
  let synthetic = 0;

  /** Sorted each frame. Reused so a 60 Hz loop does not allocate an array per frame. */
  const candidates: {
    playerId: PlayerId;
    distanceSq: number;
    transform: InterpolatedTransform;
  }[] = [];
  /** Scratch for the over-cap selection below — reused for the same no-garbage reason. */
  const seated: typeof candidates = [];
  const challengers: typeof candidates = [];

  function beginLoad(avatarId: AvatarId): void {
    if (loading.has(avatarId)) {
      return;
    }
    loading.set(
      avatarId,
      load(avatarId)
        .then((loaded) => {
          // A `dispose()` that landed while the GLB was in flight owns the result now.
          if (disposed) {
            disposeCharacter(loaded);
            return;
          }
          sources.set(avatarId, loaded);
        })
        .catch((error: unknown) => {
          // No character is a session with invisible neighbours, not a session that stops.
          console.warn('[upstart] remote player character failed to load:', error);
        }),
    );
  }

  function appearanceOf(playerId: PlayerId): AvatarAppearance {
    return appearances.get(playerId) ?? DEFAULT_AVATAR_APPEARANCE;
  }

  /**
   * The tinted material set for an appearance, cached so two players in the same colours
   * share one set. Returns null when the 20-material budget cannot afford a new set —
   * then the player wears the base colours, which is a worse look and a better citizen.
   */
  function acquireTintSet(source: LoadedCharacter, appearance: AvatarAppearance): TintSet | null {
    const key = appearanceKey(appearance);
    const existing = tintSets.get(key);
    if (existing !== undefined) {
      existing.refs += 1;
      return existing;
    }
    const slots = collectMaterialSlots(source.root);
    if (
      materials.size +
        paint.materialCount +
        fadingMaterialCount +
        tintedMaterialCount +
        slots.length >
      MAX_UNIQUE_MATERIALS
    ) {
      return null;
    }
    // `applyAppearance` clones and recolours in place, so it runs against a throwaway
    // mapping: clone per slot here instead, keyed by the shared source material.
    const bySource = new Map<Material, Material>();
    slots.forEach((material, index) => {
      const clone = material.clone();
      const tint = appearance.tints[index] ?? null;
      if (tint !== null && 'color' in clone) {
        (clone as unknown as { color: { set(value: string): void } }).color.set(tint);
      }
      bySource.set(material, clone);
    });
    const created: TintSet = { bySource, refs: 1 };
    tintSets.set(key, created);
    tintedMaterialCount += bySource.size;
    return created;
  }

  function releaseTintSet(key: string): void {
    const set = tintSets.get(key);
    if (set === undefined) return;
    set.refs -= 1;
    if (set.refs > 0) return;
    for (const material of set.bySource.values()) material.dispose();
    tintedMaterialCount -= set.bySource.size;
    tintSets.delete(key);
  }

  /** Dress an avatar in a player's colours, or back in the base set for no tints. */
  function dress(avatar: Avatar, source: LoadedCharacter, appearance: AvatarAppearance): void {
    const key = isUntinted(appearance) ? null : appearanceKey(appearance);
    avatar.worn = avatar.playerId === null ? null : (looks.get(avatar.playerId) ?? null);
    if (avatar.dressed !== null) {
      avatar.tintKey = key;
      if (avatar.playerId !== null) {
        avatar.dressed.apply(remoteLook(avatar.playerId, appearance, avatar.worn));
      }
      return;
    }
    if (key === avatar.tintKey) return;
    if (avatar.tintKey !== null) releaseTintSet(avatar.tintKey);
    avatar.tintKey = null;
    avatar.resting = avatar.shared;

    if (key !== null) {
      const set = acquireTintSet(source, appearance);
      if (set !== null) {
        avatar.tintKey = key;
        avatar.resting = avatar.meshes.map((mesh, index) => {
          const base = avatar.shared[index];
          if (base === undefined) return mesh.material;
          return Array.isArray(base)
            ? base.map((material) => set.bySource.get(material) ?? material)
            : (set.bySource.get(base) ?? base);
        });
      }
    }
    // Mid-dissolve the fade clones own the meshes; `stopFading` restores `resting` later.
    if (avatar.fading === null) {
      avatar.meshes.forEach((mesh, index) => {
        const dressMaterial = avatar.resting[index];
        if (dressMaterial !== undefined) mesh.material = dressMaterial;
      });
    }
  }

  /** One fetch, ever — the first drunk snapshot triggers it, and every avatar shares it. */
  function beginDrunkLoad(): void {
    if (drunkLoading !== null) {
      return;
    }
    drunkLoading = loadDrunk()
      .then((clips) => {
        if (disposed) {
          return;
        }
        drunkClips = clips;
        for (const avatar of pool) {
          avatar.animator.addClips(clips);
        }
      })
      .catch((error: unknown) => {
        // Without the set, `setDrunk` degrades to the sober gait — impaired-looking is
        // better than invisible, and better than a session that stops.
        console.warn('[upstart] remote drunk clips failed to load:', error);
      });
  }

  function disposeCharacter(loaded: LoadedCharacter): void {
    loaded.root.traverse((node) => {
      if (!(node instanceof Mesh)) {
        return;
      }
      node.geometry.dispose();
      for (const material of materialsOf(node.material)) {
        material.dispose();
      }
    });
  }

  function createAvatar(avatarId: AvatarId, source: LoadedCharacter, look: CharacterLook): Avatar {
    // Independent skeletons, shared geometry and shared materials — which is the whole
    // reason this is `SkeletonUtils.clone` and not `Object3D.clone`.
    const root = cloneSkeleton(source.root);
    const meshes: Mesh[] = [];
    root.traverse((node) => {
      if (node instanceof Mesh) {
        // The budget is exactly one realtime shadow caster and the local player is it.
        // Eight remote avatars casting shadows is eight more passes over the same rig.
        node.castShadow = false;
        meshes.push(node);
      }
    });
    root.visible = false;
    scene.add(root);
    const shared = meshes.map((mesh) => mesh.material);
    const worn = dressCharacter({ root }, look, NO_PICTURES, { crowd: true, paint });
    const dressed = worn.triangles > 0 ? worn : null;
    const animator = createAnimator(root, source.clips);
    // A pool that already fetched the drunk set hands it to late-created avatars too.
    if (drunkClips !== null) {
      animator.addClips(drunkClips);
    }
    return {
      avatarId,
      root,
      animator,
      meshes,
      drawn: { x: 0, y: 0, z: 0 },
      shared,
      dressed,
      dead: false,
      head: root.getObjectByName('mixamorig:Head') ?? null,
      resting: shared,
      tintKey: null,
      worn: null,
      fading: null,
      playerId: null,
      lastX: 0,
      lastZ: 0,
      hasLast: false,
      held: null,
      airborneSinceMs: null,
      lastSwingAtMs: null,
      expression: null,
    };
  }

  /** Puts the avatar back on its resting materials — tinted if dressed, shared if not. */
  function stopFading(avatar: Avatar): void {
    if (avatar.fading === null) {
      return;
    }
    for (const material of avatar.fading) {
      material.dispose();
    }
    fadingMaterialCount -= avatar.fading.length;
    avatar.fading = null;
    avatar.meshes.forEach((mesh, index) => {
      const original = avatar.resting[index];
      if (original !== undefined) {
        mesh.material = original;
      }
    });
  }

  /**
   * Dissolve, without vandalising the shared materials.
   *
   * Writing `opacity` on the material the clones share would fade every remote player at
   * once, so a dissolving avatar gets its own clones — but only while it is dissolving,
   * which is the last ~250 ms of a player who has stopped sending. Steady state is zero
   * extra materials, which is why the 20-material budget is not spent on a state nobody is
   * usually in. If the registry has already spent the budget the avatar is hidden outright:
   * a hard cut is a worse dissolve and a better citizen than a shared material nobody owns.
   */
  function applyFade(avatar: Avatar, fade: number): boolean {
    if (avatar.dressed !== null) {
      // Carried by its own geometry, so there is nobody else to fade by mistake.
      avatar.dressed.setOpacity(Math.min(1, Math.max(0, fade)));
      return fade > 0;
    }
    if (fade >= 1) {
      stopFading(avatar);
      return true;
    }
    if (fade <= 0) {
      // Nothing to see, so nothing to spend a material on either.
      stopFading(avatar);
      return false;
    }
    if (avatar.fading === null) {
      const needed = avatar.meshes.reduce(
        (total, mesh) => total + materialsOf(mesh.material).length,
        0,
      );
      if (
        materials.size + paint.materialCount + fadingMaterialCount + needed >
        MAX_UNIQUE_MATERIALS
      ) {
        return false;
      }
      const clones: Material[] = [];
      avatar.meshes.forEach((mesh) => {
        const cloned = materialsOf(mesh.material).map((material) => {
          const copy = material.clone();
          copy.transparent = true;
          return copy;
        });
        clones.push(...cloned);
        const only = cloned.length === 1 ? cloned[0] : undefined;
        mesh.material = only ?? cloned;
      });
      avatar.fading = clones;
      fadingMaterialCount += clones.length;
    }
    for (const material of avatar.fading) {
      material.opacity = fade;
    }
    return true;
  }

  function release(avatar: Avatar): void {
    if (avatar.playerId !== null) {
      byPlayer.delete(avatar.playerId);
      rides?.release(avatar.playerId);
    }
    stopFading(avatar);
    if (avatar.tintKey !== null) {
      releaseTintSet(avatar.tintKey);
      avatar.tintKey = null;
      avatar.resting = avatar.shared;
      avatar.meshes.forEach((mesh, index) => {
        const base = avatar.shared[index];
        if (base !== undefined) mesh.material = base;
      });
    }
    avatar.playerId = null;
    avatar.dead = false;
    avatar.hasLast = false;
    avatar.expression = null;
    avatar.root.visible = false;
    avatar.airborneSinceMs = null;
    avatar.lastSwingAtMs = null;
    if (avatar.held !== null) {
      avatar.animator.hold(null);
      avatar.held = null;
    }
    // A recycled avatar must not hand its predecessor's stance, stagger — or held death
    // pose — to the next occupant; their own snapshots re-apply theirs on the first update.
    avatar.animator.release();
    if (avatar.animator.fighting) {
      avatar.animator.setFighting(false);
    }
    if (avatar.animator.drunk) {
      avatar.animator.setDrunk(false);
    }
  }

  /** Fully destroys a pooled clone — for repurposing a slot onto a different base body. */
  function destroy(avatar: Avatar): void {
    release(avatar);
    avatar.animator.dispose();
    avatar.dressed?.dispose();
    avatar.root.traverse((node) => {
      if (node instanceof SkinnedMesh) {
        node.skeleton.dispose();
      }
    });
    scene.remove(avatar.root);
    const index = pool.indexOf(avatar);
    if (index >= 0) pool.splice(index, 1);
  }

  function acquire(playerId: PlayerId, appearance: AvatarAppearance): Avatar | null {
    const source = sources.get(appearance.avatarId);
    if (source === undefined) {
      beginLoad(appearance.avatarId);
      return null;
    }
    // A free clone of the right base is reused; a free clone of the wrong base makes way.
    // The pool cap counts bodies, whatever they are wearing.
    let free = pool.find(
      (avatar) => avatar.playerId === null && avatar.avatarId === appearance.avatarId,
    );
    if (free === undefined) {
      const wrongBase = pool.find((avatar) => avatar.playerId === null);
      if (pool.length >= MAX_VISIBLE_REMOTE_PLAYERS) {
        if (wrongBase === undefined) return null;
        destroy(wrongBase);
      }
      const look = looks.get(playerId) ?? null;
      free = createAvatar(appearance.avatarId, source, remoteLook(playerId, appearance, look));
      pool.push(free);
    }
    free.playerId = playerId;
    byPlayer.set(playerId, free);
    dress(free, source, appearance);
    return free;
  }

  function drop(playerId: PlayerId): void {
    buffer.forget(playerId);
    latest.delete(playerId);
    roster.delete(playerId);
    appearances.delete(playerId);
    looks.delete(playerId);
    everywhere.delete(playerId);
    drives.delete(playerId);
    rides?.forget(playerId);
    expressionTargets.delete(playerId);
    const avatar = byPlayer.get(playerId);
    if (avatar !== undefined) {
      release(avatar);
    }
  }

  /** Fabricated snapshots for the `/remotes` measurement path. */
  function pushSynthetic(nowMs: number, centre: LocalPosition): void {
    const y = centre.y - SYNTHETIC_CAMERA_DROP_M;
    for (let index = 0; index < synthetic; index += 1) {
      const radiusM = SYNTHETIC_RADIUS_M + index * SYNTHETIC_RADIUS_STEP_M;
      const speedMps = SYNTHETIC_SPEED_MPS + index * SYNTHETIC_SPEED_STEP_MPS;
      const angleRad = ((nowMs / 1000) * speedMps) / radiusM;
      const cos = Math.cos(angleRad);
      const sin = Math.sin(angleRad);
      // Tangent to the circle, which is also where the avatar faces.
      const vx = -sin * speedMps;
      const vz = cos * speedMps;
      const yawRad = Math.atan2(vx, vz);
      push({
        schemaVersion: NET_SCHEMA_VERSION,
        playerId: SYNTHETIC_ID_BASE + index,
        position: { x: centre.x + cos * radiusM, y, z: centre.z + sin * radiusM },
        rotation: { x: 0, y: Math.sin(yawRad / 2), z: 0, w: Math.cos(yawRad / 2) },
        velocity: { x: vx, y: 0, z: vz },
        state: 'walking',
        drunk: false,
        airborne: false,
        vehicleId: null,
        serverTimeMs: nowMs,
      });
    }
  }

  /**
   * When somebody got in, and when they were last sitting. The body on screen is behind the wire
   * by the interpolation delay, and a door that opened by the wire's clock would drag the car to
   * wherever they are still walking.
   */
  const drives = new Map<PlayerId, { sinceMs: number; lastMs: number }>();

  function isDrivingAt(playerId: PlayerId, nowMs: number): boolean {
    const drive = drives.get(playerId);
    if (drive === undefined) return false;
    const shownMs = nowMs - NET_INTERPOLATION_DELAY_MS;
    if (latest.get(playerId)?.state === 'driving') return shownMs >= drive.sinceMs;
    return shownMs >= drive.sinceMs && shownMs < drive.lastMs;
  }

  function push(snapshot: PlayerTransformSnapshot): void {
    if (rides !== undefined && snapshot.state === 'driving') {
      const { playerId, serverTimeMs } = snapshot;
      const isNew = latest.get(playerId)?.state !== 'driving';
      const sinceMs = isNew ? serverTimeMs : (drives.get(playerId)?.sinceMs ?? serverTimeMs);
      drives.set(playerId, { sinceMs, lastMs: serverTimeMs });
    }
    latest.set(snapshot.playerId, snapshot);
    buffer.push(snapshot);
    beginLoad(appearanceOf(snapshot.playerId).avatarId);
  }

  /** When the cars were last moved, which whoever rides in one needs before anything is drawn. */
  let ridesAtMs: number | null = null;

  function moveRides(nowMs: number, deltaS: number): void {
    if (rides === undefined) return;
    ridesAtMs = nowMs;
    // Friends too far off to be seen still leave their car somewhere.
    for (const [playerId, { velocity }] of latest) {
      if (!isDrivingAt(playerId, nowMs)) continue;
      const transform = buffer.sample(playerId, nowMs);
      if (transform === null) continue;
      rides.follow(playerId, transform.position, transform.rotation, deltaS, velocity);
    }
    rides.roll(deltaS);
  }

  /** In a shared car they are where their seat is, whatever their own stream last said. */
  function sampleOf(playerId: PlayerId, nowMs: number): InterpolatedTransform | null {
    const seat = rides?.placeOf(playerId) ?? null;
    if (seat === null) return buffer.sample(playerId, nowMs);
    const { x, y, z } = seat.position;
    const { x: qx, y: qy, z: qz, w } = seat.rotation;
    return { position: { x, y, z }, rotation: { x: qx, y: qy, z: qz, w }, fade: 1 };
  }

  const setPresence: RemotePlayers['setPresence'] = (playerId, { look, ride }) => {
    if (look !== undefined) looks.set(playerId, look);
    if (ride !== undefined) rides?.setRide(playerId, ride);
  };

  return {
    push,

    setRoster(entries: readonly RosterEntry[]): void {
      const present = new Set(entries.map((entry) => entry.playerId));
      roster.clear();
      for (const entry of entries) {
        roster.set(entry.playerId, entry.name);
        if (entry.appearance !== undefined) {
          appearances.set(entry.playerId, entry.appearance);
        }
        setPresence(entry.playerId, entry);
      }
      for (const playerId of [...latest.keys()]) {
        // Synthetic remotes are ours, not the relay's, and no roster describes them.
        if (!present.has(playerId) && playerId < SYNTHETIC_ID_BASE) {
          drop(playerId);
        }
      }
    },

    setPresence,

    remove: drop,

    playSwing(playerId: PlayerId, clip: SwingClip): void {
      const avatar = byPlayer.get(playerId);
      if (avatar === undefined) {
        return;
      }
      // The combo falls back to the jab rather than to silence, exactly as
      // `createCombat.begin` does for packs exported without a `punchCombo`.
      const resolved: SwingClip =
        clip === 'punchCombo' && !avatar.animator.available.has('punchCombo') ? 'punch' : clip;
      avatar.animator.play(resolved);
      avatar.dressed?.setExpression('angry', SWING_FACE_S);
      // `lastNowMs` is the relay clock the update loop runs on; an avatar exists, so at
      // least one update has run and the clock is set.
      avatar.lastSwingAtMs = lastNowMs;
    },

    playReaction(playerId: PlayerId, clip: 'ribHit' | 'death'): void {
      const avatar = byPlayer.get(playerId);
      if (avatar === undefined) {
        return;
      }
      avatar.animator.play(clip);
      if (clip === 'death') avatar.dead = true;
      else avatar.dressed?.setExpression('hurt', HURT_FACE_S);
    },

    respawnAt(playerId: PlayerId, x: number, z: number): void {
      const avatar = byPlayer.get(playerId);
      if (avatar !== undefined) {
        avatar.animator.release();
        avatar.dead = false;
      }
      const snapshot = latest.get(playerId);
      buffer.forget(playerId);
      if (snapshot === undefined) {
        return;
      }
      // The repush: one fabricated snapshot at the spawn spot, on the same relay clock the
      // buffer runs on, so the avatar stands *there* now instead of lerping from the corpse.
      push({
        ...snapshot,
        position: { x, y: snapshot.position.y, z },
        velocity: { x: 0, y: 0, z: 0 },
        serverTimeMs: lastNowMs ?? Date.now(),
      });
    },

    positions(): ReadonlyMap<PlayerId, LocalPosition> {
      return visiblePositions;
    },

    whereabouts(): ReadonlyMap<PlayerId, LocalPosition> {
      return everywhere;
    },

    names(): ReadonlyMap<PlayerId, string> {
      return roster;
    },

    avatarRoot(playerId: PlayerId): Object3D | null {
      return byPlayer.get(playerId)?.root ?? null;
    },

    setExpression(playerId: PlayerId, values: ExpressionValues): void {
      expressionTargets.set(playerId, values);
    },

    setSynthetic(count: number): void {
      const next = Math.max(0, Math.min(Math.floor(count), MAX_VISIBLE_REMOTE_PLAYERS));
      for (let index = next; index < synthetic; index += 1) {
        drop(SYNTHETIC_ID_BASE + index);
      }
      synthetic = next;
    },

    get synthetic(): number {
      return synthetic;
    },

    moveRides,

    update(nowMs: number, cameraPosition: LocalPosition): void {
      const deltaS =
        lastNowMs === null ? 0 : Math.max(0, Math.min((nowMs - lastNowMs) / 1000, MAX_STEP_S));
      lastNowMs = nowMs;

      if (synthetic > 0) {
        pushSynthetic(nowMs, cameraPosition);
      }

      visiblePositions.clear();
      if (sources.size === 0 && rides === undefined) {
        return;
      }

      // Nearest first, because the ones you can see are the ones worth spending draw calls
      // on. Distance is squared throughout — the ordering is the same and the square root is
      // not free at 30 candidates a frame.
      candidates.length = 0;
      if (ridesAtMs !== nowMs) moveRides(nowMs, deltaS);
      for (const playerId of latest.keys()) {
        const transform = sampleOf(playerId, nowMs);
        if (transform === null) {
          continue;
        }
        const dx = transform.position.x - cameraPosition.x;
        const dy = transform.position.y - cameraPosition.y;
        const dz = transform.position.z - cameraPosition.z;
        const distanceSq = dx * dx + dy * dy + dz * dz;
        if (rides !== undefined) {
          const { x, y, z } = transform.position;
          const at = everywhere.get(playerId);
          if (at === undefined) everywhere.set(playerId, { x, y, z });
          else [at.x, at.y, at.z] = [x, y, z];
          if (distanceSq > FRIEND_DRAWN_M * FRIEND_DRAWN_M) continue;
        }
        candidates.push({ playerId, distanceSq, transform });
      }
      rides?.update(cameraPosition);
      candidates.sort((a, b) => a.distanceSq - b.distanceSq);
      if (candidates.length > MAX_VISIBLE_REMOTE_PLAYERS) {
        // The boundary, with hysteresis: players already holding an avatar keep it unless
        // a challenger beats the farthest of them by the 15% margin. Both lists inherit
        // the sort, so the nearest unseated challengers fill any free seats first, and
        // once the nearest remaining challenger cannot displace, none of the rest can.
        seated.length = 0;
        challengers.length = 0;
        for (const candidate of candidates) {
          (byPlayer.has(candidate.playerId) ? seated : challengers).push(candidate);
        }
        let next = 0;
        while (seated.length < MAX_VISIBLE_REMOTE_PLAYERS && next < challengers.length) {
          const filler = challengers[next];
          if (filler !== undefined) seated.push(filler);
          next += 1;
        }
        while (next < challengers.length) {
          let worst = 0;
          for (let index = 1; index < seated.length; index += 1) {
            const held = seated[index];
            const farthest = seated[worst];
            if (
              held !== undefined &&
              farthest !== undefined &&
              held.distanceSq > farthest.distanceSq
            ) {
              worst = index;
            }
          }
          const challenger = challengers[next];
          const incumbent = seated[worst];
          if (
            challenger === undefined ||
            incumbent === undefined ||
            challenger.distanceSq >= incumbent.distanceSq * HYSTERESIS_DISTANCE_SQ
          ) {
            break;
          }
          seated[worst] = challenger;
          next += 1;
        }
        candidates.length = 0;
        candidates.push(...seated);
      }

      const visible = new Set(candidates.map((candidate) => candidate.playerId));
      for (const avatar of pool) {
        if (avatar.playerId !== null && !visible.has(avatar.playerId)) {
          release(avatar);
        }
      }

      const place = (playerId: PlayerId, transform: InterpolatedTransform): void => {
        const snapshot = latest.get(playerId);
        if (snapshot === undefined) {
          return;
        }
        const appearance = appearanceOf(playerId);
        let avatar = byPlayer.get(playerId) ?? null;
        // A roster update can change what a tracked player wears; the wrong base body is
        // released and re-acquired, a wrong tint set is just re-dressed.
        if (avatar !== null && avatar.avatarId !== appearance.avatarId) {
          release(avatar);
          avatar = null;
        }
        avatar ??= acquire(playerId, appearance);
        if (avatar === null) {
          return;
        }
        const wornKey = isUntinted(appearance) ? null : appearanceKey(appearance);
        if (avatar.tintKey !== wornKey || avatar.worn !== (looks.get(playerId) ?? null)) {
          const wornSource = sources.get(appearance.avatarId);
          if (wornSource !== undefined) dress(avatar, wornSource, appearance);
        }

        const { position, rotation } = transform;

        // The wire transform of a seated player is authored by the sender as their in-car
        // pose — `localSnapshot` reports the seat, not the street. A **driver's** seat
        // pose is also the car's: it is published to the vehicle assembly, which moves
        // the car mesh to this exact sample, so body, wheels and driver are one rigid
        // unit off one interpolated stream. A **passenger** is the one avatar not drawn
        // from its own stream: it is anchored to the car it names, because the car is
        // already the driver's stream and a second interpolation would swim against it.
        let drawnX = position.x;
        let drawnY = position.y;
        let drawnZ = position.z;
        let anchored = false;
        const anchors = options.seats;
        if (anchors !== undefined && snapshot.vehicleId !== null) {
          if (snapshot.state === 'driving') {
            // Pure yaw by construction: a seated sender writes rotation.set(0, θ, 0),
            // and a slerp between two pure-yaw quaternions stays on that axis.
            const yawRad = 2 * Math.atan2(rotation.y, rotation.w);
            anchors.driveFromSeat(snapshot.vehicleId, position.x, position.y, position.z, yawRad);
          } else if (snapshot.state === 'passenger') {
            const seat = anchors.seatWorld(snapshot.vehicleId, 'passenger');
            if (seat !== null) {
              drawnX = seat.x;
              drawnY = seat.y;
              drawnZ = seat.z;
              avatar.root.quaternion.set(
                0,
                Math.sin(seat.yawRad / 2),
                0,
                Math.cos(seat.yawRad / 2),
              );
              anchored = true;
            }
          }
        }

        // Ground speed off the *interpolated* path rather than off the wire's velocity, so
        // the gait matches the motion actually on screen — including during extrapolation,
        // where the avatar keeps moving after the packets stop.
        const movedM = avatar.hasLast
          ? Math.hypot(drawnX - avatar.lastX, drawnZ - avatar.lastZ)
          : 0;
        // Farther than anybody goes in a frame is a teleport, and not a very fast run.
        const speedMps = deltaS > 0 && movedM < JUMP_M ? movedM / deltaS : 0;
        avatar.lastX = drawnX;
        avatar.lastZ = drawnZ;
        avatar.hasLast = true;

        avatar.root.position.set(drawnX, drawnY, drawnZ);
        if (!anchored) {
          avatar.root.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
        }

        // The stagger. `setDrunk` re-resolves the whole gait table, so the drunk idle,
        // shuffle and run thresholds all come along; until the (lazily shared) drunk clip
        // set arrives it degrades to the sober clips rather than sticking.
        if (snapshot.drunk && drunkClips === null) {
          beginDrunkLoad();
        }
        if (snapshot.drunk !== avatar.animator.drunk) {
          avatar.animator.setDrunk(snapshot.drunk);
        }

        // The guard stance between remote punches, on the same 3 s tail as the local one.
        const fighting =
          avatar.lastSwingAtMs !== null &&
          nowMs - avatar.lastSwingAtMs < REMOTE_FIGHT_STANCE_TAIL_MS;
        if (fighting !== avatar.animator.fighting) {
          avatar.animator.setFighting(fighting);
        }

        // `driving`, `passenger` and sustained flight are poses the wire's ground speed
        // cannot describe — a passenger at 20 m/s is sitting still — so they pin the clip,
        // exactly as the local runtime does. Airborne is debounced so a jump arc keeps its
        // gait instead of flashing the superman pose.
        const isDriving =
          rides !== undefined && (rides.placeOf(playerId) !== null || isDrivingAt(playerId, nowMs));
        const seated =
          rides !== undefined && snapshot.state !== 'passenger'
            ? isDriving
            : snapshot.state !== 'walking';
        if (seated || !snapshot.airborne) {
          avatar.airborneSinceMs = null;
        } else if (avatar.airborneSinceMs === null) {
          avatar.airborneSinceMs = nowMs;
        }
        const soaring =
          avatar.airborneSinceMs !== null &&
          nowMs - avatar.airborneSinceMs >= REMOTE_AIRBORNE_HOLD_MS;
        // The pack has no separate passenger clip; the same seated pose is right for both.
        const held: ClipName | null = seated ? 'driving' : soaring ? 'flying' : null;
        if (held !== avatar.held) {
          // A rig without the clip (the female pack has no `flying`) refuses the hold, and
          // the right degradation is speed-driven gait, not whatever was pinned before.
          avatar.held = held !== null && avatar.animator.hold(held) ? held : null;
          if (avatar.held === null) {
            avatar.animator.hold(null);
          }
        }
        // The same `createAnimator` the local player runs on, so the walk/run thresholds are
        // one implementation rather than two that can drift apart.
        avatar.animator.update(deltaS, avatar.held !== null ? 0 : speedMps);
        if (isDriving) rides?.hold(playerId, avatar.root);
        else rides?.release(playerId);

        // The expression head-pose, after the animator so the offset survives the mixer's
        // write. Multiplied fresh each frame — the mixer resets the bone, so nothing
        // accumulates. Beyond the label distance the wire stops feeding this anyway.
        const target = expressionTargets.get(playerId);
        if (target !== undefined) {
          avatar.expression = smoothExpression(avatar.expression ?? target, target, deltaS);
        }
        if (avatar.dressed !== null) {
          const { dressed, expression } = avatar;
          dressed.setExpression(avatar.dead ? 'dead' : snapshot.drunk ? 'drunk' : 'neutral');
          const tracked = expression === null ? null : trackedExpression(expression);
          if (tracked !== null) dressed.setExpression(tracked, TRACKED_FACE_S);
          dressed.update(
            deltaS,
            (expression?.lookX ?? 0) * HEAD_YAW_RAD,
            -(expression?.lookY ?? 0) * HEAD_PITCH_RAD,
          );
        } else if (avatar.expression !== null && avatar.head !== null) {
          const { lookX, lookY } = avatar.expression;
          avatar.head.rotateY(lookX * HEAD_YAW_RAD);
          avatar.head.rotateX(-lookY * HEAD_PITCH_RAD);
        }

        const shown = applyFade(avatar, transform.fade);
        avatar.root.visible = shown;
        if (shown) {
          avatar.drawn.x = drawnX;
          avatar.drawn.y = drawnY;
          avatar.drawn.z = drawnZ;
          // The drawn spot, seat included — a passenger's name tag tracks the moving
          // car, not a street position an interpolation delay behind it.
          visiblePositions.set(playerId, avatar.drawn);
        }
      };

      // Drivers before passengers, whatever the distance sort said: a driver's sample is
      // what moves the car, and a passenger placed first would ride last frame's car —
      // a third of a metre of swim at speed, indistinguishable from the two-stream bug.
      const isAnchoredPassenger = (playerId: PlayerId): boolean => {
        const snapshot = latest.get(playerId);
        return (
          snapshot !== undefined && snapshot.state === 'passenger' && snapshot.vehicleId !== null
        );
      };
      for (const { playerId, transform } of candidates) {
        if (!isAnchoredPassenger(playerId)) place(playerId, transform);
      }
      for (const { playerId, transform } of candidates) {
        if (isAnchoredPassenger(playerId)) place(playerId, transform);
      }
    },

    dispose(): void {
      disposed = true;
      rides?.dispose();
      for (const avatar of pool) {
        stopFading(avatar);
        avatar.animator.dispose();
        avatar.dressed?.dispose();
        // The one thing a clone owns outright: `SkeletonUtils.clone` rebuilds the skeleton
        // with its own bones, and a `Skeleton` holds a bone texture on the GPU.
        avatar.root.traverse((node) => {
          if (node instanceof SkinnedMesh) {
            node.skeleton.dispose();
          }
        });
        scene.remove(avatar.root);
      }
      paint.dispose();
      pool.length = 0;
      byPlayer.clear();
      latest.clear();
      roster.clear();
      appearances.clear();
      looks.clear();
      drives.clear();
      everywhere.clear();
      expressionTargets.clear();
      visiblePositions.clear();
      for (const set of tintSets.values()) {
        for (const material of set.bySource.values()) material.dispose();
      }
      tintSets.clear();
      tintedMaterialCount = 0;
      // The clones borrowed geometry and materials from these, so they are the only things
      // holding GPU resources and disposing them releases every avatar's at once.
      for (const loaded of sources.values()) {
        disposeCharacter(loaded);
      }
      sources.clear();
      loading.clear();
    },
  };
}

/**
 * `/remotes <n>` — the Step 9 measurement, wired where the other debug commands already are.
 *
 * A chat command rather than a keybind for the same reason `/build` is one: it is a thing
 * you type twice a year, and the keyboard has better uses for its remaining letters.
 */
export function remotesCommand(
  pool: Pick<RemotePlayers, 'setSynthetic' | 'synthetic'>,
): ChatCommand {
  const usage = `Usage: /remotes <0-${String(MAX_VISIBLE_REMOTE_PLAYERS)}>`;
  return {
    name: 'remotes',
    usage,
    run(args: readonly string[]) {
      const [word] = args;
      if (word === undefined) {
        return { tone: 'error', text: `${usage} — currently ${String(pool.synthetic)}.` };
      }
      const count = Number(word);
      if (!Number.isInteger(count) || count < 0) {
        return { tone: 'error', text: `Not a count: "${word}". ${usage}` };
      }
      pool.setSynthetic(count);
      return {
        tone: 'system',
        text: `Spawned ${String(pool.synthetic)} synthetic remote player(s).`,
      };
    },
  };
}

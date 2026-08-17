import {
  modelId,
  TILE_SIZE_M,
  tileCoordFromLocal,
  tileIdFromCoord,
  tileOriginLocal,
  type TileCoord,
} from '@grandfun/shared';
import {
  GridHelper,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';

import { createFlyCamera, type FlyCamera } from '../camera/fly-camera.js';
import { createFollowCamera, type FollowCamera } from '../camera/follow-camera.js';
import { createAnimator, type Animator } from '../character/animator.js';
import { createCombat, type Combat } from '../character/combat.js';
import { createCharacterController, type CharacterController } from '../character/controller.js';
import { createFlight, type Flight } from '../character/flight.js';
import { loadCharacter, loadClipSet } from '../character/loader.js';
import { createDebugOverlay } from '../debug/overlay.js';
import type { DebugOverlay, EditorMaterialBudget, SceneDebugStats } from '../debug/overlay.js';
import {
  builderCommand,
  createBuilderState,
  timeCommand,
  type BuilderState,
} from '../gameplay/builder.js';
import {
  createGameModeState,
  gameModeCommand,
  type GameMode,
  type GameModeState,
} from '../gameplay/gamemode.js';
import { createInventory, type Inventory, type ItemKind } from '../gameplay/inventory.js';
import { createTrashField, type TrashField } from '../gameplay/trash.js';
import { createHud, type Hud } from '../hud/hud.js';
import { createKeyboard, STILL_INTENT, type Keyboard, type MoveIntent } from '../input/keyboard.js';
import { createMaterialRegistry, PALETTE, type MaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import { createSky, type Sky } from '../render/sun.js';
import { createDoorChime, type Chime } from '../gameplay/ambience.js';
import { createStreetProps, type StreetProps } from '../gameplay/street-props.js';
import { createBike, type Bike } from '../vehicle/bike.js';
import { createContentModels, type ContentModels } from '../stream/content-models.js';
import { createDeltaLayer, type DeltaLayer } from '../stream/delta-layer.js';
import { createTileLoader, type TileLoader } from '../stream/tile-loader.js';
import { createHttpTileSource } from '../stream/tile-source.js';
import { createChat, type Chat, type ChatCommand } from '../ui/chat.js';
import { driveInputFromAxes } from '../vehicle/drive-input.js';
import { NEUTRAL_INPUT } from '../vehicle/vehicle-math.js';
import { createVehicle, type Vehicle } from '../vehicle/vehicle.js';

/**
 * The playable runtime: a frame loop, the streamed Mission bake, a player character and one
 * parked car.
 *
 * The city is real now. `cityBaseUri` points at a bake, `stream/tile-loader.ts` keeps the
 * ring policy resident, and the player spawns on the middle tile at ground height rather
 * than on a plane at `y = 0`. Passing `cityBaseUri: null` still gets the 250 m reference
 * grid, and the benchmark harness uses exactly that: a bake it does not control would make
 * its numbers meaningless.
 *
 * There is still no collision — `groundHeightAt` places the character on the terrain, which
 * is not the same thing as stopping them at a wall. Physics belongs to the system that
 * comes after and does not go in this file.
 */

export interface RuntimeOptions {
  /** Element the canvas is appended to. */
  readonly container: HTMLElement;
  /** Whether the debug overlay starts visible. Defaults to `true`. */
  readonly debugOverlayVisible?: boolean;
  /** Character GLB to load. Defaults to the male reference character. */
  readonly characterUrl?: string;
  /** Clip-only GLB fetched on the first drink. Defaults to the shared drunk pack. */
  readonly drunkClipsUrl?: string;
  /**
   * Where the baked city is served from. Defaults to `/bake/`, which the dev server in
   * `scripts/dev-server.ts` maps onto `pipeline/out/mission16th/bake/`.
   *
   * Pass `null` to skip streaming entirely and get the placeholder plane — which is what
   * the benchmark harness wants, since a bake it does not control would make its numbers
   * depend on whoever last ran the pipeline.
   */
  readonly cityBaseUri?: string | null;
  /**
   * Chat commands to offer alongside the built-in ones, appended in order.
   *
   * The seam `/save` comes in through. It is here rather than in the runtime because the
   * command's body belongs to the editor, and `packages/engine` may not import
   * `@grandfun/editor` — the same rule, and the same reason, as {@link Runtime.onBuilderChange}.
   * A name that collides with a built-in loses; the built-ins are the ones a player is
   * entitled to assume work.
   */
  readonly commands?: readonly ChatCommand[];
  /**
   * Overrides the spawn point (local ENU metres). The default is the centre of the
   * spawn tile; the parity/interaction harness spawns on the Stonemill sidewalk.
   */
  readonly spawnAt?: { readonly x: number; readonly z: number };
  /**
   * Freezes the sky at this UTC instant from the first frame (the parity harness and
   * the `?time=` URL knob). `/time` in builder mode still wins once used, and leaving
   * builder mode reverts to the real clock, as it always has.
   */
  readonly skyTimeOverrideMs?: number;
}

/** Where the player's input is going this frame. */
export type PlayerMode = 'onFoot' | 'driving';

export interface Runtime {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly overlay: DebugOverlay;
  readonly keyboard: Keyboard;
  readonly mode: PlayerMode;
  /** Survival or creative. Orthogonal to {@link mode}: you can be driving in creative. */
  readonly gameMode: GameMode;
  /**
   * Whether the camera has detached to edit the city. Toggled with `/build`, never a
   * keybind — see `gameplay/builder.ts` for why.
   */
  readonly building: boolean;
  /** The sun, the sky colour, the fog and the one shadow caster. */
  readonly sky: Sky;
  /**
   * The city streamer, or `null` when `cityBaseUri` was `null`.
   *
   * Exposed because picking needs it: {@link TileLoader.featureAt} is the only thing that
   * can turn a raycast hit into the stable id an edit delta names.
   */
  readonly city: TileLoader | null;
  /** 0..100. */
  readonly health: number;
  /** 0..1. Rises with every drink, falls slowly on its own. */
  readonly drunkenness: number;
  readonly inventory: Inventory;
  /** Applies damage and plays the hit reaction. Clamped at 0; no respawn yet. */
  damage(amount: number): void;
  /**
   * Terrain height under a point, from the covering resident tile; `0` while it streams.
   * Published for tooling (the parity harness poses its camera at eye height) — gameplay
   * code inside the runtime keeps calling the internal function directly.
   */
  groundHeightAt(x: number, z: number): number;
  /** The delta read path, or `null` when streaming is off. Tooling and tests read it. */
  readonly deltas: DeltaLayer | null;
  /**
   * Notified when `/build` toggles the camera between playing and editing.
   *
   * The editor cannot be wired in from here — ESLint forbids `packages/engine` from
   * importing `@grandfun/editor`, and correctly so: the game must not carry the editor's
   * weight for a player who never types `/build`. So the shell owns the wiring and this
   * is the signal it hangs it on.
   *
   * @returns An unsubscribe function.
   */
  onBuilderChange(listener: (active: boolean) => void): () => void;
  /**
   * Runs after the world has stepped and before the draw, with the frame's delta in
   * seconds.
   *
   * Before the draw, because an object script or a gizmo drag that moved something has to
   * be visible on the frame it happened rather than the next one. A listener that throws
   * is unsubscribed rather than allowed to kill the render loop.
   *
   * @returns An unsubscribe function.
   */
  onFrame(listener: (deltaS: number) => void): () => void;
  /**
   * Feed the F3 overlay the editor's material budget, or `null` to drop the row again.
   *
   * A setter rather than a construction option because the editor is loaded lazily, on the
   * first `/build`, and does not exist when the overlay is built. See
   * {@link SceneDebugStats.editorMaterials} for why it is a second row and not added to
   * the first.
   */
  setEditorMaterialStats(source: (() => EditorMaterialBudget) | null): void;
  /** Resolves once the character is in the scene. Rejects if the GLB is unusable. */
  readonly ready: Promise<void>;
  /** Begins the render loop. Idempotent. */
  start(): void;
  /** Stops the render loop, releases GPU resources and removes the canvas. */
  dispose(): void;
}

const GROUND_EXTENT_M = 16 * TILE_SIZE_M;
const DEFAULT_CHARACTER_URL = '/models/character-male.glb';
const DEFAULT_DRUNK_CLIPS_URL = '/models/clips-drunk.glb';
const DEFAULT_CITY_BASE_URI = '/bake/';

/**
 * Where the player starts when there is a city: the middle of the nine-tile Mission bake.
 *
 * `sf_m001_p006` is the centre tile, so this is 1.5 km south of City Hall — 16th and
 * Mission. Spawning in the middle rather than at a corner means every direction has a block
 * of city in it, and ring 0 is already resident before the player can walk out of it.
 */
const CITY_SPAWN_TILE: TileCoord = Object.freeze({ x: -1, z: 6 });

/**
 * How far above the spawn to start the ground probe, and how far down to look.
 *
 * The Mission sits around 8–35 m in the local frame, so 200 m clears every roof in the bake
 * without being so high that the ray crosses a neighbouring tile's overhang first.
 */
const SPAWN_PROBE_HEIGHT_M = 200;

/** Largest frame step the simulation will accept. A backgrounded tab returns a delta of
 * many seconds, which would teleport the character through the world in one step. */
const MAX_STEP_S = 0.1;

/**
 * Where the jump clip's own liftoff is, and how fast to run it.
 *
 * Measured, not guessed: `jump` is 1.87 s long, bottoms out of its crouch at 0.56 s and
 * peaks at 1.07 s, so roughly a second of it is flight and the first half-second is
 * anticipation. The controller's hop is airborne for 0.56 s and starts *immediately*, so
 * playing from zero spends half the airtime crouching on the way up — which is what made
 * the jump read as barely animated. Starting at the crouch and running the ~1.0 s of flight
 * over 0.56 s of airtime puts the clip's apex on the physical apex and its touchdown on the
 * physical landing.
 */
const JUMP_CLIP_START_S = 0.56;
const JUMP_CLIP_RATE = 1.8;

/**
 * The same fit for `runningJump`, which is a different clip and needs its own numbers.
 *
 * `jump` is a *standing* hop: it crouches, gathers, and lands on the spot. Played out of a
 * run it reads as the character stopping to jump — the legs stop cycling and the body sinks,
 * which is the "looks like it's slowing down" complaint. `runningJump` is 0.90 s long, leaves
 * the ground at 0.153 s and touches down at 0.576 s, so its flight is 0.423 s and the first
 * 0.153 s is the last stride before the plant.
 *
 * **Rate stays at 1.0 on purpose.** The controller's hop is airborne for 0.56 s against the
 * clip's 0.42 s, so fitting the flight exactly would mean playing at 0.75 — and a clip in
 * slow motion is the very thing this is meant to fix. At 1.0 the legs cycle at the speed they
 * were authored for (measured at 3.07 m/s, within 1% of `running`) and the feet plant about
 * 0.14 s before the character physically lands, which is the cheaper of the two errors.
 *
 * Both alternatives are one number here, if this reads wrong on screen: 0.75 fits the flight
 * to the airtime, and 1.19 matches the run loop's playback rate at full speed.
 */
const RUNNING_JUMP_CLIP_START_S = 0.153;
const RUNNING_JUMP_CLIP_RATE = 1;

/**
 * Ground speed at which a jump becomes a running jump.
 *
 * Sits inside the animator's run band (entered at 3.1 m/s, left at 2.5), so "the character
 * was running" and "the character gets the running jump" agree. Below it the standing hop is
 * the right clip: a walking jump is a hop, not a leap.
 */
const RUNNING_JUMP_SPEED_MPS = 3;

/**
 * Used only if the character has no `punch` clip to measure. It is a required clip, so this
 * is a floor rather than a fallback anyone should hit.
 *
 * It doubles as the interval between contacts inside a longer swing — see `updateCombat`.
 */
const PUNCH_FALLBACK_S = 1.03;

/**
 * How long a punch pins the facing before the character may start steering again.
 *
 * 0.2 s covers the wind-up. Contact is around 40% of a 1.03 s jab, so the fist is committed
 * to a direction well before it lands; letting WASD swing the whole body during that window
 * is what made punches read as flailing rather than as aimed. After it expires the character
 * can still turn, just slowly — enough to track someone who is backing away, not enough to
 * spin on the spot mid-swing.
 */
const PUNCH_FACE_LOCK_S = 0.2;

/**
 * How long the guard stance outlives the last punch.
 *
 * A punch is an event; being in a fight is a state, and the state is the longer of the two.
 * Without this the character drops his hands the instant the clip ends and has to put them
 * back up for the next one, which looks like he keeps forgetting he is fighting. Longer than
 * the combo, so a chain of punches never falls out of stance between them.
 */
const FIGHT_STANCE_TAIL_S = 3;

const MAX_HEALTH = 100;
const FOOD_HEALTH = 28;
/** A drink is worse food. That is the trade: it heals a little and costs you later. */
const DRINK_HEALTH = 10;

/**
 * Drunkenness, 0..1: how much a drink adds, and how fast it wears off.
 *
 * Three drinks reach the top. Sobering up from full takes about eighty seconds, which is long
 * enough that the decision to drink is one you live with rather than one you undo.
 */
const DRUNK_PER_DRINK = 0.34;
const DRUNK_DECAY_PER_S = 0.012;
/** Hysteresis again: the drunk gait engages higher than it disengages, so hovering on the
 * threshold does not swap the whole locomotion set several times a second. */
const DRUNK_ONSET = 0.3;
const DRUNK_RELEASE = 0.2;
/** HP per second at full drunkenness, scaled down as it wears off. Being drunk is bad for
 * you — that is the design, not a punishment bolted on afterwards. */
const DRUNK_DAMAGE_PER_S = 1.4;
/** Multiplier on the character's speed while drunk. The drunk clips are authored at roughly
 * a third of sober pace; see `AUTHORED_SPEED_MPS`. */
const DRUNK_SPEED_SCALE = 0.42;

/**
 * Reach for `F`, measured from the car's **body**, not its centre.
 *
 * Centre distance is the wrong measure for a 4.4 m long car: the same 3.5 m radius that is
 * generous at the door is barely past the bumper at the nose, so walking up to the front of
 * the car and pressing `F` did nothing for no visible reason.
 */
const VEHICLE_ENTER_REACH_M = 1.6;

/**
 * Where the driver sits, in car-local metres.
 *
 * The `y` is **below the road surface**, which looks like a mistake and is not. Measured,
 * not assumed: the seated `driving` pose stands 1.424 m from root to crown, not the 1.07 m
 * this constant was first sized against, and the glasshouse runs 0.70 m to 1.40 m with the
 * roof panel above it. A root at 0.2 m therefore put the crown at 1.62 m — through the
 * roof, exactly as it looked on screen.
 *
 * Mixamo authors `driving` as if the seat surface were the character's root, so the root
 * *is* the seat, and this car's cabin is lower than the seat height a real one would use.
 * Dropping to −0.10 m puts the crown at 1.32 m, inside the liner with clearance, and drops
 * the feet below the road, where the ground plane hides them. The shins still cross the
 * car's ground clearance, and it is the underbody skirt in car-mesh.ts that covers those —
 * not the cabin floor, which starts above them at 0.26 m.
 *
 * **Moving this constant moves the driver off the steering wheel.** The wheel in
 * car-mesh.ts is placed on the hand positions this pose produces at this offset, so a
 * change here needs the same measurement taken again.
 *
 * `+x` is the driver's left (see the note in vehicle.ts), so a left-hand-drive seat is at `+x`.
 */
const SEAT_OFFSET = Object.freeze({ x: 0.35, y: -0.1, z: -0.15 });

/** Half-extents of the box that counts as "the car ran into you", in car-local metres. */
const CAR_HALF_LENGTH_M = 2.2;
const CAR_HALF_WIDTH_M = 0.95;
/** Below this the car is parking, not hitting. */
const CAR_HIT_SPEED_MPS = 4;
const CAR_HIT_DAMAGE = 18;
/** One hit per pass, rather than one per frame of contact. */
const CAR_HIT_COOLDOWN_S = 1.2;

export function createRuntime(options: RuntimeOptions): Runtime {
  const {
    container,
    debugOverlayVisible = true,
    characterUrl = DEFAULT_CHARACTER_URL,
    drunkClipsUrl = DEFAULT_DRUNK_CLIPS_URL,
    cityBaseUri = DEFAULT_CITY_BASE_URI,
  } = options;

  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // Above 2x the pixel-ratio cost is real and the visible gain is not. Retina caps here.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  // `renderer.shadowMap.enabled` is deliberately not written here. `createSky` owns both
  // halves of the shadow switch — see `SkyOptions.renderer` — and two authors is how a
  // shadow toggle ends up silently inert.
  container.append(renderer.domElement);

  const scene = new Scene();

  const camera = new PerspectiveCamera(
    60,
    container.clientWidth / container.clientHeight,
    0.1,
    4000,
  );

  // The ground plane. PlaneGeometry is XY-facing by default; the local frame is Y-up, so
  // it rotates onto the XZ plane rather than being authored pre-rotated.
  //
  // Lambert rather than the unlit material it used to be: an unlit ground cannot receive a
  // shadow, and a city where the sun casts nothing onto the pavement is a city where the
  // buildings look like stickers. It is one more material than the registry knows about,
  // which is honest — it is the placeholder the real bake's terrain replaces.
  const ground = new Mesh(
    new PlaneGeometry(GROUND_EXTENT_M, GROUND_EXTENT_M),
    new MeshLambertMaterial({ color: PALETTE.asphalt }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // One line per tile boundary, so what you are looking at is the actual 250 m grid that
  // TileId addresses — not a decorative grid at some convenient spacing.
  const grid = new GridHelper(GROUND_EXTENT_M, GROUND_EXTENT_M / TILE_SIZE_M, 0x8fbcbb, 0x2b3446);
  grid.position.y = 0.05;
  scene.add(grid);

  // The sky, the sun, the fill and the fog, all from one module — and the sun is San
  // Francisco's real one, positioned from the wall clock. This replaces the fixed
  // directional light and flat ambient this file used to carry: those were a second,
  // divergent lighting setup living alongside `createSky`, which the bench already used,
  // and two of them is one too many.
  const sky: Sky = createSky(scene, { renderer });
  if (options.skyTimeOverrideMs !== undefined) {
    sky.setTimeOverride(options.skyTimeOverrideMs);
  }
  // Seeds the edge detector below so a boot override survives until the builder scrubs.
  let lastBuilderTimeMs: number | null = null;
  // There is now a city to fit the shadow frustum to, which is what this was waiting for.
  // The budget is one realtime shadow caster and `Sky` is the only thing that spends it.
  sky.setShadowsEnabled(true);

  const player = new Group();
  scene.add(player);

  const controller: CharacterController = createCharacterController(player);
  const combat: Combat = createCombat();
  const flight: Flight = createFlight();
  const keyboard = createKeyboard();
  const follow: FollowCamera = createFollowCamera({ camera, domElement: renderer.domElement });
  // Both cameras drive the same `PerspectiveCamera`, and exactly one of them is enabled at
  // a time. Sharing the object rather than swapping between two is what makes entering
  // builder mode a continuation of the view you already had instead of a cut.
  const fly: FlyCamera = createFlyCamera({ camera, domElement: renderer.domElement });

  // One car, parked a few metres away, so driving is reachable without a spawn system.
  // The budget and the registry are constructed here because this file owns the scene;
  // `createVehicle` deliberately leaves its root unparented for the caller to place.
  const sceneBudget = new SceneBudget(scene);
  const materials: MaterialRegistry = createMaterialRegistry();

  // The city. `null` when streaming is switched off, which is a supported configuration
  // rather than a failure — the bench harness runs that way on purpose.
  const city: TileLoader | null =
    cityBaseUri === null
      ? null
      : createTileLoader({
          source: createHttpTileSource({ baseUri: cityBaseUri }),
          budget: sceneBudget,
          materials,
          // A tile that will not load is a hole in the city, not a reason to stop the game,
          // so this reports and continues. It is `warn` rather than `error` because the
          // common cause is the honest one: no bake on this machine yet.
          onTileError: (tileId, error) => {
            console.warn(`[grandfun] tile ${tileId ?? '(index)'} failed to load:`, error);
          },
        });

  // The delta read path: saved edits (props, facade replacements) applied over the bake.
  // Both are dev-server routes today; a production bake would ship the same folders as
  // static files, so the URIs are the contract rather than the server behind them.
  const contentModels: ContentModels | null =
    city === null ? null : createContentModels({ baseUri: '/content/models/block/', materials });
  const facadeModels: ContentModels | null =
    city === null
      ? null
      : createContentModels({
          baseUri: '/content/models/block-facades/',
          materials,
          materialKey: 'facades',
        });
  const facadeModelsB: ContentModels | null =
    city === null
      ? null
      : createContentModels({
          baseUri: '/content/models/block-facades-b/',
          materials,
          materialKey: 'facades-b',
        });
  const facadeModelsC: ContentModels | null =
    city === null
      ? null
      : createContentModels({
          baseUri: '/content/models/block-facades-c/',
          materials,
          materialKey: 'facades-c',
        });
  const deltaLayer: DeltaLayer | null =
    city === null ||
    contentModels === null ||
    facadeModels === null ||
    facadeModelsB === null ||
    facadeModelsC === null
      ? null
      : createDeltaLayer({
          deltasUri: '/api/deltas/',
          libraries: [contentModels, facadeModels, facadeModelsB, facadeModelsC],
          budget: sceneBudget,
          materials,
        });

  // Punchable block furniture and the jackable bikes, fed by the delta layer.
  const streetProps: StreetProps | null =
    deltaLayer === null ? null : createStreetProps(deltaLayer);
  // Stonemill Matcha's doorway, on the 561 Valencia frontage (see docs/stonemill-block).
  const chime: Chime = createDoorChime({ x: -211.2, z: 1700.8 });
  /** The one rideable bike. Jacking another replaces it — nobody rides two. */
  let bike: Bike | null = null;
  let riding: 'car' | 'bike' = 'car';
  const BIKE_ENTER_REACH_M = 1.8;
  const BIKE_SEAT_Y_M = 0.62;

  const spawnOrigin = tileOriginLocal(CITY_SPAWN_TILE);
  // The middle of the centre tile, so every direction out of the spawn has a block in it.
  const spawnX = options.spawnAt?.x ?? (city === null ? 0 : spawnOrigin.x + TILE_SIZE_M / 2);
  const spawnZ = options.spawnAt?.z ?? (city === null ? 0 : spawnOrigin.z + TILE_SIZE_M / 2);

  const groundRay = new Raycaster();
  const groundRayOrigin = new Vector3();
  const GROUND_RAY_DOWN = new Vector3(0, -1, 0);
  /**
   * Scratch for `intersectObjects`, which will not take a `readonly` array.
   *
   * Refilled rather than reallocated: this runs up to twice a frame, and a fresh array plus
   * a fresh hit list sixty times a second is exactly the allocation pattern the "heap growth
   * ~0 MB/min" budget row exists to catch.
   */
  const groundTargets: Object3D[] = [];

  /**
   * Terrain height under a point, from the tile that actually covers it.
   *
   * A raycast per query rather than a heightfield because the bake ships no heightfield —
   * the DEM is baked straight into the ground mesh's vertices, and re-deriving one at load
   * would be a second copy of the terrain to keep in sync. The cast is against a single
   * tile's objects, not the scene, so it is a few hundred triangles rather than 350,000.
   *
   * Falls back to `0` — the placeholder plane — whenever the covering tile is not resident.
   * That is the honest answer while a tile is still streaming: the flat floor is what is
   * under the character's feet at that moment.
   */
  function groundHeightAt(x: number, z: number): number {
    if (city === null) {
      return 0;
    }
    const tile = city.tile(tileIdFromCoord(tileCoordFromLocal({ x, y: 0, z })));
    if (tile === null) {
      return 0;
    }
    groundRayOrigin.set(x, SPAWN_PROBE_HEIGHT_M, z);
    groundRay.set(groundRayOrigin, GROUND_RAY_DOWN);
    groundTargets.length = 0;
    groundTargets.push(...tile.scene.objects);
    // `false`: tile buckets are flat meshes with no children, and a recursive cast would
    // walk every `BatchedMesh` instance for no additional hit.
    const hits = groundRay.intersectObjects(groundTargets, false);
    // Nearest first, which for a downward ray from above every roof is whatever the
    // character is standing on — a rooftop counts, and that is the correct behaviour.
    return hits[0]?.point.y ?? 0;
  }

  const car: Vehicle = createVehicle(sceneBudget, materials, {
    startX: spawnX + 6,
    startZ: spawnZ + 4,
  });
  // The glazing is transparent and `depthWrite: false`; casting from it would stamp a solid
  // windscreen-shaped hole into the depth-only shadow pass, which does not know it is glass.
  car.root.traverse((node) => {
    if (node instanceof Mesh) {
      node.castShadow = node.material !== materials.get('car-glass');
    }
  });
  scene.add(car.root);

  // The character now walks on terrain rather than on an assumed plane at zero.
  controller.groundHeightAt = groundHeightAt;
  // Placed before the first frame so the streamer's very first `update` is already centred
  // on the Mission and ring 0 loads under the player rather than around the origin.
  controller.teleport(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ);

  // Scattered in a ring so the player is never spawned on top of one, and never has to hunt
  // for the first one either.
  const trash: TrashField = createTrashField();
  scene.add(trash.group);

  const inventory: Inventory = createInventory();
  const hud: Hud = createHud(container);

  const gamemode: GameModeState = createGameModeState();
  const builder: BuilderState = createBuilderState();

  // A `Set` rather than an array so an unsubscribe during iteration is safe, which is
  // exactly what the throw-detaches path below does.
  const frameListeners = new Set<(deltaS: number) => void>();

  /**
   * The pitch the fly camera inherits when it takes over.
   *
   * The follow camera exposes its yaw but not its pitch, and copying the exact angle is not
   * what is wanted anyway: a third-person camera looks slightly down at a character, and a
   * builder wants to look slightly down at the ground they are about to place something on.
   * 0.25 rad is about 14° — enough to see the pavement without the horizon leaving frame.
   */
  const BUILDER_ENTRY_PITCH_RAD = -0.25;

  builder.onChange((active) => {
    if (active) {
      // Seeded from where the follow camera left the view, so the transition is a change of
      // control rather than a teleport.
      fly.placeAt(camera.position, follow.yawRad, BUILDER_ENTRY_PITCH_RAD);
    }
    fly.setEnabled(active);
  });

  const builtInCommands: readonly ChatCommand[] = [
    gameModeCommand(gamemode),
    builderCommand(builder),
    timeCommand({ state: builder }),
  ];
  const builtInNames = new Set(builtInCommands.map((command) => command.name));
  const chat: Chat = createChat({
    mount: hud.chatMount,
    keyboard,
    commands: [
      ...builtInCommands,
      ...(options.commands ?? []).filter((command) => !builtInNames.has(command.name)),
    ],
  });

  let animator: Animator | null = null;

  const ready = loadCharacter({ url: characterUrl, label: 'player character' }).then(
    (character) => {
      // `castShadow` is per-mesh and defaults to false, so a character loaded from a GLB
      // arrives casting nothing. Set on the skinned meshes rather than the root, which is
      // an empty the shadow pass would skip anyway.
      character.root.traverse((node) => {
        if (node instanceof Mesh) {
          node.castShadow = true;
        }
      });
      player.add(character.root);
      animator = createAnimator(character.root, character.clips);
      if (character.unrecognised.length > 0) {
        console.warn(
          `Character exported clips with no runtime binding: ${character.unrecognised.join(', ')}`,
        );
      }
    },
  );

  let mode: PlayerMode = 'onFoot';
  let health = MAX_HEALTH;
  let drunkenness = 0;
  let elapsedS = 0;
  let lastPunchAtS = Number.NEGATIVE_INFINITY;
  let lastCarHitAtS = Number.NEGATIVE_INFINITY;
  /** Set on the first drink and never cleared, so the megabyte is fetched at most once. */
  let drunkClips: Promise<void> | null = null;

  /**
   * @param reaction Whether to play the hit clip. Off for damage that arrives continuously —
   * the drunk drain would otherwise restart `ribHit` every frame, which is not a character
   * being hurt, it is a character having a seizure.
   */
  function applyDamage(amount: number, reaction: boolean): void {
    // Creative is invulnerable at the single choke point every damage source already goes
    // through — the car, the drunk drain, and `runtime.damage()` — rather than at each of
    // them, so a source added later cannot forget to ask.
    if (amount <= 0 || health <= 0 || gamemode.rules.invulnerable) {
      return;
    }
    const wasAlive = health > 0;
    health = Math.max(0, health - amount);
    if (health === 0 && wasAlive) {
      animator?.play('death');
    } else if (reaction) {
      animator?.play('ribHit');
    }
  }

  function heal(amount: number): void {
    if (health > 0) {
      health = Math.min(MAX_HEALTH, health + amount);
    }
  }

  function consume(kind: ItemKind): void {
    // No clip plays. Neither pack ships an eat or a drink animation — the closest Mixamo
    // clips ("Drinking", "Drinking Fountain") were never downloaded — so consuming is
    // currently instant and silent. This is the one gap in the loop that art would close.
    if (kind === 'food') {
      heal(FOOD_HEALTH);
      return;
    }
    heal(DRINK_HEALTH);
    drunkenness = Math.min(1, drunkenness + DRUNK_PER_DRINK);
    drunkClips ??= loadClipSet({ url: drunkClipsUrl, label: 'drunk clips' })
      .then((clips) => {
        animator?.addClips(clips);
      })
      .catch((error: unknown) => {
        // A failed fetch must not break walking. The gait simply stays sober, which is a
        // worse game and a working one.
        console.warn('Drunk clip set failed to load; staying sober.', error);
      });
  }

  /** Drunkenness wears off, and costs health while it lasts. */
  function updateDrunk(deltaS: number): void {
    if (drunkenness > 0) {
      drunkenness = Math.max(0, drunkenness - DRUNK_DECAY_PER_S * deltaS);
      applyDamage(DRUNK_DAMAGE_PER_S * drunkenness * deltaS, false);
    }
    const wasDrunk = animator?.drunk ?? false;
    const drunk = drunkenness >= (wasDrunk ? DRUNK_RELEASE : DRUNK_ONSET);
    if (drunk !== wasDrunk) {
      animator?.setDrunk(drunk);
    }
    // The game mode has the last word on the character, and it composes with the drunk scale
    // rather than replacing it. This is also where `unlimitedSprint` is written, so both live
    // with the one system that owns them. `flying` is not among them: creative grants
    // permission, and the player takes it — see `character/flight.ts`.
    gamemode.applyTo(controller, drunk ? DRUNK_SPEED_SCALE : 1);
  }

  function enterCar(): void {
    mode = 'driving';
    // A character who boarded mid-flight would keep the pose and the vertical control, and
    // `hold('driving')` on the next line would be overwritten by the flight clip.
    flight.cancel();
    controller.flying = false;
    // `enteringCar` is not played. The clip carries 13.3 m of baked root travel — it is a
    // walk-up-to-the-door animation, not a sit-down — so it would slide the character
    // across the street. Using it needs the translation stripped in the converter first.
    animator?.hold('driving');
  }

  function exitVehicle(): void {
    mode = 'onFoot';
    animator?.hold(null);
    // Step out to the side, clear of the shell, and hand control back level.
    const ride = riding === 'bike' && bike !== null ? bike : car;
    const sin = Math.sin(ride.state.headingRad);
    const cos = Math.cos(ride.state.headingRad);
    const offsetX = riding === 'bike' ? 0.8 : 1.6;
    controller.teleport(ride.state.x + offsetX * cos, 0, ride.state.z - offsetX * sin);
  }

  /**
   * The player's position in car-local metres: `+z` toward the nose, `+x` to the driver's
   * left. Both the hit test and the reach test want this, and neither wants to allocate.
   */
  const carLocal = { x: 0, z: 0 };
  function toCarLocal(): void {
    const dx = player.position.x - car.state.x;
    const dz = player.position.z - car.state.z;
    const sin = Math.sin(-car.state.headingRad);
    const cos = Math.cos(-car.state.headingRad);
    carLocal.x = dx * cos - dz * sin;
    carLocal.z = dx * sin + dz * cos;
  }

  /** True when the car is moving fast enough, and overlapping enough, to hurt. */
  function carIsHittingPlayer(): boolean {
    if (Math.abs(car.state.speedMps) < CAR_HIT_SPEED_MPS) {
      return false;
    }
    toCarLocal();
    return Math.abs(carLocal.x) < CAR_HALF_WIDTH_M && Math.abs(carLocal.z) < CAR_HALF_LENGTH_M;
  }

  /** Distance from the player to the nearest point on the car's body, in metres. */
  function distanceToCarBody(): number {
    toCarLocal();
    // Clamp into the box, then measure to the clamped point. Zero anywhere inside it.
    const outX = Math.max(0, Math.abs(carLocal.x) - CAR_HALF_WIDTH_M);
    const outZ = Math.max(0, Math.abs(carLocal.z) - CAR_HALF_LENGTH_M);
    return Math.hypot(outX, outZ);
  }

  // Mutated in place each frame and read by the overlay. `LocalPosition` is readonly, and
  // a mutable object satisfies it structurally, so the contract still holds at the
  // boundary while the loop stays allocation-free.
  const cameraPosition = { x: 0, y: 0, z: 0 };

  let editorMaterialStats: (() => EditorMaterialBudget) | null = null;

  const overlay = createDebugOverlay({
    renderer,
    visible: debugOverlayVisible,
    sceneStats: (): SceneDebugStats => {
      const counts = city?.residency.counts() ?? null;
      const editor = editorMaterialStats?.() ?? null;
      return {
        tilesResident: counts?.resident ?? 0,
        tilesPending: counts?.pending ?? 0,
        shadowCasters: sky.shadowCasters,
        cameraPosition,
        ...(editor === null ? {} : { editorMaterials: editor }),
      };
    },
  });

  function onResize(): void {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) {
      return;
    }
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }

  let frameHandle: number | null = null;
  let previousMs: number | null = null;
  const focus = new Vector3();
  const cameraForward = new Vector3();

  function frame(timestampMs: number): void {
    frameHandle = requestAnimationFrame(frame);

    const deltaS =
      previousMs === null ? 0 : Math.min((timestampMs - previousMs) / 1000, MAX_STEP_S);
    previousMs = timestampMs;
    elapsedS += deltaS;

    const typed = keyboard.sample();
    chat.update(typed);

    // Builder mode takes the keys away from the character and gives them to the camera. The
    // body stays exactly where it was standing — which is the point of a detached camera —
    // so it is fed the same zero intent a captured keyboard produces rather than a
    // hand-rolled approximation of one. Everything else in the world keeps simulating.
    const building = builder.active;
    const intent = building ? STILL_INTENT : typed;

    // The sky follows the real San Francisco clock unless builder mode has scrubbed it,
    // or the session started with a `skyTimeOverrideMs`. Synced on the builder's *edge*
    // rather than compared against the sky every frame: a continuous compare would
    // clobber the boot override with the builder's null before the first `/time`.
    if (builder.timeOverrideMs !== lastBuilderTimeMs) {
      lastBuilderTimeMs = builder.timeOverrideMs;
      sky.setTimeOverride(lastBuilderTimeMs);
    }
    sky.update();

    if (mode === 'driving') {
      if (intent.edges.vehicle) {
        exitVehicle();
      } else if (riding === 'bike' && bike !== null) {
        bike.update(
          driveInputFromAxes(intent.z, intent.x, intent.sprint, bike.state.speedMps),
          deltaS,
        );
        // Straddle the saddle: posed like the car seat, but centred and higher.
        player.position.set(bike.state.x, bike.root.position.y + BIKE_SEAT_Y_M, bike.state.z);
        player.rotation.set(0, bike.state.headingRad, 0);
      } else {
        // Shift is the handbrake here rather than sprint: it is the only key already
        // bound to "hold", and a car has no use for a sprint.
        car.update(
          driveInputFromAxes(intent.z, intent.x, intent.sprint, car.state.speedMps),
          deltaS,
        );
        // Ride in the seat. The character is posed, not simulated, while driving. The
        // seat rides relative to the car's ground-snapped root, not at absolute height —
        // at absolute `SEAT_OFFSET.y` the driver sat 27 m under the Mission's terrain.
        const sin = Math.sin(car.state.headingRad);
        const cos = Math.cos(car.state.headingRad);
        player.position.set(
          car.state.x + SEAT_OFFSET.x * cos + SEAT_OFFSET.z * sin,
          car.root.position.y + SEAT_OFFSET.y,
          car.state.z - SEAT_OFFSET.x * sin + SEAT_OFFSET.z * cos,
        );
        player.rotation.set(0, car.state.headingRad, 0);
      }
    } else {
      // Space raises both the jump and the vehicle edge, and this is where the two are
      // told apart. Boarding wins, and the jump has to be withdrawn *before* the controller
      // sees it — otherwise the same keypress launches the character and then seats him
      // mid-air, and the jump clip plays inside the car.
      //
      // In creative there is a third meaning on the same key — `Space` held is "fly up" —
      // and three is one too many, so boarding falls back to the `F` alias that already
      // exists. Nothing is lost: you cannot jump when you can fly, and `F` was always here.
      const board = gamemode.rules.mayFly ? intent.edges.vehicleAlias : intent.edges.vehicle;
      const bikeInReach =
        bike !== null &&
        Math.hypot(bike.state.x - player.position.x, bike.state.z - player.position.z) <
          BIKE_ENTER_REACH_M;
      // The car wins a tie: it is bigger, and its reach test is to the body, not centre.
      const boardTarget: 'car' | 'bike' | null = board
        ? distanceToCarBody() < VEHICLE_ENTER_REACH_M
          ? 'car'
          : bikeInReach
            ? 'bike'
            : null
        : null;
      const boarding = boardTarget !== null;

      // Double-tap to take off, again to come down. Stepped every frame rather than only on
      // the edge, because `/gamemode survival` in mid-air has to bring the player back down
      // whether or not they are touching the key. The board edge is withdrawn for the same
      // reason the jump edge is below: one keypress, one meaning.
      const airborne = flight.step(elapsedS, intent.edges.jump && !boarding, gamemode.rules.mayFly);
      controller.flying = airborne.flying;
      if (airborne.entered) {
        // Held rather than played: like `driving`, it is a pose the controller cannot
        // describe in metres per second, so the gait has nothing to blend toward.
        animator?.hold('flying');
      } else if (airborne.exited) {
        animator?.hold(null);
      }

      controller.update(
        deltaS,
        boarding ? { ...intent, edges: { ...intent.edges, jump: false } } : intent,
        follow.yawRad,
      );
      // The car keeps rolling with no driver: it is still integrating drag and rolling
      // resistance, which is what brings it to a stop after you step out of a moving one.
      car.update(NEUTRAL_INPUT, deltaS);
      bike?.update(NEUTRAL_INPUT, deltaS);

      if (boardTarget !== null) {
        riding = boardTarget;
        enterCar();
      }
    }

    if (mode === 'onFoot') {
      if (intent.slot !== null) {
        inventory.select(intent.slot);
      }
      if (intent.edges.consume) {
        const kind = inventory.take();
        if (kind !== null) {
          consume(kind);
        }
      }
      // Walking over a pickup collects it. Checked only when there is somewhere to put it,
      // because `collect` removes what it returns and a full inventory would delete food.
      if (!inventory.full) {
        const found = trash.collect(player.position.x, player.position.z);
        if (found !== null) {
          inventory.add(found);
        }
      }
      if (carIsHittingPlayer() && elapsedS - lastCarHitAtS > CAR_HIT_COOLDOWN_S) {
        lastCarHitAtS = elapsedS;
        applyDamage(CAR_HIT_DAMAGE, true);
      }
      chime.update(player.position.x, player.position.z);
    }
    updateDrunk(deltaS);

    if (animator !== null) {
      // Compared before setting, because `setFighting` re-resolves the gait table and there
      // is no reason to do that sixty times a second to arrive at the same answer.
      const stance = mode === 'onFoot' && elapsedS - lastPunchAtS < FIGHT_STANCE_TAIL_S;
      if (stance !== animator.fighting) {
        animator.setFighting(stance);
      }
      if (mode === 'onFoot') {
        if (controller.tookOff) {
          // `hardLanding` is deliberately not played on `controller.landed`: both jump clips
          // already contain their own landing. Landing stays on the interface for the
          // fall-from-height case that does need it.
          //
          // The fallback is a real path, not defensive coding: the female pack has no
          // `runningJump`, so `play` returns false and the standing hop is what she gets.
          const leaping =
            controller.speedMps >= RUNNING_JUMP_SPEED_MPS &&
            animator.play('runningJump', {
              rate: RUNNING_JUMP_CLIP_RATE,
              startS: RUNNING_JUMP_CLIP_START_S,
            });
          if (!leaping) {
            animator.play('jump', { rate: JUMP_CLIP_RATE, startS: JUMP_CLIP_START_S });
          }
          // The jump clip has just taken the body over, so there is no swing left to
          // protect. Holding the state past this point would leave the character unable to
          // punch for the rest of a swing the player can no longer see.
          combat.cancel();
        } else {
          updateCombat(intent);
        }
      }
      animator.update(deltaS, mode === 'driving' ? 0 : controller.speedMps);
    }

    trash.update(deltaS, elapsedS);

    if (building) {
      // Space rises and Shift descends, the same two keys creative flight already uses, so
      // there is nothing new to learn. There is no boost key: the scroll wheel covers the
      // whole 0.5–400 m/s range on its own, and a fourth meaning for Shift is worse than
      // no shortcut at all.
      fly.update(deltaS, {
        x: typed.x,
        z: typed.z,
        y: (typed.jumpHeld ? 1 : 0) - (typed.sprint ? 1 : 0),
        boost: false,
      });
    } else {
      // The camera follows whatever the player is currently driving or standing in.
      focus.copy(player.position);
      if (mode === 'driving') {
        // Focus at the vehicle's ground-snapped height, not zero: on streamed terrain
        // (the Mission sits ~17 m up) a y=0 focus put the camera under the street.
        const ride = riding === 'bike' && bike !== null ? bike : car;
        focus.set(ride.state.x, ride.root.position.y + 1, ride.state.z);
      }
      follow.update(deltaS, focus);
    }

    cameraPosition.x = camera.position.x;
    cameraPosition.y = camera.position.y;
    cameraPosition.z = camera.position.z;

    if (city !== null) {
      // Driven from the camera rather than the player: in builder mode there is no player
      // to stream around, and even on foot the camera is what decides what you can see —
      // which is the only thing residency is trying to keep ahead of.
      cameraForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const planar = Math.hypot(cameraForward.x, cameraForward.z);
      city.update({
        x: camera.position.x,
        z: camera.position.z,
        // Straight down at the ground is the one case with no heading. Falling back to
        // north keeps the priority function well-defined rather than feeding it NaN.
        forwardX: planar === 0 ? 0 : cameraForward.x / planar,
        forwardZ: planar === 0 ? -1 : cameraForward.z / planar,
      });

      // The car has no suspension and no terrain of its own, so it is set on the ground
      // each frame. This is placement, not physics: it will drive through a hillside rather
      // than up it, which is honest for a vehicle whose whole model is two axes and a drag
      // term. Collision is a later task and it is the thing that fixes this properly.
      car.root.position.y = groundHeightAt(car.state.x, car.state.z);
      if (bike !== null) {
        bike.root.position.y = groundHeightAt(bike.state.x, bike.state.z);
      }

      // The placeholder plane is the floor only until there is a real one. Left visible it
      // would sit ten metres under the Mission and show through every gap between tiles.
      const streamed = city.residency.counts().resident > 0;
      ground.visible = !streamed;
      grid.visible = !streamed;

      deltaLayer?.update(city.tiles());
    }

    hud.update({
      health: health / MAX_HEALTH,
      drunk: drunkenness,
      slots: inventory.slots,
      selected: inventory.selected,
      prompt: currentPrompt(),
    });

    for (const listener of frameListeners) {
      try {
        listener(deltaS);
      } catch (error) {
        // Dropped rather than retried. These listeners are editor code and generated
        // object scripts; one that throws will throw again next frame, and sixty console
        // errors a second is how a small bug becomes an unusable page.
        frameListeners.delete(listener);
        console.error('[grandfun] frame listener threw and was detached:', error);
      }
    }

    renderer.render(scene, camera);
    // Sampled after the draw so `renderer.info` describes the frame just submitted.
    overlay.update(timestampMs);
  }

  /**
   * Feeds `Q` to the combat machine and acts on what it says. The timing rules live in
   * `combat.ts`; everything here is the part that touches the world.
   *
   * Contact is applied on the frame the swing starts rather than on the clip's own contact
   * frame. That is a simplification worth naming: the bag bursts a fraction of a second
   * before the fist reaches it. Fixing it needs a per-clip contact time, which is a thing to
   * measure, not a thing to guess — and nothing else in the game reads hit timing yet.
   */
  function updateCombat(intent: MoveIntent): void {
    const step = combat.step(elapsedS, intent.edges.punch, intent.punchHeld, {
      punchS: animator?.durations.get('punch') ?? PUNCH_FALLBACK_S,
      comboS: animator?.durations.get('punchCombo') ?? null,
    });
    if (step.started !== null) {
      animator?.play(step.started.clip);
      lastPunchAtS = elapsedS;
      // Committed for exactly as long as the clip that is actually playing — the combo is
      // twice the jab, and ending the commitment on the jab's length would set the character
      // free to sprint out of the second half of his own combo.
      controller.commit(step.started.durationS, PUNCH_FACE_LOCK_S);
    }
    if (step.contact) {
      trash.punch(player.position.x, player.position.z, controller.headingRad);
      const street = streetProps?.punch(
        player.position.x,
        player.position.z,
        controller.headingRad,
        elapsedS,
      );
      if (street !== undefined) {
        if (street.dropped !== null && !inventory.full) {
          inventory.add(street.dropped);
        }
        if (street.jacked !== null) {
          spawnBike(street.jacked.x, street.jacked.z, street.jacked.yawRad);
        }
      }
    }
  }

  /** Stands the rideable bike up where a lock just broke. A new jack replaces the old bike. */
  function spawnBike(x: number, z: number, yawRad: number): void {
    const geometry = contentModels?.geometry(modelId('blockcitybike')) ?? null;
    if (geometry === null) {
      return;
    }
    bike?.dispose();
    const created = createBike(sceneBudget, materials.get('props-atlas'), geometry, {
      startX: x,
      startZ: z,
      startHeadingRad: yawRad,
    });
    created.root.position.y = groundHeightAt(x, z);
    scene.add(created.root);
    bike = created;
  }

  /**
   * The one line of text the player gets. Ordered by urgency, and only ever one at a time —
   * a stack of hints is a stack nobody reads.
   */
  function currentPrompt(): string | null {
    if (health <= 0) {
      return 'You died. Reload the page to start again.';
    }
    if (chat.open) {
      // The one hint that has to be on screen while chat is open: `Escape` is the way out,
      // and `T` cannot be, because it is a letter you are trying to type.
      return 'Enter to send · Escape to close';
    }
    if (builder.active) {
      // Above every gameplay hint, because none of them are true right now: the character
      // is not holding anything, cannot reach the car, and is not going anywhere.
      return 'WASD fly · Space up · Shift down · scroll speed · /build to leave';
    }
    if (mode === 'driving') {
      if (riding === 'bike') {
        return 'W / S pedal · A / D steer · Space to hop off';
      }
      return 'W / S drive · A / D steer · Shift handbrake · Space to get out';
    }
    if (distanceToCarBody() < VEHICLE_ENTER_REACH_M) {
      // `Space` boards in survival; in creative it is flight, and `F` is the fallback.
      return gamemode.rules.mayFly ? 'F to drive' : 'Space to drive';
    }
    if (
      bike !== null &&
      Math.hypot(bike.state.x - player.position.x, bike.state.z - player.position.z) <
        BIKE_ENTER_REACH_M
    ) {
      return gamemode.rules.mayFly ? 'F to ride the bike' : 'Space to ride the bike';
    }
    if (
      (streetProps?.nearestLockedBike(player.position.x, player.position.z, 2.5) ?? null) !== null
    ) {
      return 'Punch the lock with Q to take the bike';
    }
    if (flight.flying) {
      // Above the inventory hints because it is the only one that is live controls rather
      // than a suggestion, and the player is a hundred metres up holding a key.
      return 'Space to rise · Shift to descend · double-tap Space to land';
    }
    const selected = inventory.slots[inventory.selected] ?? null;
    if (selected !== null) {
      return selected === 'food' ? 'E to eat' : 'E to drink';
    }
    if (inventory.count === 0) {
      return 'Punch a trash bag with Q, then walk over what falls out';
    }
    if (gamemode.rules.mayFly) {
      // Last, because it is the only hint that never stops being true — it would otherwise
      // sit on screen for the whole of creative and crowd out everything with a deadline.
      return 'Double-tap Space to fly';
    }
    return null;
  }

  return {
    renderer,
    scene,
    camera,
    overlay,
    keyboard,
    ready,
    inventory,

    damage(amount: number): void {
      applyDamage(amount, true);
    },

    groundHeightAt(x: number, z: number): number {
      return groundHeightAt(x, z);
    },

    get deltas(): DeltaLayer | null {
      return deltaLayer;
    },

    onBuilderChange(listener: (active: boolean) => void): () => void {
      return builder.onChange(listener);
    },

    onFrame(listener: (deltaS: number) => void): () => void {
      frameListeners.add(listener);
      return () => {
        frameListeners.delete(listener);
      };
    },

    setEditorMaterialStats(source: (() => EditorMaterialBudget) | null): void {
      editorMaterialStats = source;
    },

    get mode(): PlayerMode {
      return mode;
    },

    get gameMode(): GameMode {
      return gamemode.mode;
    },

    get building(): boolean {
      return builder.active;
    },

    get sky(): Sky {
      return sky;
    },

    city,

    get health(): number {
      return health;
    },

    get drunkenness(): number {
      return drunkenness;
    },

    start(): void {
      if (frameHandle !== null) {
        return;
      }
      window.addEventListener('resize', onResize);
      onResize();
      previousMs = null;
      frameHandle = requestAnimationFrame(frame);
    },
    dispose(): void {
      if (frameHandle !== null) {
        cancelAnimationFrame(frameHandle);
        frameHandle = null;
      }
      window.removeEventListener('resize', onResize);
      frameListeners.clear();
      animator?.dispose();
      chat.dispose();
      hud.dispose();
      trash.dispose();
      car.dispose();
      // Before the budget: the loader evicts through it, and a disposed budget would leave
      // every resident tile's geometry on the GPU with nothing left holding a handle to it.
      bike?.dispose();
      chime.dispose();
      deltaLayer?.dispose();
      contentModels?.dispose();
      facadeModels?.dispose();
      facadeModelsB?.dispose();
      facadeModelsC?.dispose();
      city?.dispose();
      sceneBudget.dispose();
      materials.dispose();
      sky.dispose();
      fly.dispose();
      follow.dispose();
      keyboard.dispose();
      overlay.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      grid.geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

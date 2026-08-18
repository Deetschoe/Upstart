import type { LocalPlayerSnapshot } from '@grandfun/net';
import {
  modelId,
  TILE_SIZE_M,
  tileCoordFromLocal,
  tileIdFromCoord,
  tileOriginLocal,
  type AvatarAppearance,
  type TileCoord,
} from '@grandfun/shared';
import type {
  PlayerId,
  PlayerMovementState,
  VehicleId,
  VehicleSeat,
  VehicleStateEntry,
} from '@grandfun/shared';
import {
  BatchedMesh,
  Fog,
  GridHelper,
  Group,
  InstancedMesh,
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

import { createHandbrakeSound, type HandbrakeSound } from '../audio/handbrake-sound.js';
import { createMixer, type Mixer, type Sound } from '../audio/mixer.js';
import {
  ENGINE_IDLE_RATE,
  FOOTSTEP_FADE_IN_S,
  FOOTSTEP_FADE_OUT_S,
  engineGain,
  engineRate,
  footstepMix,
} from '../audio/motion-sound.js';
import { IMPACTS, IMPACT_DELAY_S, TRASH_HITS, pickVariant, type SoundName } from '../audio/sfx.js';
import { createGodCamera, type GodCamera } from '../camera/god-camera.js';
import { NO_SWAY, dizzySway } from '../camera/dizzy.js';
import { createFollowCamera, type FollowCamera } from '../camera/follow-camera.js';
import { createAnimator, type Animator } from '../character/animator.js';
import {
  AVATAR_CHARACTER_URLS,
  applyAppearance,
  collectMaterialSlots,
  isUntinted,
} from '../character/appearance.js';
import { createCombat, type Combat, type SwingClip } from '../character/combat.js';
import { createCharacterController, type CharacterController } from '../character/controller.js';
import { createFlightBoost, type FlightBoost } from '../character/flight-boost.js';
import { createFlight, type Flight } from '../character/flight.js';
import { loadCharacter, loadClipSet } from '../character/loader.js';
import { damp } from '../core/math.js';
import { createDebugOverlay } from '../debug/overlay.js';
import type { DebugOverlay, EditorMaterialBudget, SceneDebugStats } from '../debug/overlay.js';
import { builderCommand, createBuilderState, type BuilderState } from '../gameplay/builder.js';
import { helpCommand } from '../gameplay/help.js';
import { sfTourCommand, type SfTourStatus } from '../gameplay/sf-tour.js';
import { summonCarCommand } from '../gameplay/summon-car.js';
import { createTimeOfDayState, timeCommand, type TimeOfDayState } from '../gameplay/time-of-day.js';
import { teleportCommand } from '../gameplay/teleport.js';
import {
  createGameModeState,
  gameModeCommand,
  type GameMode,
  type GameModeState,
} from '../gameplay/gamemode.js';
import { CRAFT_SLOTS, matchRecipe, type Recipe } from '../gameplay/crafting.js';
import { createInventory, type Inventory, type ItemKind } from '../gameplay/inventory.js';
import { nearestInArc } from '../gameplay/melee.js';
import { spawnItemCommands, type SpawnKind } from '../gameplay/spawn-item.js';
import { createTrashField, type TrashField } from '../gameplay/trash.js';
import { createHud, type Hud } from '../hud/hud.js';
import { createInventoryScreen, type InventoryScreen } from '../hud/inventory-screen.js';
import { createKeyboard, STILL_INTENT, type Keyboard, type MoveIntent } from '../input/keyboard.js';
import { createRemotePlayers, remotesCommand, type RemotePlayers } from '../net/remote-players.js';
import { createRemoteVehicles, type RemoteVehicles } from '../net/remote-vehicles.js';
import { createMaterialRegistry, PALETTE, type MaterialRegistry } from '../render/materials.js';
import { createPreviewPass, type PreviewPass } from '../render/preview-pass.js';
import { SceneBudget } from '../render/scene-budget.js';
import { createSky, type Sky } from '../render/sun.js';
import { createDoorChime, type Chime } from '../gameplay/ambience.js';
import { createStreetProps, type StreetProps } from '../gameplay/street-props.js';
import { createBike, type Bike } from '../vehicle/bike.js';
import { createContentModels, type ContentModels } from '../stream/content-models.js';
import { createDeltaLayer, type DeltaLayer } from '../stream/delta-layer.js';
import { createTileLoader, type TileLoader } from '../stream/tile-loader.js';
import { createHttpTileSource } from '../stream/tile-source.js';
import {
  createChat,
  type Chat,
  type ChatCommand,
  type ChatReply,
  type ChatTone,
} from '../ui/chat.js';
import { createMapPanel, type MapPanel, type MapSource } from '../ui/map.js';
import { createAccessibilityState, type AccessibilityState } from '../ui/accessibility.js';
import { createSettingsPanel, type SettingsPanel } from '../ui/settings.js';
import { resolveCarCollision } from '../vehicle/collision.js';
import { resolveWalkerCollision, type Blocker } from '../world/blockers.js';
import {
  BUILDING_KINDS,
  MAX_PLACED_BUILDINGS,
  createPlacedBuildings,
  type PlacedBuildingField,
} from '../world/placed-buildings.js';
import { driveInputFromAxes } from '../vehicle/drive-input.js';
import {
  BOOST_REARM_S,
  FULL_BOOST,
  boostedTuning,
  updateBoost,
  type BoostMeter,
} from '../vehicle/boost-meter.js';
import {
  DEFAULT_VEHICLE_TUNING,
  NEUTRAL_INPUT,
  PARKED_INPUT,
  drunkTuning,
} from '../vehicle/vehicle-math.js';
import { DRIVER_SEAT_OFFSET, createVehicle, type Vehicle } from '../vehicle/vehicle.js';
import { resolveSfWalk } from '../world/sf-heightfield.js';
import { loadSfPreview, type SfPreview } from '../world/sf-preview.js';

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
 * Collision is positional rather than physical, and both movers share it: `world/blockers.ts`
 * pushes the car and the character out of the building footprints this file harvests from
 * resident tiles. Each mover keeps its own cache, because an occupied car is forty metres of
 * building away from wherever the character was left standing.
 *
 * `/sf` suspends all of that and hangs the whole 6.8 km terrain export in the scene instead —
 * see `world/sf-preview.ts`. It is a **second place, not a second world**: the same character,
 * the same follow camera and the same car, moved into a model. While it is up the streamer is
 * frozen, the Mission is hidden, the blocker caches stand down (the model has no footprints,
 * and the two share a coordinate frame), the ground probe casts against the model's meshes,
 * flight is granted whatever the mode says, and every budget in `CLAUDE.md` is knowingly
 * broken until `/sf off` puts all of it back.
 */

export interface RuntimeOptions {
  /** Element the canvas is appended to. */
  readonly container: HTMLElement;
  /**
   * Whether the debug overlay starts visible. Defaults to `false`.
   *
   * It used to default on, from the phase where the overlay was the only evidence the engine
   * was working at all. It is a diagnostic now, and a wall of frame counters is not what a
   * first load should be — `F3` and the settings panel both switch it on in one gesture.
   */
  readonly debugOverlayVisible?: boolean;
  /** Character GLB to load. Defaults to the male reference character. */
  readonly characterUrl?: string;
  /**
   * The player's chosen look, from the character-select screen. Resolves which GLB loads
   * (unless {@link characterUrl} overrides it) and recolours the loaded materials. This
   * is the same appearance the join message carries, so what you see is what they see.
   */
  readonly appearance?: AvatarAppearance;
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
}

/** Where the player's input is going this frame. `passenger` is a seat in a shared car
 * someone else drives: input is ignored except `F`, and the ride is the driver's stream. */
export type PlayerMode = 'onFoot' | 'driving' | 'passenger';

/**
 * The wire half of shared vehicles, installed by the shell per connection — the engine
 * has no socket to speak on, the same split as every other net seam here. Everything the
 * runtime sends is an *intent*; nothing boards until the server's fact echoes back.
 */
export interface VehicleNetPort {
  /** Our relay-assigned id, for recognising our own seat grants among the facts. */
  readonly playerId: PlayerId;
  /** Propose a spawn (or a re-park of our owned car) at this pose. `y` advisory. */
  spawn(x: number, y: number, z: number, headingRad: number): void;
  /** Ask for a seat. Answered by a `vehicle_seat` fact or a targeted deny. */
  enter(vehicleId: VehicleId, seat: VehicleSeat): void;
  /** State that we stepped out. Leaving needs no arbitration; we exit immediately. */
  unseat(vehicleId: VehicleId): void;
}

/**
 * Shared cars, as the shell drives them: the `apply*` methods are the server's facts —
 * our own echoes included, which is when the local player actually boards — and
 * {@link SharedVehicles.attach} installs the port intents leave through. While no port
 * is attached the game is offline and the one local car behaves exactly as it always has.
 */
export interface SharedVehicles {
  attach(port: VehicleNetPort): void;
  /** Connection gone: revert to the offline car, stepping out of any remote-driven seat. */
  detach(): void;
  applySpawn(vehicleId: VehicleId, x: number, y: number, z: number, headingRad: number): void;
  applySeat(vehicleId: VehicleId, seat: VehicleSeat, playerId: PlayerId): void;
  applyUnseat(vehicleId: VehicleId, playerId: PlayerId): void;
  applyDespawn(vehicleId: VehicleId): void;
  applyCatchUp(entries: readonly VehicleStateEntry[]): void;
}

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
  /**
   * Other players' avatars.
   *
   * Ticked from the frame loop with `Date.now()`, which is the clock relay snapshots are
   * stamped on. The shell owns the socket — `packages/engine` has no business opening one —
   * and feeds this `push`, `setRoster` and `remove`; {@link RemotePlayers.positions} is what
   * it hangs name tags off. Idle and free until the first snapshot arrives: no character GLB
   * is fetched for a solo session.
   */
  readonly remotePlayers: RemotePlayers;
  /**
   * Shared cars: the seat table's client half and the boarding/exit flow. The shell owns
   * the socket and wires it through {@link SharedVehicles.attach}; offline this is inert
   * and the pre-parked local car behaves as it always has.
   */
  readonly vehicles: SharedVehicles;
  /**
   * Where the local player is and what they are doing, in the wire's own shape.
   *
   * `null` until the character has loaded — before that there is nothing worth
   * broadcasting. The returned object is **reused between calls** (this runs every frame
   * against a ~0 MB/min heap budget): read it or copy it, never retain it.
   *
   * Velocity is the controller's real velocity — heading, ground speed and vertical rate —
   * not a frame difference, so a jump shows its arc on the wire with no divide-by-delta
   * hazard. While driving it is the car's course and speed, and `state` is `driving`;
   * `passenger` arrives when shared cars do. `vehicleId` stays `null` until the car is a
   * shared object with an id that means the same thing in another tab.
   */
  localSnapshot(): LocalPlayerSnapshot | null;
  /**
   * Fires once per swing the local player *starts* — never per contact or per keypress —
   * with the clip the animator is actually playing. The shell forwards these on the event
   * channel; the engine has no socket to put them on itself, the same split as
   * {@link onBuilderChange}.
   *
   * @returns An unsubscribe function.
   */
  onSwing(listener: (clip: SwingClip) => void): () => void;
  /**
   * Fires when a contact frame lands on a *remote player* — the nearest qualifying target
   * under the shared reach-and-arc rule, beating any bag standing further away. The shell
   * forwards these as `hit` claims on the event channel; the engine changes nothing
   * locally, because health is the server's number and the reaction arrives as its fact.
   * Never fires in creative: "damage(): ignored" cuts both ways.
   *
   * @returns An unsubscribe function.
   */
  onPlayerHit(listener: (targetId: PlayerId) => void): () => void;
  /**
   * Fires with every HP the local player's *own mechanics* cost it — the drunk drain, a
   * car hit — so the shell can tell the server-tracked scoreboard what it cannot see.
   * Never fires for damage applied from a server fact; that would echo the server's own
   * bookkeeping back at it.
   *
   * @returns An unsubscribe function.
   */
  onSelfDamage(listener: (amount: number) => void): () => void;
  /**
   * Reconcile local health to the server's number from a `damage` fact. The reaction
   * (`ribHit`, and `death` at zero) plays through the existing path when `react` is true;
   * the shell passes false for the echo of self-reported damage, which the body already
   * felt once. The server's number wins in both directions — drift between local drains
   * and server bookkeeping must not accumulate — except that a bare damage fact never
   * resurrects: only {@link applyNetRespawn} does that.
   */
  applyNetDamage(hp: number, react: boolean): void;
  /** A server `death` fact naming the local player: force health to 0 through the
   * existing path — the death clip, "You died", and the input lock all hang off it. */
  applyNetDeath(): void;
  /**
   * A server `respawn` fact naming the local player: teleport there (ground-probed, like
   * `/tp`), restore full health, stand up and resume input. Inventory untouched — dying
   * keeps your bag, by decision, not omission.
   */
  applyNetRespawn(x: number, z: number): void;
  /**
   * Print a line nobody typed into the chat log — the kill feed's, the toasts' and
   * inbound chat's one surface. `textContent` only. `system` is the default; the shell
   * passes `say` for another player's chat line and `error` for a targeted refusal.
   */
  announce(text: string, tone?: ChatTone): void;
  /**
   * Install (or, with `null`, remove) the network delivery for chat's say lines — see
   * {@link Chat.setSayHandler}. The shell owns the socket, so it installs this on every
   * (re)join and clears it on every drop; while absent, plain chat echoes locally exactly
   * as it always has offline. Commands never reach the handler.
   */
  setChatDelivery(handler: ((text: string) => boolean) | null): void;
  /**
   * Feed the F3 overlay the relay round-trip time, or `null` to drop back to `—`.
   *
   * The engine/net seam for the ping row, agreed once: the shell reads
   * `RelayClient.rttMs` and the overlay only colours it. A setter for the same reason as
   * {@link setEditorMaterialStats} — the connection outlives no runtime and exists later
   * than the overlay.
   */
  setPingSource(source: (() => number | null) | null): void;
  /**
   * The instance spawn, in local metres — the centre of the city's spawn tile, `{x: 0,
   * z: 0}` when no city is streaming. Exposed so the shell can offset the character to
   * its `spawnPointFor` ring slot after the relay's ack, without restating the spawn
   * tile a third time (the relay's combat arbiter is the second).
   */
  readonly spawnPoint: { readonly x: number; readonly z: number };
  /** 0..100. */
  readonly health: number;
  /** 0..1. Rises with every drink, falls slowly on its own. */
  readonly drunkenness: number;
  readonly inventory: Inventory;
  /** Applies damage and plays the hit reaction. Clamped at 0; a solo death still ends in
   * a reload — only a server `respawn` fact revives, via {@link applyNetRespawn}. */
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
 * The whole-city preview `/sf` shows, and the calibration that puts it in the right place.
 *
 * Both are served as files rather than imported. Importing the GLB would put 84 MB through
 * the bundler and into `dist/`, which fails `pnpm check:budget` at 8 MB — see
 * `world/sf-preview.ts`. Nothing fetches either until a player types the command.
 */
const SF_MODEL_URL = '/san_francisco_california_usa.glb';
const SF_GEOREF_URL = '/content/georef/san_francisco_california_usa.json';

/**
 * How high above San Francisco you arrive, in metres.
 *
 * `/sf` used to be an establishing shot: the camera detached, flew three kilometres up, and
 * the character stayed behind in the Mission. It framed the city beautifully and there was
 * nothing to *do* in it. Now the character is put into the model and given flight, so the
 * shot is the one you fly yourself.
 *
 * 250 m is above every roof in the model (Salesforce Tower tops out near 330 m *above sea
 * level*, which is 250 m over the ground it stands on) and low enough that the city reads as
 * streets rather than as a map. Descending to the pavement from here is a few seconds.
 */
const SF_ARRIVAL_HEIGHT_M = 250;

/**
 * How far inside the model's edge an arrival is pulled, in metres.
 *
 * The two worlds share the ENU frame, so `/sf` keeps whatever x/z you were standing at —
 * teleport around the Mission and then type `/sf` and you arrive over that same corner. The
 * clamp is for the case where you are not over the model at all: land exactly on the edge and
 * half the view is the void past it, so 400 m in puts a city block under you either way.
 */
const SF_EDGE_MARGIN_M = 400;

/**
 * The clip planes the preview needs, and why the game cannot simply use them.
 *
 * The game's 0.1–4000 m frustum is sized for a character on a street.
 *
 * 0.5 m near, rather than the 5 m this was while `/sf` was a detached fly-over: the follow
 * camera sits a few metres behind the character's shoulder, and a 5 m near plane cuts the
 * character you are now controlling in half.
 *
 * 3,600 m far — the render distance. The model is 6.8 km on its long side, so this is a
 * little over half of it, which is as much city as is worth paying for: from a street the
 * far half is behind hills, and from the air it is a grey smear that still costs a full
 * pass over its triangles. It also buys back the depth precision the old 20,000 m plane
 * spent, since precision is a *ratio* — 0.5–3,600 is a 7,200 range against 40,000, so the
 * z-fighting between distant coplanar surfaces goes away with it.
 */
const SF_CAMERA_NEAR_M = 0.5;
const SF_CAMERA_FAR_M = 3600;

/**
 * Where the haze starts and ends, in metres, and what colour it is.
 *
 * A far plane with nothing to soften it is a wall: buildings wink out of existence at exactly
 * 3,600 m in a hard arc that follows you around. The fog hides the cut by fading the last
 * fifth of the range into the sky colour, which is also what San Francisco genuinely looks
 * like from a hill. Linear rather than exponential because the near end has to be *clear* —
 * exponential fog with a far enough falloff to hide 3.6 km already tints the street you are
 * standing on.
 */
const SF_FOG_NEAR_M = 2800;
const SF_FOG_FAR_M = 3500;
const SF_FOG_COLOR = 0xa8b4c4;

/** How often the download reports in: every 20%, so five lines rather than a scrolling log. */
const SF_PROGRESS_STEPS = 5;

/**
 * The height that reads as the top of the map's colour ramp in San Francisco.
 *
 * Not the tallest thing in the model, which is a 326 m tower: ramping to that would squash
 * every hill in the city into the bottom fifth of the scale so that two skyscrapers could be
 * told apart. 120 m is a little under the highest ground — Buena Vista is 167 m — so the hills
 * use most of the ramp and downtown saturates white, which is a landmark rather than a loss.
 */
const SF_MAP_RAMP_M = 120;

/**
 * The graticule drawn over San Francisco, in metres.
 *
 * The model has no tile lattice to show, so this is a ruler: at 360 px across a 6.8 km city
 * a block is under three pixels, and without something of known size on the picture there is
 * no way to judge how far away anything is. 500 m is about five blocks.
 */
const SF_MAP_GRID_M = 500;

/**
 * The map window over the streamed city, in metres, and its ramp.
 *
 * The bake is nine tiles — 750 m square — so the whole world would fit on screen. It is
 * windowed anyway, because what a player wants from `M` in the Mission is the block they are
 * standing on and which way the street runs, and 600 m shows that at a legible scale while
 * still holding more than the streamer keeps resident. The ramp is 40 m because these
 * buildings are 3–30 m and a ramp sized for San Francisco's hills would draw every one of
 * them the same shade of blue.
 */
const CITY_MAP_WINDOW_M = 600;
const CITY_MAP_RAMP_M = 40;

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
 * Three drinks reach the top. Sobering up from full takes **three and a half minutes**, up from
 * eighty seconds: at the old rate a drink was over before the drunk clip set had finished
 * downloading, and the state read as a stumble rather than as a decision. Long enough now that
 * you make travel plans around it — the drunk car is a different car, and the camera is a
 * problem you have to drive through.
 */
const DRUNK_PER_DRINK = 0.34;
const DRUNK_DECAY_PER_S = 0.0048;
/** Hysteresis again: the drunk gait engages higher than it disengages, so hovering on the
 * threshold does not swap the whole locomotion set several times a second. */
const DRUNK_ONSET = 0.3;
const DRUNK_RELEASE = 0.2;
/**
 * HP per second at full drunkenness, scaled down as it wears off. Being drunk is bad for you —
 * that is the design, not a punishment bolted on afterwards.
 *
 * Cut with the decay rate, not left alone. The cost of a bender is the *integral*: at 1.4 HP/s
 * over the old eighty-second decay it was about 58 HP, most of a health bar. Tripling the
 * duration at that rate would have made a third drink fatal on its own, which turns "live with
 * it" into "do not touch it". 0.48 over the new curve is 50 HP — the same bill, spread over
 * three and a half minutes instead of eighty seconds, and survivable if you eat.
 */
const DRUNK_DAMAGE_PER_S = 0.48;
/**
 * Multiplier on the character's speed while drunk — read off the clips, not chosen by taste.
 *
 * The drunk locomotion is authored at 0.63 m/s walking and 1.31 running. Against a sober top
 * speed of 4.2 the old 0.42 put the character at 1.76 m/s, which is above *both*: the walk
 * cycle ran pinned at its 1.9 rate ceiling with the feet sliding half a metre a second to
 * keep up, and it never reached the run clip at all, because the animator's crossover is
 * authored for the sober set. It read as a drunk on fast-forward.
 *
 * 0.23 puts an unsprinting drunk at 0.97 m/s — the walk cycle at 1.53, a hurried stagger —
 * and a sprinting one at 1.47, comfortably past the drunk crossover, so `drunkRunForward`
 * plays at 1.12. Both clips run near the pace they were animated at.
 *
 * **The band this can live in is narrow, and it is set by the animator rather than by taste.**
 * `START_DRUNK_RUNNING_MPS` is 1.05, and the unsprinting speed is `RUN_SPEED_MPS × scale`, so
 * anything at or above 0.25 makes a drunk *walk* cross into the run clip and the stagger is
 * gone entirely. From below, `SPRINT_SPEED_MPS × scale` has to clear that same 1.05 or the
 * sprint never reaches the run clip, which puts the floor at 0.164. 0.23 sits high in the
 * usable band: it is the 28% the drunk walk was asked to gain, and there is no more room
 * above it that does not cost the animation.
 *
 * It is still slow, and that is still the point: this is the cost of drinking, and the car is
 * the way around it.
 */
const DRUNK_SPEED_SCALE = 0.23;

/**
 * Reach for the boarding key, measured from the car's **body**, not its centre.
 *
 * Centre distance is the wrong measure for a 4.4 m long car: the same 3.5 m radius that is
 * generous at the door is barely past the bumper at the nose, so walking up to the front of
 * the car and pressing the key did nothing for no visible reason.
 */
const VEHICLE_ENTER_REACH_M = 1.6;

/**
 * How far in front of the player a new building lands, beyond its own half-footprint.
 *
 * Measured from the edge rather than from the centre so a spire and a shed both appear the
 * same distance away, instead of the tower arriving with its wall inside the player's chest.
 */
const BUILD_CLEARANCE_M = 2.5;

/**
 * How far an adjustment will look for something to adjust.
 *
 * Generous, because the building you just placed is the one you want to turn, and after the
 * clearance above plus a 16 m block that centre is already 10 m away. Nothing here is
 * destructive without an undo — `X` removes, and stepping back is how you aim at a different
 * one — so a reach that occasionally grabs a neighbour is cheaper than one that grabs nothing.
 */
const BUILD_ADJUST_REACH_M = 40;

/** A twelfth of a turn per press: eight taps to face a building down the cross street. */
const BUILD_ROTATE_STEP_RAD = Math.PI / 12;
/** Twenty per cent per press, against the 0.4–4 clamp `placed-buildings.ts` enforces. */
const BUILD_SCALE_STEP = 0.2;

/**
 * Where the driver sits, in car-local metres. Moved to `vehicle/vehicle.ts` and imported,
 * because the remote assembly derives a car's pose from its driver's wire transform with
 * the same numbers — restating them here is how fists stop lining up with glass.
 */
const SEAT_OFFSET = DRIVER_SEAT_OFFSET;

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
    debugOverlayVisible = false,
    appearance,
    characterUrl = appearance === undefined
      ? DEFAULT_CHARACTER_URL
      : AVATAR_CHARACTER_URLS[appearance.avatarId],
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
  // A drag has to start somewhere, and a drag that starts on a selectable element selects
  // text — every one of them the pointer crosses, all the way across the HUD and the editor's
  // panels, in browser blue. That is what a box select over the city looks like without this,
  // and what a right-drag to look looks like too. Selection is anchored at the origin of the
  // gesture, so refusing it here is enough for anything that begins on the canvas. The
  // WebKit prefix is not decoration: Safari only unprefixed this property recently, and
  // "browser-first" in CLAUDE.md means the browser people actually have.
  renderer.domElement.style.userSelect = 'none';
  renderer.domElement.style.setProperty('-webkit-user-select', 'none');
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

  // The registry every material in the game comes out of, built before the sky because the
  // sky is now the first thing that asks it for one. It is a hard cap of twenty; see
  // `render/materials.ts`.
  const materials: MaterialRegistry = createMaterialRegistry();

  // The sky, the sun, the fill and the fog, all from one module — and the sun is San
  // Francisco's real one, positioned from the wall clock. This replaces the fixed
  // directional light and flat ambient this file used to carry: those were a second,
  // divergent lighting setup living alongside `createSky`, which the bench already used,
  // and two of them is one too many.
  //
  // Handing it the registry is what turns on the *drawn* sky — dome, sun disc, stars,
  // clouds. The bench omits it and keeps the flat background, so the sky's frame cost stays
  // a line item that can be measured with it and without it.
  const sky: Sky = createSky(scene, { renderer, materials });
  // There is now a city to fit the shadow frustum to, which is what this was waiting for.
  // The budget is one realtime shadow caster and `Sky` is the only thing that spends it.
  sky.setShadowsEnabled(true);

  const player = new Group();
  scene.add(player);

  const controller: CharacterController = createCharacterController(player);
  const combat: Combat = createCombat();
  // Built here rather than lazily on the first sound, because the fetches want to be in flight
  // during the character load rather than starting the first time you throw a punch. It makes
  // no sound of its own until a gesture resumes the context — see `audio/mixer.ts`.
  const mixer: Mixer = createMixer();
  const handbrakeSound: HandbrakeSound = createHandbrakeSound();
  const flight: Flight = createFlight();
  const flightBoost: FlightBoost = createFlightBoost();
  const keyboard = createKeyboard();
  /**
   * Read from `localStorage` and from the OS's reduced-motion preference before anything is
   * built, so the first frame already obeys them. A player who needs the sway off must never
   * see it at all, not see it and then watch it stop.
   */
  const accessibility: AccessibilityState = createAccessibilityState();
  const follow: FollowCamera = createFollowCamera({ camera, domElement: renderer.domElement });

  /**
   * Pushes the two settings that are *held* by something else into the thing that holds them.
   *
   * `reduceMotion` is absent because it is read fresh each frame where the sway is decided —
   * there is nothing to push. These two are state inside the camera and the keyboard, so they
   * have to be written on boot and again whenever the panel moves.
   */
  function applyAccessibility(): void {
    follow.setLookSensitivity(accessibility.lookSensitivity);
    keyboard.setSprintToggle(accessibility.sprintMode === 'toggle');
  }

  applyAccessibility();
  const unsubscribeAccessibility = accessibility.onChange(applyAccessibility);
  // Both cameras drive the same `PerspectiveCamera`, and exactly one of them is enabled at
  // a time. Sharing the object rather than swapping between two is what keeps entering
  // builder mode from disturbing anything else that reads the camera.
  //
  // `groundHeightAt` is a hoisted function declaration further down this file, wrapped rather
  // than passed so the reference is resolved when the camera samples it — by which point the
  // terrain, the city and any `/sf` preview have all had their say about what the ground is.
  const god: GodCamera = createGodCamera({
    camera,
    domElement: renderer.domElement,
    groundHeightAt: (x, z) => groundHeightAt(x, z),
  });

  // One car, parked a few metres away, so driving is reachable without a spawn system.
  // The budget is constructed here because this file owns the scene; `createVehicle`
  // deliberately leaves its root unparented for the caller to place.
  const sceneBudget = new SceneBudget(scene);

  // The city. `null` when streaming is switched off, which is a supported configuration
  // rather than a failure — the bench harness runs that way on purpose.
  const city: TileLoader | null =
    cityBaseUri === null
      ? null
      : createTileLoader({
          // Resolved against the page, because `createHttpTileSource` documents `baseUri`
          // as the one absolute URI in the system and enforces it. The default is written
          // as the path `/bake/` so that it reads as a route rather than a host, and a
          // path is exactly what `new URL(x, base)` will not accept as a base.
          source: createHttpTileSource({ baseUri: new URL(cityBaseUri, location.href).href }),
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
  /**
   * The whole city, when a player has asked for it. `null` the rest of the time, which is
   * every frame of an ordinary session — see `world/sf-preview.ts` for why it can never be
   * anything else.
   *
   * Declared up here, well above the rest of the `sf*` state it belongs with, because the
   * height probe below reads it and the spawn teleport calls that probe while this function
   * is still running. A `let` further down the body is in its temporal dead zone at that
   * point, and the whole runtime dies before the first frame with nothing on screen. The
   * compiler cannot see it: the read is inside a function, so it is legal until it is run.
   */
  let sfPreview: SfPreview | null = null;

  /**
   * Where the character stood at the end of the last frame, for San Francisco's wall slide.
   *
   * The heightfield resolver needs somewhere known-good to fall back to, and the pose it is
   * handed is the *proposed* one. The city's blocker resolver does not need this because it
   * pushes out of a footprint it can measure; a grid cell only knows it is too tall.
   *
   * Declared beside `sfPreview` for the same reason it is: the spawn teleport runs while this
   * function is still executing, and a `let` further down would be in its dead zone.
   */
  const sfWalkFrom = { x: 0, z: 0 };

  /**
   * Whether a tile object is something a car can be standing on.
   *
   * Tiles come in three buckets — see `stream/tile-mesh.ts`. Ground, roads and kerbs are
   * merged into one plain `Mesh`; every building is an instance of a `BatchedMesh`; props
   * are an `InstancedMesh`. Only the first is a driving surface, and identifying it by what
   * it is *not* follows the bucket rule rather than a name that a re-bake could change.
   */
  function isDrivableSurface(object: Object3D): boolean {
    return !(object instanceof BatchedMesh) && !(object instanceof InstancedMesh);
  }

  function groundHeightAt(x: number, z: number): number {
    return probeHeightAt(x, z, null);
  }

  /**
   * Street height under a point, ignoring anything a car cannot be parked on.
   *
   * The character's probe deliberately counts a rooftop — walk onto a roof and you are on
   * it. A car is placed on this probe every frame, and counting roofs meant that clipping a
   * wall snapped the car up to roof height and drew it through the building on the way.
   * Restricting the cast to the merged ground bucket keeps it on the street it is on.
   *
   * Collision (below) is what stops the car reaching a footprint at all. This probe is still
   * the ground-bucket one, because the two failure modes are independent: resolution runs
   * once per step and a car spawned or teleported inside a building has to fall out of it
   * rather than ride its roof while it does.
   */
  function drivableHeightAt(x: number, z: number): number {
    return probeHeightAt(x, z, isDrivableSurface);
  }

  function probeHeightAt(
    x: number,
    z: number,
    accepts: ((object: Object3D) => boolean) | null,
  ): number {
    if (sfPreview !== null) {
      // The model is one bucket, so `accepts` has nothing to select on: a car parked under
      // an overpass is standing on the overpass. That is the same trade the character's
      // probe already makes with rooftops, and there is no second bucket to make it better.
      return sfHeightAt(x, z);
    }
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
    for (const object of tile.scene.objects) {
      if (accepts === null || accepts(object)) {
        groundTargets.push(object);
      }
    }
    // `false`: tile buckets are flat meshes with no children, and a recursive cast would
    // walk every `BatchedMesh` instance for no additional hit.
    const hits = groundRay.intersectObjects(groundTargets, false);
    // Nearest first, which for a downward ray from above every roof is whatever the
    // character is standing on — a rooftop counts, and that is the correct behaviour.
    return hits[0]?.point.y ?? 0;
  }

  /**
   * Buildings the player has put down, which exist in both worlds and in neither bake.
   *
   * On the `'buildings'` material and in one `BatchedMesh`, so a street the player has filled
   * in costs one draw call and no new material — see `world/placed-buildings.ts`. Declared
   * above the blocker caches because they read its revision counter.
   */
  const placed: PlacedBuildingField = createPlacedBuildings(materials.get('buildings'));
  scene.add(placed.mesh);

  /**
   * Building footprints near a mover, refreshed as it travels.
   *
   * Gathered from resident tiles rather than from a physics world, because the tiles *are*
   * the world here and they stream: a blocker set built once at startup would be a set of
   * boxes for a neighbourhood that has since been evicted.
   *
   * `radiusM` and `refreshM` are a pair. Every footprint within `radiusM` is kept, and the
   * list is rebuilt once the mover has travelled `refreshM` from where it was gathered — so
   * the stalest possible list still covers `radiusM - refreshM` around it. That margin is
   * what makes it safe to do this work every few seconds instead of every frame.
   *
   * There is one cache per mover rather than one shared list, because the car and the player
   * are rarely in the same place: an occupied car is 40 m of building away from wherever the
   * character was left standing, and a shared list would be wrong for one of them.
   */
  interface BlockerCache {
    readonly list: readonly Blocker[];
    refresh(x: number, z: number): void;
  }

  function createBlockerCache(radiusM: number, refreshM: number): BlockerCache {
    const list: Blocker[] = [];
    let originX = Number.POSITIVE_INFINITY;
    let originZ = Number.POSITIVE_INFINITY;
    let residentCount = -1;
    let placedRevision = -1;

    /** Keeps `blocker` if any part of it is within `radiusM` of the origin. */
    const consider = (blocker: Blocker): void => {
      // Nearest point of the footprint to the mover, so a long building counts by its
      // wall rather than by whichever corner the box happens to start at.
      const dx = Math.max(blocker.minX - originX, 0, originX - blocker.maxX);
      const dz = Math.max(blocker.minZ - originZ, 0, originZ - blocker.maxZ);
      if (dx * dx + dz * dz <= radiusM * radiusM) {
        list.push(blocker);
      }
    };

    return {
      list,
      refresh(x: number, z: number): void {
        // The model carries no footprints — the baked blockers come from tiles, and the two
        // worlds share a coordinate frame, so a stale Mission list would put invisible walls
        // across San Francisco streets a kilometre from any of the buildings they belong to.
        // `-1` rather than an early return, because the player's *own* buildings travel with
        // them into the preview and are the one thing here that is real in both places.
        const baked = sfPreview === null ? city : null;
        // Residency is in the condition because a tile can arrive under a stationary mover —
        // distance alone would leave it standing inside a block that has just streamed in.
        // `residency.counts()` rather than `stats()`: both are O(1), but this is on the
        // walking path now and `stats()` allocates a second object per frame to get here.
        const resident = baked === null ? -1 : baked.residency.counts().resident;
        if (
          Math.hypot(x - originX, z - originZ) < refreshM &&
          resident === residentCount &&
          // For exactly the same reason residency is here: a building the player drops at
          // their own feet has to become solid this frame, and they have not moved a metre.
          placed.revision === placedRevision
        ) {
          return;
        }
        originX = x;
        originZ = z;
        residentCount = resident;
        placedRevision = placed.revision;

        list.length = 0;
        if (baked !== null) {
          for (const tile of baked.tiles()) {
            for (const blocker of tile.scene.blockers) {
              consider(blocker);
            }
          }
        }
        for (const blocker of placed.blockers) {
          consider(blocker);
        }
      },
    };
  }

  // 40 m against a 2.2 m half-length and a half-metre step at 20 m/s.
  const carBlockers = createBlockerCache(40, 20);
  // Tighter, because a character is a third of a metre wide and covers 4.2 m/s — a 12 m
  // margin is over two seconds of running, and the shorter radius keeps the rebuild cheap
  // enough to sit on the walking path as well as the driving one.
  const playerBlockers = createBlockerCache(24, 12);

  /**
   * How wide the character is, for the purpose of not being inside a wall.
   *
   * Narrower than the visible shoulders on purpose. A disc sized to the widest part of a
   * body cannot fit through a doorway its own model walks through, and being stopped a
   * shoulder's width short of a wall reads as sticky far more than clipping it does.
   */
  const PLAYER_RADIUS_M = 0.35;

  const car: Vehicle = createVehicle(sceneBudget, materials, {
    startX: spawnX + 6,
    startZ: spawnZ + 4,
    resolvePose: (posture) =>
      resolveCarCollision(
        posture,
        { halfWidthM: CAR_HALF_WIDTH_M, halfLengthM: CAR_HALF_LENGTH_M },
        carBlockers.list,
      ),
  });
  // The glazing is transparent and `depthWrite: false`; casting from it would stamp a solid
  // windscreen-shaped hole into the depth-only shadow pass, which does not know it is glass.
  car.root.traverse((node) => {
    if (node instanceof Mesh) {
      node.castShadow = node.material !== materials.get('car-glass');
    }
  });
  scene.add(car.root);

  // The shared cars everyone agrees on: meshes for every vehicle the relay knows, posed
  // from their drivers' snapshot streams. Same geometry, same registry materials — eight
  // cars add zero new materials and 3 draw calls each. Offline it simply stays empty.
  const remoteVehicles: RemoteVehicles = createRemoteVehicles({
    budget: sceneBudget,
    materials,
    parent: scene,
    groundHeightAt: (x, z) => drivableHeightAt(x, z),
  });

  // The character now walks on terrain rather than on an assumed plane at zero.
  controller.groundHeightAt = groundHeightAt;
  // ...and around buildings rather than up them. The cache is refreshed here rather than in
  // the frame loop because the controller is the only thing that reads it, and refreshing it
  // from the pose it is about to resolve keeps the two from drifting by a frame.
  controller.resolveWalls = (pose, feetY) => {
    if (sfPreview !== null) {
      // San Francisco has no baked footprints — the blockers come from tiles and there is no
      // tile under this. The grid is the only thing that knows a wall is there, and it knows
      // because the ground in front of you is three metres higher than the ground you are on.
      //
      // Skipped while flying, so a roof is something you land on rather than something that
      // stops you at its eaves. This is the same allowance `Blocker.maxY` makes in the city.
      if (controller.flying) {
        return pose;
      }
      // Then the player's own buildings on top of the grid, because those *are* footprints
      // and the heightfield has never heard of them. The cache holds nothing else here, so
      // this is a handful of boxes rather than a neighbourhood.
      const walked = resolveSfWalk(sfPreview.heightfield, sfWalkFrom, pose, feetY, PLAYER_RADIUS_M);
      playerBlockers.refresh(walked.x, walked.z);
      return resolveWalkerCollision(walked, feetY, PLAYER_RADIUS_M, playerBlockers.list);
    }
    playerBlockers.refresh(pose.x, pose.z);
    return resolveWalkerCollision(pose, feetY, PLAYER_RADIUS_M, playerBlockers.list);
  };
  // Placed before the first frame so the streamer's very first `update` is already centred
  // on the Mission and ring 0 loads under the player rather than around the origin.
  controller.teleport(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ);

  // Scattered in a ring so the player is never spawned on top of one, and never has to hunt
  // for the first one either — around the *player*, which it was not. The default centre is the
  // frame origin, which is City Hall: the bags were a kilometre and a half from the Mission
  // spawn, at a height of zero, which in the Mission is eleven metres under the road. They were
  // in the wrong neighbourhood and inside the tarmac, and the effect from the spawn point was a
  // game with no trash in it at all.
  //
  // The height is still wrong on this line and is meant to be: not one tile has streamed in
  // yet, so `groundHeightAt` can only report the placeholder plane. `trash.settle` below fixes
  // it once there is a street to probe.
  const trash: TrashField = createTrashField({ centreX: spawnX, centreZ: spawnZ });
  scene.add(trash.group);
  /** Cleared by the first frame that has a street under it. See {@link TrashField.settle}. */
  let trashSettled = false;

  const inventory: Inventory = createInventory();
  const hud: Hud = createHud(container);
  /**
   * The crafting grid, which is neither the bag nor the world.
   *
   * It lives here rather than inside `Inventory` because an item on the grid is out of the
   * bag: it does not count against capacity, `F` cannot consume it, and the HUD never draws
   * it. Emptied back into the bag on close, so there is no way to leave the game with four
   * drinks stranded in a panel.
   */
  const craft: (ItemKind | null)[] = Array.from({ length: CRAFT_SLOTS }, () => null);
  /** Recomputed only when the grid changes — `matchRecipe` allocates, and `update` is hot. */
  let craftResult: Recipe | null = null;

  /**
   * The item on the cursor: out of its slot, not yet in another one.
   *
   * The hand is what makes one rule cover clicking, dragging and `Enter` — take what is there,
   * or exchange with what you are holding. It is emptied back into the bag when the screen
   * closes, for the same reason the grid is.
   */
  let carried: ItemKind | null = null;

  /** Puts the hand and the grid back in the bag, as far as they fit. Called on close. */
  const clearCraft = (): void => {
    // Items only fail to return if the bag filled while the screen was open, which it cannot
    // do — nothing collects while it is open. Kept where it is if it ever does, rather than
    // deleted, so the worst case is an item the player has to make room for.
    if (carried !== null && inventory.add(carried)) {
      carried = null;
    }
    for (let index = 0; index < craft.length; index += 1) {
      const kind = craft[index] ?? null;
      if (kind !== null && inventory.add(kind)) {
        craft[index] = null;
      }
    }
    craftResult = matchRecipe(craft);
  };

  const inventoryScreen: InventoryScreen = createInventoryScreen(container, {
    onActivate: (region, index) => {
      if (region === 'bag') {
        carried = inventory.exchange(index, carried);
        return;
      }
      if (region === 'craft') {
        const cell = craft[index] ?? null;
        craft[index] = carried;
        carried = cell;
        craftResult = matchRecipe(craft);
        return;
      }
      // The output yields to an empty hand only. Exchanging with it would mean deciding what
      // happens to the item that came off the cursor, and there is no cell for it to go to.
      // A recipe consumes the whole grid by construction — `matchRecipe` matches only when the
      // grid holds exactly its inputs — so taking the result empties every cell.
      if (carried !== null || craftResult === null) {
        return;
      }
      carried = craftResult.output;
      craft.fill(null);
      craftResult = null;
    },
    onSelect: (index) => {
      inventory.select(index);
    },
  });
  /**
   * The character portrait, drawn into the hole in the panel.
   *
   * It has to paint its own background — the hole really is a hole, so without a clear the
   * street the player is standing in shows through the model. Dark, against a panel that is
   * now light grey: the window has to read as a recess, and a pale clear colour would make the
   * portrait a pale rectangle with a pale character in it. This is also the number that used to
   * be indistinguishable from the panel behind it, back when the panel was near-black — the
   * portrait was invisible twice over.
   */
  const previewPass: PreviewPass = createPreviewPass(renderer, 0x1b2029);
  /** The loaded rig, for the portrait. `null` until the GLB arrives — the screen still opens. */
  let characterRoot: Object3D | null = null;
  /** Last frame's screen state, so a close can be detected however it was triggered. */
  let screenWasOpen = false;
  /**
   * The five slots the HUD strip draws, rebuilt in place each frame.
   *
   * In place because this runs sixty times a second against a "heap growth ~0 MB/min" budget,
   * and `slice` would hand the collector a fresh array every frame for a list of five.
   */
  const quickView: (ItemKind | null)[] = [];

  /**
   * Arrow keys, `Enter` and `Escape`, which the game itself has no use for.
   *
   * Its own listener rather than more edges on the keyboard, following `ui/settings.ts`: the
   * one window listener in `input/keyboard.ts` samples *gameplay* intent, and menu navigation
   * is not that. `E` stays on the keyboard's edge so the toggle is sampled with everything
   * else and cannot fire twice in a frame.
   */
  const onInventoryKey = (event: KeyboardEvent): void => {
    if (!inventoryScreen.open || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (inventoryScreen.handleKey(event.code)) {
      // Stops the arrows scrolling the page. It does *not* try to hide the key from the
      // gameplay keyboard — that listener is on the same window and would need
      // `stopImmediatePropagation` — and it does not need to: the frame loop feeds the
      // character `STILL_INTENT` for as long as this screen is open.
      event.preventDefault();
    }
  };
  window.addEventListener('keydown', onInventoryKey);

  const gamemode: GameModeState = createGameModeState();
  const builder: BuilderState = createBuilderState();
  const timeOfDay: TimeOfDayState = createTimeOfDayState();
  // A `Set` rather than an array so an unsubscribe during iteration is safe, which is
  // exactly what the throw-detaches path below does.
  const frameListeners = new Set<(deltaS: number) => void>();
  const swingListeners = new Set<(clip: SwingClip) => void>();
  const playerHitListeners = new Set<(targetId: PlayerId) => void>();
  const selfDamageListeners = new Set<(amount: number) => void>();

  /** The download in flight, and the handle `/sf off` cancels it with. */
  let sfLoad: AbortController | null = null;
  /** The frustum and the fog the preview borrowed, held so leaving gives them back exactly. */
  let sfCameraNear: number | null = null;
  let sfCameraFar: number | null = null;
  let sfFog: Scene['fog'] = null;
  /** Where the character was standing before `/sf`, so `/sf off` puts them back on it. */
  const sfReturnPoint = new Vector3();

  /**
   * Terrain height under a point in the San Francisco model.
   *
   * A grid read. This was a downward raycast, and it was the single worst thing in the game:
   * the export's 47 meshes are split by material rather than by place, so each one spans most
   * of the city, a world-space box prefilter rejects almost none of them, and every probe cost
   * 58–92 ms against 1.59 M triangles. The runtime takes two a frame — the character and the
   * car — so `/sf` ran at about five frames a second, and a descent at five frames a second
   * is what "falling through the floor" looked like. See `world/sf-heightfield.ts`.
   */
  function sfHeightAt(x: number, z: number): number {
    return sfPreview === null ? 0 : sfPreview.heightfield.heightAt(x, z);
  }

  /**
   * Hands the mouse to whichever camera should have it.
   *
   * Exactly one camera owns the mouse. Both listen on the same canvas and pointer lock is a
   * single global claim, so leaving the loser enabled means one camera releasing a lock the
   * other just took.
   *
   * `/build` is the only thing that detaches now. `/sf` used to, and that was the whole
   * problem with it: the camera flew over San Francisco while the character stood in the
   * Mission, so there was a city and no way to be in it. The model is a place you are put
   * into now, over the follow camera, like anywhere else.
   */
  function applyCameraOwner(): void {
    god.setEnabled(builder.active);
    follow.setEnabled(!builder.active);
  }

  /**
   * Builder mode holds no pointer lock. Enforced here rather than assumed.
   *
   * `applyCameraOwner` disables the follow camera, and that camera exits any lock it is
   * holding — but only one it is *holding*. `requestPointerLock` resolves asynchronously, so a
   * request made a moment earlier is still in flight when the swap happens,
   * `document.pointerLockElement` is still null, and the exit finds nothing to release. The
   * grant then lands inside builder mode, where the cursor *is* the interface: under a lock it
   * is hidden and `clientX`/`clientY` freeze at the pixel the lock was taken on, so every
   * orbit delta and every pick coordinate reads zero.
   *
   * Chat's submit ordering closes the path that caused this. This closes the invariant, so no
   * later path can reopen it. Worth both: the fault is a race, so it is intermittent, and an
   * intermittently dead camera is not a thing to leave resting on one call site's ordering.
   */
  const onPointerLockChange = (): void => {
    if (builder.active && document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
  };
  document.addEventListener('pointerlockchange', onPointerLockChange);

  builder.onChange((active) => {
    if (active) {
      // Looking down at where the character is standing, keeping the heading the follow camera
      // had. Not at the follow camera's *position*: an overhead camera dropped at eye height
      // is looking at a wall, and the first thing the player would have to do is fly out of
      // the building they were standing next to. The place you were is the place you want to
      // build, so that is the point it rises above.
      god.focusOn(
        player.position.x,
        groundHeightAt(player.position.x, player.position.z),
        player.position.z,
        follow.yawRad,
      );
    }
    applyCameraOwner();
  });

  /**
   * Shows or hides the streamed city.
   *
   * Called every frame while the preview is up rather than once on entry, because a tile
   * whose fetch was already in flight parents itself into the scene afterwards — and arrives
   * visible, inside the model, at the wrong scale.
   */
  function setCityVisible(visible: boolean): void {
    if (city === null) {
      return;
    }
    for (const tile of city.tiles()) {
      for (const object of tile.scene.objects) {
        object.visible = visible;
      }
    }
  }

  function showSfPreview(preview: SfPreview): void {
    sfPreview = preview;
    scene.add(preview.root);

    sfCameraNear = camera.near;
    sfCameraFar = camera.far;
    camera.near = SF_CAMERA_NEAR_M;
    camera.far = SF_CAMERA_FAR_M;
    camera.updateProjectionMatrix();

    // The city's own fog is the LOD system for a 750 m bake and it is 90% opaque at 1.9 km,
    // so over a 6.8 km model it is not atmosphere, it is a wall. Swapped rather than re-tuned:
    // `sky` owns that object and keeps updating its colour, so leaving hands back the one the
    // sky has been maintaining all along, untouched.
    //
    // What replaces it is the render distance made visible. Something has to stand where the
    // far plane cuts, or the last fifth of the city pops in and out along an arc that follows
    // the camera.
    sfFog = scene.fog;
    scene.fog = new Fog(SF_FOG_COLOR, SF_FOG_NEAR_M, SF_FOG_FAR_M);

    // The trash goes. Its bags and its dropped food are at Mission coordinates, and left
    // visible they would hang in the air over a San Francisco that has no bins in it. The
    // car stays: it is grounded on whatever terrain is under it every frame, so it simply
    // parks itself on the model — and `/car` is how you get it to wherever you land.
    trash.group.visible = false;
    ground.visible = false;
    grid.visible = false;

    // You cannot arrive flying while sitting in a car, and stepping out into the Mission
    // first is harmless: the teleport two lines down is where the character actually goes.
    // A shared seat is handed back properly — the room must not see us seated in a car
    // while we fly over San Francisco.
    if (mode === 'driving') {
      exitVehicle();
      releaseSharedDrive();
    } else if (mode === 'passenger') {
      exitPassenger(true);
    }

    // Both worlds are the same ENU frame, so arriving keeps the block you were standing on
    // and leaving puts you back on it.
    sfReturnPoint.copy(player.position);
    const { bounds } = preview;
    const x = clampToRange(player.position.x, bounds.minX, bounds.maxX, SF_EDGE_MARGIN_M);
    const z = clampToRange(player.position.z, bounds.minZ, bounds.maxZ, SF_EDGE_MARGIN_M);
    controller.teleport(x, sfHeightAt(x, z) + SF_ARRIVAL_HEIGHT_M, z);
    // Granted rather than offered. Survival cannot fly and this is survival, but a character
    // dropped 250 m over San Francisco with no way to slow down is a character who arrives as
    // a crater — `mayFly` is widened for as long as the model is up, in the frame loop.
    flight.start();
    applyCameraOwner();
  }

  /** `value` pulled inside `[min, max]` by at least `marginM`, for a range wider than two of them. */
  function clampToRange(value: number, min: number, max: number, marginM: number): number {
    const low = min + marginM;
    const high = max - marginM;
    return low >= high ? (min + max) / 2 : Math.min(high, Math.max(low, value));
  }

  function leaveSfPreview(): void {
    sfLoad?.abort();
    sfLoad = null;
    if (sfPreview === null) {
      return;
    }
    sfPreview.dispose();
    sfPreview = null;

    if (sfCameraNear !== null && sfCameraFar !== null) {
      camera.near = sfCameraNear;
      camera.far = sfCameraFar;
      camera.updateProjectionMatrix();
      sfCameraNear = null;
      sfCameraFar = null;
    }
    // The preview's own fog is a plain value object with nothing to free; dropping the
    // reference is the whole of its cleanup.
    scene.fog = sfFog;
    sfFog = null;

    // Back on the block you typed `/sf` from. Without this you would be returned to San
    // Francisco's coordinates in a bake that only covers nine tiles of the Mission, which is
    // usually a fall through the placeholder plane into nothing.
    controller.teleport(sfReturnPoint.x, sfReturnPoint.y, sfReturnPoint.z);
    // Survival lands the character on the next frame by itself — `mayFly` narrows back and
    // `flight.step` stops. Creative keeps the flight, which is what creative is for.
    if (!gamemode.rules.mayFly) {
      flight.cancel();
      animator?.hold(null);
    }

    trash.group.visible = true;
    setCityVisible(true);
    // Shown rather than left to the frame loop, which only decides between the placeholder
    // plane and a streamed city when there *is* a streamer: with `cityBaseUri: null` nothing
    // would ever turn the reference grid back on, and leaving the preview would drop the
    // player into empty space.
    ground.visible = true;
    grid.visible = true;
    applyCameraOwner();
  }

  function enterSfPreview(): void {
    if (sfLoad !== null || sfPreview !== null) {
      return;
    }
    const load = new AbortController();
    sfLoad = load;
    let announced = -1;

    void loadSfPreview({
      modelUrl: SF_MODEL_URL,
      georefUrl: SF_GEOREF_URL,
      signal: load.signal,
      onProgress: (fraction) => {
        if (fraction === null) {
          return;
        }
        const step = Math.floor(fraction * SF_PROGRESS_STEPS);
        if (step <= announced) {
          return;
        }
        announced = step;
        chat.print({
          tone: 'system',
          text: `San Francisco: ${String(Math.round(fraction * 100))}%`,
        });
      },
    })
      .then((preview) => {
        if (load.signal.aborted) {
          // Cancelled while the last chunk was parsing. Freeing it here is the whole reason
          // the abort path cannot simply forget about the promise.
          preview.dispose();
          return;
        }
        sfLoad = null;
        showSfPreview(preview);
        chat.print({
          tone: 'system',
          text:
            `San Francisco: ${String(preview.triangles.toLocaleString('en-US'))} triangles, ` +
            'over every budget in the game. You are flying — Shift to come down, /car for ' +
            'the car, /sf off to go back to the Mission.',
        });
      })
      .catch((error: unknown) => {
        if (load.signal.aborted) {
          return;
        }
        sfLoad = null;
        chat.print({
          tone: 'error',
          text: error instanceof Error ? error.message : String(error),
        });
      });
  }

  const sfTour = sfTourCommand({
    status: (): SfTourStatus => {
      if (sfPreview !== null) {
        return 'on';
      }
      return sfLoad === null ? 'off' : 'loading';
    },
    enter: enterSfPreview,
    leave: leaveSfPreview,
  });

  // The same GLB the local player uses, and the same one-download rule: nothing is fetched
  // until a snapshot for somebody else arrives. `seats` is the rigid assembly: a remote
  // driver's stream moves the shared car, and remote passengers are drawn on it.
  const remotePlayers: RemotePlayers = createRemotePlayers({
    scene,
    materials,
    characterUrl,
    drunkClipsUrl,
    seats: remoteVehicles,
  });

  const builtInCommands: readonly ChatCommand[] = [
    gameModeCommand(gamemode),
    sfTour,
    teleportCommand({
      spawnX,
      spawnZ,
      // `/tp sf` is the guess everyone makes before finding `/sf`, and it used to answer
      // "not a position". Both spellings now open the same world.
      places: new Map([['sf', (): ChatReply => sfTour.run([])]]),
      target: {
        position: () => ({ x: player.position.x, z: player.position.z }),
        moveTo: (x, z) => {
          // Placed on the ground rather than at the height it was standing at: teleporting
          // across the Mission's 30 m of relief otherwise either buries the character in a
          // hillside or drops it from the sky.
          controller.teleport(x, groundHeightAt(x, z), z);
        },
        built: (x, z) =>
          city !== null && city.tile(tileIdFromCoord(tileCoordFromLocal({ x, y: 0, z }))) !== null,
      },
    }),
    builderCommand(builder),
    timeCommand({ state: timeOfDay }),
    remotesCommand(remotePlayers),
    summonCarCommand({
      player: () => ({
        x: player.position.x,
        z: player.position.z,
        // The controller's heading, not the camera's: the car should be where the body is
        // pointing, which is where it will walk when you let go of the mouse.
        facingRad: controller.headingRad,
      }),
      place: (spot) => {
        // Connected, the car is a shared object: `/car` proposes the pose and everyone —
        // the summoner included — parks it on the server's spawn echo, under the id the
        // server assigned. Offline, today's local park, unchanged.
        if (vehicleNet !== null) {
          vehicleNet.spawn(spot.x, drivableHeightAt(spot.x, spot.z), spot.z, spot.headingRad);
          return;
        }
        car.park(spot.x, spot.z, spot.headingRad);
        // Set on the ground immediately rather than waiting for the frame loop, so it is
        // never drawn for one frame at the height of wherever it was summoned from. It goes
        // through `groundY` rather than onto the transform because `park` has already run its
        // own `applyPose`, and the next one would put the car back underground.
        car.groundY = drivableHeightAt(spot.x, spot.z);
      },
    }),
    ...spawnItemCommands({
      player: () => ({
        x: player.position.x,
        z: player.position.z,
        facingRad: controller.headingRad,
      }),
      spawn: (kind: SpawnKind, spot) => {
        // The character's probe, not the car's: a bag dropped on a rooftop belongs on the
        // rooftop you are standing on, which is exactly the case `drivableHeightAt` exists to
        // refuse for a car.
        const groundY = groundHeightAt(spot.x, spot.z);
        if (kind === 'trash') {
          trash.spawnBag(spot.x, spot.z, groundY);
        } else {
          trash.spawnPickup(kind, spot.x, spot.z, groundY);
        }
        mixer.play('placeItem');
      },
    }),
    // Reads `commands` rather than this array, and the difference is the point: it describes
    // the list it is *in*, host commands included. An embedder's command is as real to the
    // player as the engine's, and a help that knows about half of them is worse than none.
    // The closure is what makes that possible — `commands` does not exist yet on this line,
    // and by the time anybody types `/help` it does.
    helpCommand({ commands: () => commands }),
  ];
  const builtInNames = new Set(builtInCommands.map((command) => command.name));
  const commands: readonly ChatCommand[] = [
    ...builtInCommands,
    ...(options.commands ?? []).filter((command) => !builtInNames.has(command.name)),
  ];
  const chat: Chat = createChat({
    mount: hud.chatMount,
    keyboard,
    commands,
    // Only the follow camera, and `requestLock` is a no-op while it is disabled. That is what
    // keeps `/build` typed in chat from ending with a hidden cursor: builder mode wants the
    // arrow on screen, because every editor gesture is a place on the canvas.
    relock: (): void => {
      follow.requestLock();
    },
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
      if (appearance !== undefined && !isUntinted(appearance)) {
        // The replaced materials are this load's own — nothing else references them —
        // so they are disposed the same way `flattenMaterials`' rejects are.
        const replaced = collectMaterialSlots(character.root);
        applyAppearance(character.root, appearance);
        for (const material of replaced) {
          material.dispose();
        }
      }
      player.add(character.root);
      characterRoot = character.root;
      animator = createAnimator(character.root, character.clips);
      if (character.unrecognised.length > 0) {
        console.warn(
          `Character exported clips with no runtime binding: ${character.unrecognised.join(', ')}`,
        );
      }
    },
  );

  let mode: PlayerMode = 'onFoot';
  /** The wire, when connected. `null` is the offline game, exactly as it always was. */
  let vehicleNet: VehicleNetPort | null = null;
  /** The shared vehicle the local player drives. The local drivable `car` is its body on
   * this screen; the pooled mesh for the id is hidden so there is never a ghost twin. */
  let sharedDriveId: VehicleId | null = null;
  /** The shared vehicle the local player rides in as a passenger. */
  let sharedPassengerId: VehicleId | null = null;
  let health = MAX_HEALTH;
  let drunkenness = 0;
  /** The drunkenness and the boost state the car's current tuning was built for. See `retuneCar`. */
  let carTunedAt = 0;
  let carTunedBoost = false;
  /**
   * Twenty seconds of boost, spent by holding `Space`. See `vehicle/boost-meter.ts`.
   *
   * Runtime state rather than vehicle state: it belongs to the driver, not to the car, and it
   * refills while they are out of it.
   */
  let boost: BoostMeter = FULL_BOOST;
  /**
   * Smoothed "how hard is the character running", for the drunk camera.
   *
   * Smoothed rather than read straight off `sprinting`, because the sway is an amplitude and
   * `sprinting` is a boolean: switching it directly steps the roll by three quarters of its
   * range in one frame, which is the horizon *snapping* rather than the character speeding up.
   */
  let exertion = 0;
  let elapsedS = 0;
  let lastPunchAtS = Number.NEGATIVE_INFINITY;
  let lastCarHitAtS = Number.NEGATIVE_INFINITY;
  /** Which entry of `BUILDING_KINDS` the build key places. Stepped by `[` and `]`. */
  let buildingChoice = 0;
  /** Set on the first drink and never cleared, so the megabyte is fetched at most once. */
  let drunkClips: Promise<void> | null = null;

  /**
   * The three sounds that are states rather than events, and the two variant memories.
   *
   * A loop handle is `null` when that state is not current — walking while stopped, the engine
   * while on foot — so "is it running" and "the thing to talk to" are one question. The `last`
   * fields are what {@link pickVariant} avoids repeating; they persist for the session, so the
   * first punch of a fight does not repeat the last punch of the previous one.
   */
  let footsteps: Sound | null = null;
  let engine: Sound | null = null;
  let handbrake: Sound | null = null;
  let lastImpact: SoundName | null = null;
  let lastTrashHit: SoundName | null = null;

  /** Plays one of a set, remembering the pick so the next one differs. */
  function playVariant(
    variants: readonly SoundName[],
    last: SoundName | null,
    delayS: number,
  ): SoundName | null {
    const pick = pickVariant(variants, last, Math.random());
    if (pick !== null) {
      mixer.play(pick, delayS > 0 ? { delayS } : {});
    }
    return pick;
  }

  /** Starts, stops and paces the walking loop from how fast the character is actually moving. */
  function updateFootstepSound(): void {
    // Driving is not walking, and neither is being dead. Both leave `speedMps` at whatever it
    // last was, so the mix has to be gated on the mode rather than only on the number.
    const moving = mode === 'onFoot' && health > 0;
    const mix = footstepMix(moving ? controller.speedMps : 0, controller.grounded);
    if (!mix.playing) {
      footsteps?.stop(FOOTSTEP_FADE_OUT_S);
      footsteps = null;
      return;
    }
    footsteps ??= mixer.loop('walking', { fadeInS: FOOTSTEP_FADE_IN_S, rate: mix.rate });
    // Glided rather than stepped: the rate moves with the gait every frame, and a discontinuity
    // on a running buffer is audible as a click even when the change itself is tiny.
    footsteps.setRate(mix.rate);
  }

  /**
   * Runs the handbrake's one-shot-that-can-be-held. The timing is `audio/handbrake-sound.ts`;
   * this is the half that owns the node.
   *
   * `play` rather than `loop`, which is the whole design: the clip ends on its own, and the
   * wind-down is a rate and a gain applied to it while it does. Nothing here restarts it.
   */
  function updateHandbrakeSound(deltaS: number, held: boolean): void {
    const step = handbrakeSound.step(deltaS, held);
    if (step.started) {
      handbrake = mixer.play('carHandbrake');
      return;
    }
    if (step.stopped) {
      handbrake?.stop(step.fadeS);
      handbrake = null;
      return;
    }
    if (step.sounding && handbrake !== null) {
      handbrake.setRate(step.rate);
      handbrake.setGain(step.gain, 0.05);
    }
  }

  /**
   * @param reaction Whether to play the hit clip. Off for damage that arrives continuously —
   * the drunk drain would otherwise restart `ribHit` every frame, which is not a character
   * being hurt, it is a character having a seizure.
   */
  /** True while a server fact is being applied, so {@link applyDamage} does not report it
   * back to the server as self-damage — an echo loop with a scoreboard at the end. */
  let applyingNetFact = false;
  /** True between a server `death` and its `respawn`, so the death prompt promises the
   * respawn that is actually coming instead of telling the player to reload past it. */
  let netRespawnPending = false;

  function applyDamage(amount: number, reaction: boolean): void {
    // Creative is invulnerable at the single choke point every damage source already goes
    // through — the car, the drunk drain, and `runtime.damage()` — rather than at each of
    // them, so a source added later cannot forget to ask.
    if (amount <= 0 || health <= 0 || gamemode.rules.invulnerable) {
      return;
    }
    const before = health;
    health = Math.max(0, health - amount);
    // Local damage the server cannot see is reported so the server-tracked scoreboard and
    // the HUD stay one number. The listeners see the *deducted* HP, clamp included.
    if (!applyingNetFact && health < before) {
      for (const listener of selfDamageListeners) {
        listener(before - health);
      }
    }
    if (health === 0) {
      animator?.play('death');
      // The death clip has the body now; a queued or mid-flight swing has nothing left to
      // protect, exactly as the jump's takeover reasons.
      combat.cancel();
    } else if (reaction) {
      animator?.play('ribHit');
    }
  }

  /** The server's number wins, both directions — except a damage fact never resurrects. */
  function reconcileHealth(hp: number, react: boolean): void {
    if (hp < health) {
      applyingNetFact = true;
      applyDamage(health - hp, react);
      applyingNetFact = false;
      return;
    }
    if (health > 0 && hp > health) {
      health = Math.min(MAX_HEALTH, hp);
    }
  }

  function heal(amount: number): void {
    if (health > 0) {
      health = Math.min(MAX_HEALTH, health + amount);
    }
  }

  // Narrower than `ItemKind` on purpose: a building is carried in the same slots and is not
  // food, and the `else` branch below would otherwise quietly pour one down the player.
  function consume(kind: Exclude<ItemKind, 'building'>): void {
    // No clip plays. Neither pack ships an eat or a drink animation — the closest Mixamo
    // clips ("Drinking", "Drinking Fountain") were never downloaded — so consuming is still
    // instant. It is no longer silent, and the sound is currently carrying the whole beat.
    mixer.play(kind === 'food' ? 'eat' : 'drink');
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

    retuneCar();

    // Running is worse than walking, and this is the number that says so. It follows the
    // controller's own `sprinting` — the *granted* sprint, not the key, so a player holding
    // Shift with no stamina left gets no extra sway for it — and eases across a quarter of a
    // second, which is about how long the character takes to reach the run clip anyway.
    exertion = damp(exertion, controller.sprinting && mode === 'onFoot' ? 1 : 0, 0.25, deltaS);

    // Gated on the `drunk` flag, not on the raw level, so the camera is level again at the
    // exact moment the drunk walk stops. The continuous number takes another forty seconds to
    // reach zero after the gait has been handed back, and a player who is visibly sober
    // watching a horizon that still is not reads that as the camera being broken rather than
    // as a hangover. Sober returns `NO_SWAY` by identity, so it costs nothing per frame.
    const sway = drunk && !accessibility.reduceMotion;
    follow.setSway(sway ? dizzySway(elapsedS, drunkenness, exertion) : NO_SWAY);
  }

  /**
   * Rebuilds the car's tuning from the two things that bend it: how drunk the driver is, and
   * whether the boost is firing.
   *
   * Boost is a boolean, so it rebuilds twice a run. Drunkenness is continuous and is quantised
   * to a percent before it is allowed to allocate — and it is read as the continuous number
   * rather than as the `drunk` flag because the gait can snap between two clip sets, but a car
   * whose steering lock jumped 45% the moment a threshold was crossed reads as the suspension
   * breaking. A percent of the drunk range is far below what a driver can feel, and it keeps a
   * frozen tuning off the heap sixty times a second against a ~0 MB/min budget.
   */
  function retuneCar(): void {
    if (Math.abs(drunkenness - carTunedAt) <= 0.01 && boost.active === carTunedBoost) {
      return;
    }
    carTunedAt = drunkenness;
    carTunedBoost = boost.active;
    // Boost on the outside: drinking multiplies the car it is applied to, and the boost
    // multiplies whatever car you are actually driving. Composed the other way the drunk gains
    // would silently scale the boost as well.
    car.tuning = boostedTuning(drunkTuning(DEFAULT_VEHICLE_TUNING, drunkenness), boost.active);
  }

  function enterCar(): void {
    mode = 'driving';
    mixer.play('carEnter');
    // The engine starts with the door, not with the throttle: an idling car you are sitting in
    // is the sound that tells you the mode changed. `engineGain` keeps it under everything else
    // until you actually pull away.
    engine ??= mixer.loop('carDriving', {
      rate: ENGINE_IDLE_RATE,
      gain: engineGain(0),
      fadeInS: 0.2,
    });
    // Walking cannot survive into a seat. `updateFootstepSound` would catch this on the next
    // frame anyway; stopping here is what keeps the two sounds from overlapping across it.
    footsteps?.stop(FOOTSTEP_FADE_OUT_S);
    footsteps = null;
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
    mixer.play('carExit');
    engine?.stop(0.25);
    engine = null;
    // Stepping out mid-skid leaves the handbrake howling in a car nobody is in, and leaves the
    // press armed so the next drive would start already spent.
    handbrake?.stop(0.1);
    handbrake = null;
    handbrakeSound.cancel();
    animator?.hold(null);
    // Step out to the side, clear of the shell, and hand control back level. A bike is
    // hopped off at the saddle; a car is left by the driver's door.
    const ride = riding === 'bike' && bike !== null ? bike : car;
    const sin = Math.sin(ride.state.headingRad);
    const cos = Math.cos(ride.state.headingRad);
    const offsetX = riding === 'bike' ? 0.8 : 1.6;
    const x = ride.state.x + offsetX * cos;
    const z = ride.state.z - offsetX * sin;
    // On the pavement beside the car, not at `y = 0`. Zero is the placeholder plane's height
    // and nothing else's: the Mission's streets are 9 to 15 m up and San Francisco's run past
    // 80, so stepping out used to drop the character through the world and leave him under it.
    controller.teleport(x, groundHeightAt(x, z), z);
  }

  /**
   * Board a shared car as its driver — always on the server's `vehicle_seat` echo, never
   * on the keypress. The drivable local car is parked exactly where the shared mesh
   * stands and becomes the vehicle's body on this screen; the mesh hides so the id never
   * has a ghost twin. On a promotion (driver vanished mid-ride) this runs while seated
   * as a passenger: the pose it adopts is the last interpolated one, and `park` zeroes
   * the velocity — a car inheriting phantom speed drives off by itself.
   */
  function becomeDriver(vehicleId: VehicleId): void {
    if (sharedDriveId === vehicleId) {
      return;
    }
    const pose = remoteVehicles.poseOf(vehicleId);
    if (pose !== null) {
      car.park(pose.x, pose.z, pose.headingRad);
      // Through `groundY`, after `park`, for the reason the summon path does it: `park`
      // has already run its own `applyPose` at the previous height.
      car.groundY = pose.y;
    }
    remoteVehicles.setHidden(vehicleId, true);
    car.root.visible = true;
    sharedDriveId = vehicleId;
    sharedPassengerId = null;
    if (mode !== 'driving') {
      enterCar();
    }
  }

  /**
   * Step out of a shared car's driver seat: tell the room, and hand the id's body back
   * to the pooled mesh at the exact pose the drivable car stopped at, so nothing jumps.
   */
  function releaseSharedDrive(): void {
    if (sharedDriveId === null) {
      return;
    }
    const vehicleId = sharedDriveId;
    sharedDriveId = null;
    vehicleNet?.unseat(vehicleId);
    remoteVehicles.setHidden(vehicleId, false);
    remoteVehicles.upsert(vehicleId, car.state.x, car.groundY, car.state.z, car.state.headingRad);
    // Online the drivable car has no identity of its own between grants; it waits hidden.
    if (vehicleNet !== null) {
      car.root.visible = false;
    }
  }

  /** Pin the local body to the passenger seat of the car it rides in. */
  function seatLocalPassenger(): void {
    if (sharedPassengerId === null) {
      return;
    }
    const seat = remoteVehicles.seatWorld(sharedPassengerId, 'passenger');
    if (seat === null) {
      return;
    }
    player.position.set(seat.x, seat.y, seat.z);
    player.rotation.set(0, seat.yawRad, 0);
  }

  /** Board as a passenger, on the grant echo: the mirror of {@link enterCar} minus the
   * engine loop — the driver owns the drivetrain, we own the door sound and the pose. */
  function enterPassenger(vehicleId: VehicleId): void {
    sharedPassengerId = vehicleId;
    mode = 'passenger';
    mixer.play('carEnter');
    footsteps?.stop(FOOTSTEP_FADE_OUT_S);
    footsteps = null;
    flight.cancel();
    controller.flying = false;
    animator?.hold('driving');
    seatLocalPassenger();
  }

  /**
   * Step out of the passenger seat onto the street beside the car. `notify` is false when
   * the exit was not the player's choice — a dropped connection — where there is nobody
   * left to tell.
   */
  function exitPassenger(notify: boolean): void {
    const vehicleId = sharedPassengerId;
    sharedPassengerId = null;
    mode = 'onFoot';
    mixer.play('carExit');
    animator?.hold(null);
    if (notify && vehicleId !== null) {
      vehicleNet?.unseat(vehicleId);
    }
    const pose = vehicleId === null ? null : remoteVehicles.poseOf(vehicleId);
    const heading = pose?.headingRad ?? 0;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    // The passenger door is the -x side — the mirror of the driver's exit.
    const offsetX = -1.6;
    const x = (pose?.x ?? player.position.x) + offsetX * cos;
    const z = (pose?.z ?? player.position.z) - offsetX * sin;
    controller.teleport(x, groundHeightAt(x, z), z);
  }

  /**
   * The player's position in car-local metres: `+z` toward the nose, `+x` to the driver's
   * left. Both the hit test and the reach test want this, and neither wants to allocate.
   * Takes a pose rather than reading `car.state`, because shared cars have the same body
   * and the boarding key measures against every one of them.
   */
  const carLocal = { x: 0, z: 0 };
  function toCarLocal(carX: number, carZ: number, headingRad: number): void {
    const dx = player.position.x - carX;
    const dz = player.position.z - carZ;
    const sin = Math.sin(-headingRad);
    const cos = Math.cos(-headingRad);
    carLocal.x = dx * cos - dz * sin;
    carLocal.z = dx * sin + dz * cos;
  }

  /** True when the car is moving fast enough, and overlapping enough, to hurt. */
  function carIsHittingPlayer(): boolean {
    // A hidden car is the online drivable rig waiting for a seat grant — not a body in
    // the street, and not something that can run anyone over.
    if (!car.root.visible || Math.abs(car.state.speedMps) < CAR_HIT_SPEED_MPS) {
      return false;
    }
    toCarLocal(car.state.x, car.state.z, car.state.headingRad);
    return Math.abs(carLocal.x) < CAR_HALF_WIDTH_M && Math.abs(carLocal.z) < CAR_HALF_LENGTH_M;
  }

  /** Distance from the player to the nearest point on a car body at this pose, metres. */
  function bodyDistanceAt(carX: number, carZ: number, headingRad: number): number {
    toCarLocal(carX, carZ, headingRad);
    // Clamp into the box, then measure to the clamped point. Zero anywhere inside it.
    const outX = Math.max(0, Math.abs(carLocal.x) - CAR_HALF_WIDTH_M);
    const outZ = Math.max(0, Math.abs(carLocal.z) - CAR_HALF_LENGTH_M);
    return Math.hypot(outX, outZ);
  }

  /** Distance from the player to the nearest point on the local car's body, in metres. */
  function distanceToCarBody(): number {
    return bodyDistanceAt(car.state.x, car.state.z, car.state.headingRad);
  }

  /** Reused by the reach scan, which runs on the prompt path every frame. */
  const nearestVehicleScratch: { vehicleId: VehicleId; distanceM: number } = {
    vehicleId: 0,
    distanceM: Number.POSITIVE_INFINITY,
  };

  /** The nearest shared car by body distance, or `null` when the world has none. */
  function nearestSharedVehicle(): { vehicleId: VehicleId; distanceM: number } | null {
    nearestVehicleScratch.distanceM = Number.POSITIVE_INFINITY;
    let found = false;
    for (const vehicleId of remoteVehicles.ids()) {
      const pose = remoteVehicles.poseOf(vehicleId);
      if (pose === null) {
        continue;
      }
      const distanceM = bodyDistanceAt(pose.x, pose.z, pose.headingRad);
      if (distanceM < nearestVehicleScratch.distanceM) {
        nearestVehicleScratch.vehicleId = vehicleId;
        nearestVehicleScratch.distanceM = distanceM;
        found = true;
      }
    }
    return found ? nearestVehicleScratch : null;
  }

  /**
   * The client half of the shared-vehicle contract. Facts arrive here from the shell —
   * our own echoes included, which is when the local player actually boards: the grant,
   * not the keypress, is the moment two racing clients cannot both win.
   */
  const sharedVehicles: SharedVehicles = {
    attach(port: VehicleNetPort): void {
      vehicleNet = port;
      sharedDriveId = null;
      sharedPassengerId = null;
      // Cars are shared objects while connected. The pre-parked offline car stands down
      // — vehicle 1, seeded server-side at the same kerb, takes its place — and the
      // drivable rig waits hidden for a driver-seat grant. Connecting mid-drive steps
      // out first: the car under us was never shared and has no id anyone else can see.
      if (mode === 'driving') {
        exitVehicle();
      } else if (mode === 'passenger') {
        exitPassenger(false);
      }
      car.root.visible = false;
    },

    detach(): void {
      vehicleNet = null;
      // A passenger's ride just lost its stream along with the connection: step out
      // where the car is — never sealed into a frozen shell.
      if (mode === 'passenger') {
        exitPassenger(false);
      }
      // A driver keeps driving: the drivable local car *is* the body under them, and it
      // works offline exactly as it always did.
      sharedDriveId = null;
      sharedPassengerId = null;
      remoteVehicles.clear();
      car.root.visible = true;
    },

    applySpawn(vehicleId, x, y, z, headingRad): void {
      if (vehicleId === sharedDriveId) {
        // Our own `/car` re-park echoed back while we sit in the driver's seat: the
        // drivable rig is this id's body, so it is the thing that moves.
        car.park(x, z, headingRad);
        car.groundY = drivableHeightAt(x, z);
        return;
      }
      remoteVehicles.upsert(vehicleId, x, y, z, headingRad);
    },

    applySeat(vehicleId, seat, playerId): void {
      remoteVehicles.setSeat(vehicleId, seat, playerId);
      if (vehicleNet === null || playerId !== vehicleNet.playerId) {
        return;
      }
      if (seat === 'driver') {
        becomeDriver(vehicleId);
      } else if (sharedPassengerId !== vehicleId) {
        enterPassenger(vehicleId);
      }
    },

    applyUnseat(vehicleId, playerId): void {
      remoteVehicles.clearSeat(vehicleId, playerId);
    },

    applyDespawn(vehicleId): void {
      // The server never despawns an occupied car; refusing to forget the one we sit in
      // keeps a malformed or reordered fact from deleting the ground under the player.
      if (vehicleId === sharedDriveId || vehicleId === sharedPassengerId) {
        return;
      }
      remoteVehicles.remove(vehicleId);
    },

    applyCatchUp(entries): void {
      remoteVehicles.applyCatchUp(entries);
      // A replayed catch-up must not resurrect a mesh under the car we are driving.
      if (sharedDriveId !== null) {
        remoteVehicles.setHidden(sharedDriveId, true);
      }
    },
  };

  // Mutated in place each frame and read by the overlay. `LocalPosition` is readonly, and
  // a mutable object satisfies it structurally, so the contract still holds at the
  // boundary while the loop stays allocation-free.
  const cameraPosition = { x: 0, y: 0, z: 0 };

  let editorMaterialStats: (() => EditorMaterialBudget) | null = null;
  /** The shell's `RelayClient.rttMs`, when connected — see {@link Runtime.setPingSource}. */
  let pingSource: (() => number | null) | null = null;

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
        pingMs: pingSource?.() ?? null,
        ...(editor === null ? {} : { editorMaterials: editor }),
      };
    },
  });

  // After the overlay, because it switches it. F3 is only a control if you already know it is
  // there, and on a laptop it is a chord behind a function-key row — so the panel is where it
  // is discoverable and the key is where it is fast. Neither owns the state.
  const settings: SettingsPanel = createSettingsPanel({
    container,
    time: timeOfDay,
    overlay,
    accessibility,
  });

  const map: MapPanel = createMapPanel({ mount: container });

  /**
   * Every footprint the streamer currently holds.
   *
   * A generator rather than a gathered array: this runs at most twice a second while the map
   * is open, and it is read straight into rectangles — materialising a few thousand blockers
   * into a new array first would allocate for nothing. It is deliberately *not*
   * `playerBlockers`, which is a radius-limited cache built for collision: a map that only
   * showed the buildings you could bump into would be a map of a circle.
   */
  function* cityBlockers(): Iterable<Blocker> {
    if (city === null) {
      return;
    }
    for (const tile of city.tiles()) {
      yield* tile.scene.blockers;
    }
  }

  /**
   * The default spawn's map. One object for the life of the runtime — what it draws changes as
   * tiles arrive, but the source describing it never does.
   */
  const cityMapSource: MapSource = Object.freeze({
    key: 'city',
    label: 'Mission · default spawn',
    rampM: CITY_MAP_RAMP_M,
    bounds: null,
    followM: CITY_MAP_WINDOW_M,
    heightAt: null,
    boxes: cityBlockers,
    gridM: TILE_SIZE_M,
  });

  /**
   * San Francisco's map, or `null` when the model is not loaded.
   *
   * Cached rather than rebuilt per frame because its `key` is what tells the panel the picture
   * underneath it has changed: a fresh object every frame would redraw 130,000 heightfield
   * samples sixty times a second to produce the same image.
   */
  let sfMapSource: MapSource | null = null;

  function currentMapSource(): MapSource | null {
    if (sfPreview === null) {
      sfMapSource = null;
      return cityMapSource;
    }
    sfMapSource ??= Object.freeze({
      key: 'sf',
      label: 'San Francisco',
      rampM: SF_MAP_RAMP_M,
      bounds: sfPreview.bounds,
      followM: 0,
      heightAt: sfHeightAt,
      boxes: null,
      gridM: SF_MAP_GRID_M,
    });
    return sfMapSource;
  }

  // Mutated in place each frame, for the reason `cameraPosition` above is.
  const mapFrame: {
    source: MapSource | null;
    playerX: number;
    playerY: number;
    playerZ: number;
    playerHeadingRad: number;
    carX: number;
    carZ: number;
    carHeadingRad: number;
    carVisible: boolean;
  } = {
    source: null,
    playerX: 0,
    playerY: 0,
    playerZ: 0,
    playerHeadingRad: 0,
    carX: 0,
    carZ: 0,
    carHeadingRad: 0,
    carVisible: false,
  };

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

    // Read off `typed`, like chat and the map: the bag is a thing you open, not a thing the
    // character does, so it opens while driving and in builder mode too. A captured keyboard
    // has already zeroed this, which is what stops the `e` in a chat message opening it.
    if (typed.edges.inventory) {
      inventoryScreen.setOpen(!inventoryScreen.open);
    }
    // The screen can also close on `Escape`, from inside its own listener, so both the grid and
    // the mouse are handed back on the *edge* rather than in the toggle above — there is no
    // other single place both routes pass through.
    if (inventoryScreen.open !== screenWasOpen) {
      screenWasOpen = inventoryScreen.open;
      if (inventoryScreen.open) {
        // The mouse comes back to the player, exactly as chat does it: a locked pointer has no
        // position to click a slot with. Unconditional — this is a no-op when nothing is
        // locked, which is every frame of builder mode: that camera never takes one.
        document.exitPointerLock();
      } else {
        clearCraft();
        // Asked for, not assumed: the browser refuses a lock with no gesture behind it or one
        // released moments ago, and `requestLock` swallows that — the click on the world the
        // camera already answers is the fallback.
        //
        // Builder mode asks for nothing. The cursor is what that mode runs on, and taking it
        // away to close a bag is the bug this camera exists to make impossible.
        if (!builder.active) {
          follow.requestLock();
        }
      }
    }

    // Builder mode takes the keys away from the character and gives them to the camera. The
    // body stays exactly where it was standing — which is the point of a detached camera —
    // so it is fed the same zero intent a captured keyboard produces rather than a
    // hand-rolled approximation of one. Everything else in the world keeps simulating.
    //
    // The inventory screen suppresses the same way and for the same reason: the arrow keys
    // belong to the cursor while it is open, and `W` held when it opened must not leave the
    // character walking into traffic behind the panel.
    const detached = builder.active;
    // Dead is the third suppressor: "You died" with a character still answering WASD is a
    // corpse that moonwalks, and multiplayer respawn needs the lock to be real — input
    // resumes exactly when `applyNetRespawn` restores health, with no second flag to clear.
    const intent = detached || inventoryScreen.open || health <= 0 ? STILL_INTENT : typed;

    // The sky follows the real San Francisco clock unless `/time` or the settings panel has
    // scrubbed it. `timeOfDay` owns what was asked for; `sky` owns the override that actually
    // draws. Synced on change so `applyTime` runs once a frame rather than twice.
    if (timeOfDay.overrideMs !== sky.timeOverrideMs) {
      sky.setTimeOverride(timeOfDay.overrideMs);
    }
    sky.update();

    // The car has no suspension and no terrain of its own, so it is set on the ground each
    // frame. This is placement, not physics: it will drive through a hillside rather than up
    // it, which is honest for a vehicle whose whole model is two axes and a drag term.
    //
    // **Before the car steps, not after.** It used to be at the bottom of the frame, and that
    // was the "car spawns under the map" bug: the height was written, and then the next
    // frame's `car.update` reset it to zero before the seat pose and the camera focus read it
    // back. Both therefore aimed at the frame origin, which on any real street is underground
    // — a metre in the Mission, eighty in San Francisco. Probing first means everything
    // downstream this frame reads a car that is on the road. The cost is that the height is
    // sampled at where the car was rather than where it ends up, which at 20 m/s is a third
    // of a metre of lag on a surface that is already a placement approximation.
    //
    // The street only — never a roof. Sharing the character's probe meant that the moment the
    // car crossed a building's footprint the nearest surface below the probe became that
    // building's roof, and the car jumped up to meet it, drawn halfway through the wall on
    // the way. In San Francisco there is only one bucket, so this is the model's surface.
    //
    // Outside the mode branch because there are two worlds to be parked in now, and a car
    // left at its Mission height while the player drives it around San Francisco is a car
    // driving through the hills at a constant twelve metres.
    //
    // The blockers are refreshed alongside it, and ahead of `resolvePose` rather than behind
    // it: that hook runs mid-integration, and gathering geometry from inside it would make the
    // dynamics depend on when the streamer happened to finish a tile.
    carBlockers.refresh(car.state.x, car.state.z);
    car.groundY = drivableHeightAt(car.state.x, car.state.z);

    // `F` eats, boards and leaves, and one press must do exactly one of them. Boarding is
    // self-limiting — `enterCar` moves the mode out of `onFoot`, and the consume block below
    // never runs — but *leaving* moves it the other way, so without this the press that got
    // the player out of the car would also eat whatever they were holding as they landed.
    let vehicleEdgeSpent = false;

    if (mode === 'driving') {
      if (intent.edges.vehicle) {
        exitVehicle();
        // A shared car is handed back to the room: unseat on the wire, mesh takes over.
        // (A bike is purely local; releasing a null shared drive is a no-op.)
        releaseSharedDrive();
        vehicleEdgeSpent = true;
      } else if (riding === 'bike' && bike !== null) {
        bike.update(
          driveInputFromAxes(intent.z, intent.x, intent.sprintHeld, bike.state.speedMps),
          deltaS,
        );
        // Straddle the saddle: posed like the car seat, but centred and higher.
        player.position.set(bike.state.x, bike.root.position.y + BIKE_SEAT_Y_M, bike.state.z);
        player.rotation.set(0, bike.state.headingRad, 0);
      } else {
        // `Space` is the accelerator, and `W` still is too. Taking the maximum rather than
        // summing them: they are the same request on two keys, and a player resting on both
        // must not get more throttle than the axis has to give.
        //
        // `jumpHeld` is the raw key. There is nothing to jump over in a car, and the edge on
        // the same key is simply not read in this branch.
        const forwardAxis = intent.jumpHeld ? 1 : intent.z;
        // Boost is the held key itself, not the resolved throttle. The engine taper thins the
        // throttle almost to nothing near the top end, which is exactly where a player leaning
        // on `Space` expects the boost to still be firing — reading the output would switch it
        // off at the moment it is being asked for hardest. Braking does not cancel it either:
        // what stops the boost is letting go of the key or running the meter out.
        boost = updateBoost(boost, intent.jumpHeld, deltaS);
        retuneCar();

        // Shift is the handbrake here rather than sprint: it is the only key already
        // bound to "hold", and a car has no use for a sprint.
        //
        // `sprintHeld`, not `sprint` — the accessibility setting can latch the on-foot
        // sprint, and a latched handbrake is a car that keeps drifting after the key is
        // released. Sticky keys exist for a sustained request; a handbrake is a momentary
        // one, and the two must not share a latch.
        car.update(
          driveInputFromAxes(forwardAxis, intent.x, intent.sprintHeld, car.state.speedMps),
          deltaS,
        );
        // Pitch and level both rise with speed, from the same number the physics just wrote.
        // There is no gearbox and no rev model: this is one clip resampled, which is honest
        // for a car whose whole dynamics are two axes and a drag term.
        engine?.setRate(engineRate(car.state.speedMps));
        engine?.setGain(engineGain(car.state.speedMps), 0.1);
        updateHandbrakeSound(deltaS, intent.sprintHeld);
        // Ride in the seat. The character is posed, not simulated, while driving.
        //
        // The `y` is the car's, plus the seat offset. `SEAT_OFFSET` is car-local — it is
        // measured from the road surface the car is standing on — and using it as a world
        // height put the driver at 10 cm below the frame origin however high the road was.
        // In the Mission that is a metre or so underground and in San Francisco it is eighty,
        // which is the camera looking up at the underside of the city with a driver in it.
        const sin = Math.sin(car.state.headingRad);
        const cos = Math.cos(car.state.headingRad);
        player.position.set(
          car.state.x + SEAT_OFFSET.x * cos + SEAT_OFFSET.z * sin,
          car.groundY + SEAT_OFFSET.y,
          car.state.z - SEAT_OFFSET.x * sin + SEAT_OFFSET.z * cos,
        );
        player.rotation.set(0, car.state.headingRad, 0);
      }
    } else if (mode === 'passenger') {
      // A passenger's input is the exit key and nothing else — the car is the driver's.
      if (intent.edges.vehicle) {
        exitPassenger(true);
        vehicleEdgeSpent = true;
      } else {
        // Seated on last frame's car pose for the camera and the snapshot; re-snapped
        // to this frame's pose after the remote update below, so the drawn frame is
        // rigid. The ride itself trails the driver's truth by the interpolation delay —
        // ~100 ms, 2 m at 20 m/s — which is the accepted physics of watching a stream.
        seatLocalPassenger();
        // The boost meter belongs to the driver-to-be and refills in any seat.
        boost = updateBoost(boost, false, deltaS);
        retuneCar();
      }
    } else {
      // Boarding is `F` and nothing else, which is what makes this three lines instead of the
      // fifteen it used to be. `Space` boarded until the accelerator wanted it, and it was
      // never a good fit: it already meant jump, and in creative it also meant "fly up", so
      // the runtime had to tell three meanings apart from one key and withdraw the losers
      // before the controller saw them. `F` collides with nothing that can happen at a car
      // door, so the only question left is whether one is in reach.
      //
      // San Francisco is 6.8 km of city with no bake under it, and you arrive over the middle
      // of it. Walking out of that is an hour; falling out of it is instant. So the model
      // grants flight for as long as it is up, whatever the mode says — which is what makes
      // `/sf` in survival "fly to where you want to be, then walk around there".
      const mayFly = gamemode.rules.mayFly || sfPreview !== null;
      // Offline, boarding is immediate, as it always was. Online, every car is a shared
      // object and the same key sends a seat *request* instead — driver seat if empty,
      // else passenger — and boards only on the server's grant echo. The press is spent
      // either way and re-pressable; the character is never frozen waiting on an RTT.
      //
      // The jacked bike is the exception in both worlds: it is purely local, so it boards
      // immediately, online or not. The car wins a tie — it is bigger, and its reach test
      // is to the body, not the centre.
      const bikeInReach =
        bike !== null &&
        Math.hypot(bike.state.x - player.position.x, bike.state.z - player.position.z) <
          BIKE_ENTER_REACH_M;
      const carBoardable = vehicleNet === null && distanceToCarBody() < VEHICLE_ENTER_REACH_M;
      const boardTarget: 'car' | 'bike' | null = intent.edges.vehicle
        ? carBoardable
          ? 'car'
          : bikeInReach
            ? 'bike'
            : null
        : null;
      if (vehicleNet !== null && intent.edges.vehicle && boardTarget !== 'bike') {
        const near = nearestSharedVehicle();
        if (near !== null && near.distanceM < VEHICLE_ENTER_REACH_M) {
          const seats = remoteVehicles.seatsOf(near.vehicleId);
          const seat: VehicleSeat =
            seats === null || seats.driverId === null ? 'driver' : 'passenger';
          vehicleNet.enter(near.vehicleId, seat);
          vehicleEdgeSpent = true;
        }
      }

      // Double-tap to take off, again to come down. Stepped every frame rather than only on
      // the edge, because `/gamemode survival` in mid-air has to bring the player back down
      // whether or not they are touching the key.
      const airborne = flight.step(elapsedS, intent.edges.jump, mayFly);
      controller.flying = airborne.flying;
      // Double-tap `W` to go fast, hold `W` to stay fast. Stepped from the same clock and on
      // the same frame as the flight it belongs to, so a takeoff can never begin already
      // boosted and a landing cannot leave the latch armed.
      controller.boosting = flightBoost.step(
        elapsedS,
        intent.edges.forward,
        intent.z > 0,
        airborne.flying,
      );
      if (airborne.entered) {
        // Held rather than played: like `driving`, it is a pose the controller cannot
        // describe in metres per second, so the gait has nothing to blend toward.
        animator?.hold('flying');
      } else if (airborne.exited) {
        animator?.hold(null);
      }

      controller.update(deltaS, intent, follow.yawRad);
      // A car with nobody in it is parked, not coasting — see `PARKED_INPUT`. Stepping it
      // with neutral looks the same for a second and then never stops: rolling resistance is
      // viscous, so the speed you stepped out with decays exponentially and the car creeps
      // for ever instead of staying where you left it. The bike coasts to its stop the
      // honest way: it is light, and its drag term actually brings it to rest.
      car.update(PARKED_INPUT, deltaS);
      bike?.update(NEUTRAL_INPUT, deltaS);
      // The meter belongs to the driver, not to the car, so it goes on refilling while they
      // are out of it. Walking somewhere is not a reason to be punished for having boosted to
      // get there.
      boost = updateBoost(boost, false, deltaS);
      retuneCar();

      if (boardTarget !== null) {
        riding = boardTarget;
        enterCar();
      }
    }

    if (mode === 'onFoot') {
      if (intent.slot !== null) {
        inventory.select(intent.slot);
      }
      if (intent.edges.consume && !vehicleEdgeSpent) {
        // `held` before `take`, which is what `held` is for: a building is not edible, and
        // taking first would mean putting it back into whichever slot happened to be free
        // rather than into the one it was already in.
        const kind = inventory.held;
        if (kind !== null && kind !== 'building') {
          inventory.take();
          consume(kind);
        }
      }
      updateBuilding(intent);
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
      // Seated modes report zero: a passenger at 20 m/s is sitting still, and the
      // controller's number is stale while it is not being stepped.
      animator.update(deltaS, mode === 'onFoot' ? controller.speedMps : 0);
    }

    // After the controller has moved, so the loop is paced by the speed on screen this frame
    // rather than the previous one's.
    updateFootstepSound();

    // The bags were placed before a single tile existed, so they are standing at zero. This is
    // the first frame that can tell them where the ground actually is.
    //
    // A non-zero probe is the test for "a tile is resident", because `probeHeightAt` returns
    // zero for a tile it does not have — and it is the right test even when it never passes:
    // with streaming off the ground *is* the placeholder plane at zero, so the bags are already
    // where they belong. `sfPreview` is excluded because these are the Mission's bags and San
    // Francisco's heightfield would re-seat them onto a hillside six kilometres away.
    if (!trashSettled && sfPreview === null && groundHeightAt(spawnX, spawnZ) !== 0) {
      trashSettled = true;
      trash.settle(groundHeightAt);
    }

    trash.update(deltaS, elapsedS);

    if (detached) {
      // `WASD` slides the map, and that is the whole keyboard this camera has. Height is the
      // wheel, heading is a right-drag, and neither is a key — which means `Space`, `Shift`
      // and `C` are free for the editor and can never mean two things at once. That double
      // meaning is what the previous camera spent a mode switch trying to manage.
      //
      // Zeroed while the bag is open, or `W` held when it opened leaves the camera sliding
      // across the city behind the panel. The keyboard is already reporting still to the
      // character for the same reason; this is the camera's half of it.
      const panning = !inventoryScreen.open;
      god.update(deltaS, {
        x: panning ? typed.x : 0,
        z: panning ? typed.z : 0,
      });
    } else {
      // The camera follows whatever the player is currently driving or standing in.
      focus.copy(player.position);
      if (mode === 'driving') {
        // The vehicle's own height, for the reason the seat above uses it: a focus pinned
        // to zero aims the camera at the frame origin, which on any real street is
        // underground. A bike focuses the same way, off its ground-snapped root.
        if (riding === 'bike' && bike !== null) {
          focus.set(bike.state.x, bike.root.position.y + 1, bike.state.z);
        } else {
          focus.set(car.state.x, car.groundY, car.state.z);
        }
      } else if (mode === 'passenger' && sharedPassengerId !== null) {
        // The car, not the dead input: the ride is the thing on screen.
        const ridePose = remoteVehicles.poseOf(sharedPassengerId);
        if (ridePose !== null) {
          focus.set(ridePose.x, ridePose.y, ridePose.z);
        }
      }
      follow.update(deltaS, focus);
    }

    cameraPosition.x = camera.position.x;
    cameraPosition.y = camera.position.y;
    cameraPosition.z = camera.position.z;

    // After the camera has moved, because the visible set is chosen by distance from it, and
    // before the draw so an avatar is posed on the frame its snapshot was interpolated for.
    // `Date.now()` rather than `timestampMs`: snapshots carry the relay's epoch clock, and
    // `performance.now()` is an unrelated origin.
    // Parked-car housekeeping first, then the avatars: `remotePlayers.update` samples
    // each remote driver's stream once and publishes the car poses through the seat
    // anchors, so drivers, cars and remote passengers all move off the same sample.
    remoteVehicles.update(Date.now());
    remotePlayers.update(Date.now(), cameraPosition);
    // The local passenger re-snaps to the pose the car was just drawn at, so on screen
    // the body and the shell are one rigid unit — the earlier seat was last frame's, and
    // it only fed the camera.
    if (mode === 'passenger') {
      seatLocalPassenger();
    }

    if (sfPreview !== null) {
      // The model owns the screen, and the streamer is not stepped at all: the character
      // ranges over 6.8 km of a city whose neighbourhoods were never baked, and feeding it
      // that viewpoint would evict the Mission and then ask the server for four hundred
      // tiles that do not exist. Frozen, the bake stays exactly as the player left it.
      setCityVisible(false);
      ground.visible = false;
      grid.visible = false;
    } else if (city !== null) {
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

      // The car's snap moved above the mode branch (see `car.groundY` up there); the bike
      // is still placed here, the way the car used to be — it has no suspension either.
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

    // The last pose San Francisco's wall slide is allowed to fall back to. Recorded after
    // everything has moved, so it is a position the resolver has already accepted — seeding
    // it from a proposed pose would let one frame inside a wall become the safe place the
    // next frame retreats to, and the character would walk into the building a step at a time.
    sfWalkFrom.x = player.position.x;
    sfWalkFrom.z = player.position.z;

    // Fed `typed` rather than `intent`, like chat: the map is a thing you look at, not a thing
    // the character does, so it opens in builder mode too. A captured keyboard still zeroes it,
    // which is what stops the `m` in a chat message opening a map over what you are typing.
    mapFrame.source = currentMapSource();
    mapFrame.playerX = player.position.x;
    mapFrame.playerY = player.position.y;
    mapFrame.playerZ = player.position.z;
    mapFrame.playerHeadingRad = mode === 'driving' ? car.state.headingRad : controller.headingRad;
    mapFrame.carX = car.state.x;
    mapFrame.carZ = car.state.z;
    mapFrame.carHeadingRad = car.state.headingRad;
    // Not while driving: the player marker is already the car, and two markers on one pixel
    // read as one smudge rather than as information. Nor while the drivable rig is hidden
    // — online, unbound, it is nowhere at all.
    mapFrame.carVisible = mode !== 'driving' && car.root.visible;
    map.update(typed, mapFrame);

    // The strip draws the quick bar and nothing else. Twenty boxes along the bottom of the
    // screen would be the inventory rather than a hint of it, and the five drawn here are
    // exactly the five `F` can reach — see `gameplay/inventory.ts` for that invariant.
    quickView.length = inventory.quickSlots;
    for (let index = 0; index < inventory.quickSlots; index += 1) {
      quickView[index] = inventory.slots[index] ?? null;
    }
    hud.update({
      health: health / MAX_HEALTH,
      drunk: drunkenness,
      slots: quickView,
      selected: inventory.selected,
      prompt: currentPrompt(),
    });
    if (inventoryScreen.open) {
      inventoryScreen.update({
        slots: inventory.slots,
        selected: inventory.selected,
        quickSlots: inventory.quickSlots,
        craft,
        craftResult: craftResult?.output ?? null,
        carried,
      });
    }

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

    // Last thing before the draw, because the dome, the disc and the stars are pinned to the
    // camera and both cameras have now had their say about where it is. A frame late here is
    // a visible seam: the sky would swing behind a fast car rather than staying put.
    sky.draw(deltaS, camera.position);

    renderer.render(scene, camera);
    // After the world, into a scissored rectangle of the same canvas, and only while the
    // screen is open. The rig is borrowed from `player` and given straight back inside the
    // call — see `render/preview-pass.ts` for why that is cheaper than a second character.
    const previewRect = inventoryScreen.previewRect;
    if (previewRect !== null && characterRoot !== null) {
      previewPass.render(characterRoot, previewRect, elapsedS);
    }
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
      // One event per swing start — the combo's repeated contacts are the receiver's to
      // infer from the clip, exactly as the local animator infers them below.
      for (const listener of swingListeners) {
        listener(step.started.clip);
      }
      // Committed for exactly as long as the clip that is actually playing — the combo is
      // twice the jab, and ending the commitment on the jab's length would set the character
      // free to sprint out of the second half of his own combo.
      controller.commit(step.started.durationS, PUNCH_FACE_LOCK_S);
    }
    if (step.contact) {
      // Scheduled on the audio clock rather than on a timer, so a frame that runs long cannot
      // slide the impact off the fist. See `IMPACT_DELAY_S` for why it is late at all.
      lastImpact = playVariant(IMPACTS, lastImpact, IMPACT_DELAY_S);

      // One swing, one victim: visible remote players and bags compete under the same
      // reach-and-arc rule, nearest wins. Only *drawn* players qualify — you cannot aim at
      // what is not on screen — and creative throws no PvP punches: GAMEPLAY.md's
      // "damage(): ignored" row cuts both ways, or the mode is a griefing kit.
      const victim =
        gamemode.mode === 'creative'
          ? null
          : nearestInArc(
              { x: player.position.x, z: player.position.z },
              controller.headingRad,
              remotePlayers.positions(),
            );
      const bagDistanceM = trash.nearestBagDistanceM(
        player.position.x,
        player.position.z,
        controller.headingRad,
      );
      if (victim !== null && (bagDistanceM === null || victim.distanceM < bagDistanceM)) {
        // A claim, not a verdict: nothing changes locally — the damage arrives as the
        // server's fact, or not at all. The impact layer plays exactly as on a bag hit,
        // because the fist really did land on something this frame.
        lastTrashHit = playVariant(TRASH_HITS, lastTrashHit, IMPACT_DELAY_S);
        for (const listener of playerHitListeners) {
          listener(victim.target);
        }
        return;
      }

      const outcome = trash.punch(player.position.x, player.position.z, controller.headingRad);
      if (outcome.hit) {
        // Layered under the impact rather than replacing it: the fist still lands on something
        // whatever that something is, and the bag is what the something sounds like.
        lastTrashHit = playVariant(TRASH_HITS, lastTrashHit, IMPACT_DELAY_S);
      }
      if (outcome.broke) {
        mixer.play('trashBreak', { delayS: IMPACT_DELAY_S });
      }

      // The Stonemill block's punchable furniture: city cans yield into the inventory,
      // and two punches on a locked bike stand a rideable one where it was chained.
      const street = streetProps?.punch(
        player.position.x,
        player.position.z,
        controller.headingRad,
        elapsedS,
      );
      if (street !== undefined) {
        if (street.hit) {
          lastTrashHit = playVariant(TRASH_HITS, lastTrashHit, IMPACT_DELAY_S);
        }
        if (street.dropped !== null && !inventory.full) {
          inventory.add(street.dropped);
        }
        if (street.jacked !== null) {
          mixer.play('trashBreak', { delayS: IMPACT_DELAY_S });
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
   * Building: place with `B`, choose with `[` and `]`, then turn, resize or remove.
   *
   * **Creative places for free; survival spends an item.** That is the whole difference
   * between the two here, and it is the difference Minecraft draws with the same word. A
   * creative player is arranging a city and should never be counting boxes; a survival player
   * has to find a `building` pickup first, which is what makes the slot in their bag mean
   * something. `gamemode.rules` is not consulted for anything else — the rules object grants
   * speed, flight and invulnerability, and adding a `mayBuild` to it would be inventing a
   * fourth rule for one call site.
   *
   * Adjustments are aimed at *the nearest building*, not at a selection. There is no cursor
   * in this game and adding one would mean a raycast, a highlight and a mode; walking up to
   * the thing you want to change is the interaction the rest of the game already uses for
   * bags, cars and pickups.
   */
  function updateBuilding(intent: MoveIntent): void {
    if (intent.edges.buildPrevious !== intent.edges.buildNext) {
      const step = intent.edges.buildNext ? 1 : -1;
      buildingChoice = (buildingChoice + step + BUILDING_KINDS.length) % BUILDING_KINDS.length;
    }
    const kind = BUILDING_KINDS[buildingChoice];

    if (intent.edges.build && kind !== undefined) {
      const creative = gamemode.mode === 'creative';
      if (creative || inventory.held === 'building') {
        // In front of the player and facing them back, so a placed building reads as put
        // *there* rather than dropped underfoot, and its front is the side you are looking at.
        const heading = controller.headingRad;
        const away = Math.max(kind.widthM, kind.depthM) / 2 + PLAYER_RADIUS_M + BUILD_CLEARANCE_M;
        const x = player.position.x + Math.sin(heading) * away;
        const z = player.position.z + Math.cos(heading) * away;
        if (placed.place(kind.id, x, groundHeightAt(x, z), z, heading) !== null && !creative) {
          inventory.take();
        }
      }
    }

    const resizing = intent.edges.buildBigger !== intent.edges.buildSmaller;
    if (!intent.edges.buildRotate && !resizing && !intent.edges.buildRemove) {
      // `nearest` is a scan over every placed building, and this runs on the walking path.
      // Nothing below it does anything without one of these keys, so the scan waits for one.
      return;
    }
    const target = placed.nearest(player.position.x, player.position.z, BUILD_ADJUST_REACH_M);
    if (target === -1) {
      return;
    }
    if (intent.edges.buildRotate) {
      placed.adjust(target, { yawRad: BUILD_ROTATE_STEP_RAD });
    }
    if (resizing) {
      placed.adjust(target, {
        scale: intent.edges.buildBigger ? BUILD_SCALE_STEP : -BUILD_SCALE_STEP,
      });
    }
    if (intent.edges.buildRemove) {
      placed.remove(target);
      // Given back in survival, where it cost something. Not in creative, where it did not —
      // and where a bag slowly filling with the buildings you deleted would be a bug.
      if (gamemode.mode !== 'creative') {
        inventory.add('building');
      }
    }
  }

  /**
   * The one line of text the player gets, and almost always none.
   *
   * This used to be a control legend that was on screen from the first frame to the last:
   * how to punch a bag, how to eat, how to fly, how to drive. It taught the game once and
   * then never went away, which is the failure mode of a permanent hint — it stops being
   * read and stays being in the way. `/help` is where the controls live now, because a
   * player who wants the list can ask for it and a player who does not is not shown it
   * sixty times a second.
   *
   * What is left is state, not instruction: two lines that answer "why can I not do
   * anything right now", which is the only question the HUD can answer better than the
   * player can. Both are true for a few seconds at a time and then gone.
   */
  function currentPrompt(): string | null {
    if (health <= 0) {
      // Two deaths, two truths: a server-sequenced death ends in a respawn the server has
      // already scheduled, and telling that player to reload would have them skip it.
      return netRespawnPending
        ? 'Knocked out — respawning in a moment.'
        : 'You died. Reload the page to start again.';
    }
    if (chat.open) {
      // The keys are captured, so nothing else on screen works and there is no way out that
      // the player can guess: `T` opened this and `T` cannot close it, because it is a
      // letter they are trying to type.
      return 'Enter to send · Escape to close';
    }
    if (inventoryScreen.open) {
      return 'Arrows move · Enter swaps into the bar · E closes';
    }
    if (builder.active) {
      // One line, because there is now only one state to be in. It carries the three camera
      // gestures and nothing else: the editor's own hint bar carries the tool keys, and
      // repeating them here would put the same list on screen twice. It comes ahead of the
      // on-foot building hint because `B`, `R` and `X` belong to the character down on the
      // pavement, and up here `R` and `X` are the editor's.
      return 'Overhead view — WASD moves · scroll zooms · right-drag turns · /build off to return';
    }
    if (mode === 'driving') {
      if (riding === 'bike') {
        return 'W / S pedal · A / D steer · F to hop off';
      }
      // The meter is a number the player is spending and there is no gauge, no gear and no
      // engine note that could carry it, so the prompt line is the gauge. In seconds rather
      // than a percentage: seconds are what it is measured in and what the decision is made
      // in — "enough to get to the top of the hill" is a thought a percentage cannot hold.
      // Rounded up while it drains, so it only reads zero when it is actually spent.
      if (boost.recharging) {
        // Against the re-arm level rather than the full meter, because that is the number the
        // player is waiting on: 100% here means the key works again, not that it is full.
        const ready = Math.round((boost.remainingS / BOOST_REARM_S) * 100);
        return `Boost recharging — ${String(ready)}% · Shift is the handbrake · F to get out`;
      }
      const left = Math.ceil(boost.remainingS);
      return boost.active
        ? `Boosting — ${String(left)} s left · Shift is the handbrake · F to get out`
        : `Hold Space to boost — ${String(left)} s · Shift is the handbrake · F to get out`;
    }
    if (mode === 'passenger') {
      // No wheel, no boost, no keys: the one control a passenger has is the door.
      return 'Riding along · F to get out';
    }
    // `F` means two things and the player is never told which, because they never have to
    // choose: within reach of a car it boards, and this line is how they find that out.
    // Boarding wins over eating, so the prompt has to win over the building hint below it.
    // Online the reach is measured against the shared cars; offline against the local one.
    if (vehicleNet === null) {
      if (distanceToCarBody() < VEHICLE_ENTER_REACH_M) {
        return 'F to get in';
      }
    } else {
      const near = nearestSharedVehicle();
      if (near !== null && near.distanceM < VEHICLE_ENTER_REACH_M) {
        return 'F to get in';
      }
    }
    if (
      bike !== null &&
      Math.hypot(bike.state.x - player.position.x, bike.state.z - player.position.z) <
        BIKE_ENTER_REACH_M
    ) {
      return 'F to ride the bike';
    }
    if (
      (streetProps?.nearestLockedBike(player.position.x, player.position.z, 2.5) ?? null) !== null
    ) {
      return 'Punch the lock with Q to take the bike';
    }
    // The one standing hint in the game, and it earns the exception the same way the prompt
    // line's docblock asks: seven keys are not discoverable, and a player who has chosen to
    // hold a building has already said they want to place it. It disappears with the item.
    if (mode === 'onFoot' && (gamemode.mode === 'creative' || inventory.held === 'building')) {
      if (placed.items.length >= MAX_PLACED_BUILDINGS) {
        // The batch is a fixed allocation and `place` returns null past it. Without this, `B`
        // stops working and looks broken rather than full — which is the same discoverability
        // failure the prompt line exists to prevent.
        return `Building limit reached — ${String(MAX_PLACED_BUILDINGS)} placed. X removes the nearest.`;
      }
      const kind = BUILDING_KINDS[buildingChoice];
      const label = kind === undefined ? 'building' : kind.label;
      return `B places ${label} · [ ] change · R turns · − = resize · X removes`;
    }
    return null;
  }

  /**
   * One object for the life of the runtime, rewritten by every {@link Runtime.localSnapshot}
   * call. The accessor runs every frame on the multiplayer send path, and a fresh snapshot
   * object sixty times a second is exactly what the ~0 MB/min heap budget exists to catch.
   * `LocalPlayerSnapshot`'s fields are readonly at the boundary; a mutable object satisfies
   * it structurally, which is the same trade `cameraPosition` above already makes.
   */
  const localSnapshotScratch: {
    position: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number; w: number };
    velocity: { x: number; y: number; z: number };
    state: PlayerMovementState;
    drunk: boolean;
    airborne: boolean;
    vehicleId: VehicleId | null;
  } = {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
  };

  return {
    renderer,
    scene,
    camera,
    overlay,
    keyboard,
    ready,
    inventory,

    localSnapshot(): LocalPlayerSnapshot | null {
      // No character yet means nothing worth broadcasting — and nothing to read a pose from.
      if (animator === null) {
        return null;
      }
      const out = localSnapshotScratch;
      out.position.x = player.position.x;
      out.position.y = player.position.y;
      out.position.z = player.position.z;
      out.rotation.x = player.quaternion.x;
      out.rotation.y = player.quaternion.y;
      out.rotation.z = player.quaternion.z;
      out.rotation.w = player.quaternion.w;
      if (mode === 'driving') {
        // The car's real velocity: position integrates along `headingRad + slipRad` (see
        // vehicle-math.ts), so a drift broadcasts the direction the car actually travels,
        // not the way its nose points.
        const course = car.state.headingRad + car.state.slipRad;
        out.velocity.x = Math.sin(course) * car.state.speedMps;
        out.velocity.y = 0;
        out.velocity.z = Math.cos(course) * car.state.speedMps;
        out.state = 'driving';
        out.airborne = false;
        // The byte finally means something: while this is set, our seated transform *is*
        // the shared car's position stream — the driver-authoritative doctrine, at zero
        // additional steady-state bytes. Null offline, where no id crosses a tab.
        out.vehicleId = sharedDriveId;
      } else if (mode === 'passenger') {
        // The seated world transform; receivers parent us to the car this id names, so
        // the velocity is noise nobody integrates.
        out.velocity.x = 0;
        out.velocity.y = 0;
        out.velocity.z = 0;
        out.state = 'passenger';
        out.airborne = false;
        out.vehicleId = sharedPassengerId;
      } else {
        out.velocity.x = Math.sin(controller.headingRad) * controller.speedMps;
        out.velocity.y = controller.verticalMps;
        out.velocity.z = Math.cos(controller.headingRad) * controller.speedMps;
        out.state = 'walking';
        // Not grounded, flying included: creative flight must read as airborne even while
        // hovering, where the controller has not yet cleared `grounded`.
        out.airborne = controller.flying || !controller.grounded;
        out.vehicleId = null;
      }
      // The same flag that drives the local `setDrunk` — the gait swap, not the raw level,
      // so the remote stagger flips at the exact moment the local one does.
      out.drunk = animator.drunk;
      return out;
    },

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

    onSwing(listener: (clip: SwingClip) => void): () => void {
      swingListeners.add(listener);
      return () => {
        swingListeners.delete(listener);
      };
    },

    onPlayerHit(listener: (targetId: PlayerId) => void): () => void {
      playerHitListeners.add(listener);
      return () => {
        playerHitListeners.delete(listener);
      };
    },

    onSelfDamage(listener: (amount: number) => void): () => void {
      selfDamageListeners.add(listener);
      return () => {
        selfDamageListeners.delete(listener);
      };
    },

    applyNetDamage(hp: number, react: boolean): void {
      reconcileHealth(hp, react);
    },

    applyNetDeath(): void {
      // Zero through the existing path: the death clip, the death prompt and the input
      // lock all already hang off health reaching 0.
      netRespawnPending = true;
      reconcileHealth(0, true);
    },

    applyNetRespawn(x: number, z: number): void {
      netRespawnPending = false;
      health = MAX_HEALTH;
      // Ground-probed like `/tp`: the fact's `y` is advisory and the Mission has 30 m of
      // relief to bury a character in.
      controller.teleport(x, groundHeightAt(x, z), z);
      // Stand up: `death` clamps and holds, and this is the moment it stops being right.
      animator?.release();
    },

    announce(text: string, tone: ChatTone = 'system'): void {
      chat.print({ tone, text });
    },

    setChatDelivery(handler: ((text: string) => boolean) | null): void {
      chat.setSayHandler(handler);
    },

    setPingSource(source: (() => number | null) | null): void {
      pingSource = source;
    },

    spawnPoint: { x: spawnX, z: spawnZ },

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
    remotePlayers,
    vehicles: sharedVehicles,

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
      window.removeEventListener('keydown', onInventoryKey);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      frameListeners.clear();
      swingListeners.clear();
      playerHitListeners.clear();
      selfDamageListeners.clear();
      remotePlayers.dispose();
      animator?.dispose();
      // Both halves: an 84 MB download still running has to be cancelled, and 1.59 million
      // triangles still resident have to be freed. `leaveSfPreview` is the one place that
      // does both, and it is a no-op when the preview was never opened.
      leaveSfPreview();
      unsubscribeAccessibility();
      chat.dispose();
      map.dispose();
      settings.dispose();
      inventoryScreen.dispose();
      previewPass.dispose();
      placed.dispose();
      hud.dispose();
      trash.dispose();
      // Closes the `AudioContext`, which is a process-level resource: a page that mounts the
      // runtime twice without this leaks one per mount, and browsers cap them.
      mixer.dispose();
      car.dispose();
      remoteVehicles.dispose();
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
      god.dispose();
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

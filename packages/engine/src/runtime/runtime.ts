import type { LocalPlayerSnapshot } from '@upstart/net';
import {
  modelId,
  TILE_SIZE_M,
  tileCoordFromLocal,
  tileIdFromCoord,
  type AvatarAppearance,
} from '@upstart/shared';
import type {
  FriendRide,
  LocalPosition,
  PlayerId,
  PlayerMovementState,
  SeatsMessage,
  SharedCar,
  VehicleId,
  VehicleSeat,
  VehicleStateEntry,
} from '@upstart/shared';
import {
  Fog,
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

import { hornOf, type HornKind } from '../audio/car-horn.js';
import { withEventSounds } from '../audio/event-sounds.js';
import { createHandbrakeSound, type HandbrakeSound } from '../audio/handbrake-sound.js';
import type { CueName } from '../audio/cues.js';
import { createMixer, type Mixer, type Sound } from '../audio/mixer.js';
import { createPlayerVoice, type PlayerVoice } from '../audio/player-voice.js';
import { ROUND_BOUNDS } from '../bay/map-data.js';
import { stopPin, STOPS } from '../bay/transit.js';
import {
  ENGINE_IDLE_RATE,
  FOOTSTEP_FADE_IN_S,
  FOOTSTEP_FADE_OUT_S,
  engineGain,
  engineRate,
  footstepMix,
} from '../audio/motion-sound.js';
import { IMPACTS, IMPACT_DELAY_S, TRASH_HITS, pickVariant, type SoundName } from '../audio/sfx.js';
import type { Situation } from '../audio/voice-lines.js';
import { createVoiceSettings } from '../audio/voice-settings.js';
import { createGodCamera, type GodCamera } from '../camera/god-camera.js';
import { NO_SWAY, dizzySway } from '../camera/dizzy.js';
import { createLookBack } from '../camera/look-back.js';
import { createFollowCamera, type FollowCamera } from '../camera/follow-camera.js';
import { stairSpots } from '../alamo/stoops.js';
import { createAnimator, type Animator } from '../character/animator.js';
import { dressCharacter, type DressedCharacter } from '../character/dresser.js';
import { createHandPose } from '../character/hand-pose.js';
import { createSelfiePose, selfieFace } from '../character/selfie-pose.js';
import {
  DEFAULT_LOOK,
  lookFromAppearance,
  type CharacterLook,
  type PictureSource,
} from '../character/look.js';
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
import {
  clipsToBorrow,
  loadCharacter,
  loadClipSet,
  type LoadedCharacter,
} from '../character/loader.js';
import { damp } from '../core/math.js';
import { onFreeway } from '../crossing/plan.js';
import { atLevel, isAloft } from '../freeway/aloft.js';
import { bayStall } from '../freeway/bay-landing.js';
import { isIslandSide } from '../freeway/over-bay.js';
import { ceilingAt } from '../freeway/plan.js';
import { createDebugOverlay } from '../debug/overlay.js';
import type { DebugOverlay, EditorMaterialBudget, SceneDebugStats } from '../debug/overlay.js';
import { builderCommand, createBuilderState, type BuilderState } from '../gameplay/builder.js';
import { helpCommand } from '../gameplay/help.js';
import { sfTourCommand, type SfTourStatus } from '../gameplay/sf-tour.js';
import { summonCarCommand } from '../gameplay/summon-car.js';
import { createStorySky } from '../career/day-sky.js';
import { createTimeOfDayState, timeCommand, type TimeOfDayState } from '../gameplay/time-of-day.js';
import { teleportCommand } from '../gameplay/teleport.js';
import {
  createGameModeState,
  gameModeCommand,
  type GameMode,
  type GameModeState,
} from '../gameplay/gamemode.js';
import { CRAFT_SLOTS, matchRecipe, type Recipe } from '../gameplay/crafting.js';
import {
  addToHand,
  createInventory,
  type Inventory,
  type ItemKind,
} from '../gameplay/inventory.js';
import { createQuickBar, type QuickBar } from '../gameplay/quick-bar.js';
import { createDrunkenness } from '../gameplay/drunk.js';
import { headingToTarget, nearestInArc } from '../gameplay/melee.js';
import { spawnItemCommands, type SpawnKind } from '../gameplay/spawn-item.js';
import { createTrashField, type TrashField } from '../gameplay/trash.js';
import { createTileSurfaceProbe, type SurfaceProbe } from '../gameplay/trash-site.js';
import { createWallet } from '../gameplay/wallet.js';
import { DRINK_HEALTH, mealHealth, type Meal } from '../gameplay/meal.js';
import { createStory, EMPTY_VIEW, type Story, type StoryEvent } from '../gameplay/story.js';
import { STORY_POSTS, type Spot } from '../gameplay/story-script.js';
import type { Pose } from '../gameplay/story-script.js';
import {
  KEYBOARD_STORY_LABELS,
  TOUCH_STORY_LABELS,
  padStoryLabels,
  type StoryLabels,
} from '../gameplay/story-labels.js';
import { createControlHints, drawHint, type ControlHint } from '../hud/control-hints.js';
import { createSeatPicture } from '../hud/seat-picture.js';
import { createSlowSign, type SlowSign } from '../hud/slow-sign.js';
import { createSlowLook, type SlowLook } from '../render/slow-look.js';
import { createSlowTime, maySlowTime, PLAYER_PACE, type SlowTime } from '../gameplay/slow-time.js';
import { createHud, type Hud } from '../hud/hud.js';
import { defaultStoryStorage } from '../gameplay/story-save.js';
import { gauge, key, picture, pictured, pressTo } from '../hud/prompt-text.js';
import {
  createInventoryScreen,
  SECTION_KEY,
  type InventoryScreen,
} from '../hud/inventory-screen.js';
import type { CompassMark } from '../hud/compass-strip.js';
import { createObjectiveHud, type ObjectiveHud } from '../hud/objective.js';
import { createControllerSettings } from '../input/controller-settings.js';
import {
  createGamepad,
  IDLE_FRAME,
  mergeIntents,
  type PadContext,
  type PadFrame,
  type PadLabels,
} from '../input/gamepad.js';
import { createHold } from '../input/hold.js';
import type { TouchFrame, TouchPlace } from '../input/touch.js';
import { touchMode } from '../input/touch-mode.js';
import { createHaptics, type Haptics, type HapticSources } from '../input/haptics.js';
import {
  createKeyboard,
  inALine,
  onAChair,
  STILL_INTENT,
  type Keyboard,
  type MoveIntent,
} from '../input/keyboard.js';
import { isOnTramway } from '../missionbay/tramway.js';
import { createFriendRides, type FriendBody } from '../net/friend-rides.js';
import type { IsClear } from '../net/roll-out.js';
import { createRemotePlayers, remotesCommand, type RemotePlayers } from '../net/remote-players.js';
import { createRemoteVehicles, type RemoteVehicles } from '../net/remote-vehicles.js';
import { passingCars, punchable } from '../people/presence.js';
import { keepInView } from '../render/city-shader.js';
import { besideStreet, kerbBeside, type Start } from '../district/arrival.js';
import { CITY_PARTS, easedSpeed, easedStep, keptInside, WORLD_PARTS } from '../district/edge.js';
import { districtRoads } from '../district/roads.js';
import { createMaterialRegistry, PALETTE, type MaterialRegistry } from '../render/materials.js';
import { deviceProfile } from '../render/device-profile.js';
import { createFilm, type Film } from '../render/film.js';
import { createLookSwitch } from '../render/look-switch.js';
import { drainedBy, warmUp } from '../render/warm-up.js';
import { createPreviewPass, type PreviewPass } from '../render/preview-pass.js';
import { SceneBudget } from '../render/scene-budget.js';
import { createSky, type Sky } from '../render/sun.js';
import { createDoorChime, type Chime } from '../gameplay/ambience.js';
import { createStreetProps, LOCK_REACH_M, type StreetProps } from '../gameplay/street-props.js';
import { createBike, type Bike } from '../vehicle/bike.js';
import { createContentModels, type ContentModels } from '../stream/content-models.js';
import { createDeltaLayer, type DeltaLayer } from '../stream/delta-layer.js';
import { isDrivableSurface, isStandableSurface } from '../stream/tile-mesh.js';
import { createTileLoader, type TileLoader } from '../stream/tile-loader.js';
import { createHttpTileSource } from '../stream/tile-source.js';
import {
  createChat,
  type Chat,
  type ChatCommand,
  type ChatReply,
  type ChatTone,
} from '../ui/chat.js';
import { COVER_FADE_MS, createTravelCover } from '../ui/travel-cover.js';
import { createTouchControls, type TouchControls } from '../ui/touch-controls.js';
import { isTouchLabels, TOUCH_LABELS } from '../ui/touch-labels.js';
import { lineLeft } from '../ui/touch-layout.js';
import { createMapLand } from '../ui/map-land.js';
import { createMapPanel, type MapPanel, type MapSound, type MapSource } from '../ui/map.js';
import { besideTheMap, phoneAsMap, type MapPin } from '../ui/map-pins.js';
import { createDoorFade } from '../places/door-fade.js';
import { PLACE_PINS } from '../places/place-pins.js';
import { landingFor } from '../world/map-landing.js';
import { SIGHT_PINS } from '../world/sight-pins.js';
import { isOffTheRound } from '../outer/freeways.js';
import { MODEL_BOX } from '../outer/ground.js';
import { isInAPark } from '../outer/parks.js';
import { onBridge } from '../bridge/bridge-plan.js';
import { straightRoads } from '../ui/map-streets.js';
import { HOME_PIN } from '../home/pin.js';
import { createSavedPlaces, placeOf, savedPin, withSavedPins } from '../gameplay/saved-places.js';
import { createPlaceFinder } from '../world/place-search.js';
import { frontOf, loadAddressBook } from '../world/sf-addresses.js';
import { createWaypoint, type SentTo, type WaypointCue } from '../world/waypoint.js';
import { createStreetsHere } from '../traffic/street-maps.js';
import { follow as followLoan, settle as settleCar } from '../traffic/taking.js';
import type { Car } from '../traffic/driving.js';
import { createAccessibilityState, type AccessibilityState } from '../ui/accessibility.js';
import type { GameMode as SessionMode, LoadProgress } from '../ui/main-menu.js';
import { menuPadOwnsInput } from '../ui/menu-pad.js';
import { standardMenuSettings } from '../ui/menu-view.js';
import { speechMenuRow } from '../ui/speech-menu.js';
import { timeMenuRow } from '../ui/time-menu.js';
import { chaseMenuRows } from '../ui/chase-menu.js';
import { marketPins } from '../vehicle/market-bus.js';
import { isInCustody, policePins, wantedStars } from '../wanted/bus.js';
import { voiceMenuRows } from '../ui/voice-menu.js';
import {
  createPauseMenu,
  watchPauseKey,
  type PauseEntry,
  type PauseMenu,
} from '../ui/pause-menu.js';
import { createSettingsPanel, type SettingsPanel } from '../ui/settings.js';
import { createParty, type Party } from '../world/party.js';
import { createMovingBlocker, placeBlocker } from '../traffic/contact.js';
import { resolveCarCollision, type CarPose } from '../vehicle/collision.js';
import { createBeacon, type Beacon } from '../world/beacon.js';
import { pushOut, resolveWalkerCollision, wallAhead, type Blocker } from '../world/blockers.js';
import {
  BUILDING_KINDS,
  MAX_PLACED_BUILDINGS,
  createPlacedBuildings,
  type PlacedBuildingField,
} from '../world/placed-buildings.js';
import { carSpotNear, isClearOfPosts, postsNear } from '../world/parking.js';
import { WORLD_LAYERS } from '../layers/index.js';
import {
  createLayerStack,
  createStage,
  type Destination,
  type Shortcut,
  type LayerStack,
  type WorldFrame,
  type WorldHost,
  type StagedPerson,
  type WorldLayerFactory,
  type WorldPose,
} from './world-layer.js';
import { createCompany, type Company } from './company.js';
import { createSharedRide, type DrivenCar, type SeatRoom } from './shared-ride.js';
import { createMapWish } from './map-wish.js';
import { createPhoneInHand, pastThePhone } from './phone-in-hand.js';
import { createFocusControl, type FocusControl } from './focus-control.js';
import { isHardLanding, isNearMiss, isRealCrash, watchIncome } from './voice-cues.js';
import { MISSION_RING_CENTRE, MISSION_START, streetSpot } from '../world/spawn.js';
import { driveInputFromAxes } from '../vehicle/drive-input.js';
import {
  BOOST_CAPACITY_S,
  BOOST_REARM_S,
  FULL_BOOST,
  boostedTuning,
  updateBoost,
  type BoostMeter,
} from '../vehicle/boost-meter.js';
import {
  DEFAULT_VEHICLE_TUNING,
  PARKED_INPUT,
  WHEELSPIN_FULL_MPS,
  drunkTuning,
} from '../vehicle/vehicle-math.js';
import { createFriendHorns } from '../vehicle/friend-horns.js';
import { createHorn, type Hooter } from '../vehicle/horn.js';
import { rideOf } from '../traffic/handling.js';
import { createLoan, HOPPED_OFF_INPUT, type Loan, type LoanedRide } from '../vehicle/loaned.js';
import { createRiderPose } from '../vehicle/rider-pose.js';
import { createRoadSurface } from '../vehicle/road-surface.js';
import { createSeatPose, OWN_CABIN, SEAT_HIP_Y_M, type Cabin } from '../vehicle/seat-fit.js';
import { bodyAt, cabinAt, isCarKind } from '../vehicle/seats.js';
import { createStance } from '../vehicle/stance.js';
import { findStepOut } from '../vehicle/step-out.js';
import { createTyreSmoke, type TyreSource } from '../vehicle/tyre-smoke.js';
import { DRIVER_SEAT_OFFSET, createVehicle, type Vehicle } from '../vehicle/vehicle.js';
import {
  findSfArrival,
  findSfKerbPark,
  findSfKerbside,
  keepSfSpot,
  resolveSfDrive,
  SF_START,
  sfSurfaceAt,
  type SfArrival,
  type SfKerbside,
} from '../world/sf-arrival.js';
import { resolveSfWalk, withLaidGround, type SfHeightfield } from '../world/sf-heightfield.js';
import {
  blockedBy,
  findKerbBeside,
  findLanding,
  LANDING_REACH_M,
  sfLandAt,
  type LandingGround,
  type LandSurface,
} from '../world/sf-landing.js';
import { CLIMB_M, createStuckWatch, isShutIn } from '../world/shut-in.js';
import { isSfPond } from '../world/sf-ponds.js';
import { withSfSea } from '../world/sf-sea.js';
import { pointerHolder, releasePointer } from '../input/pointer-lock.js';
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

const NO_COMPASS_MARKS: readonly CompassMark[] = Object.freeze([]);
const NO_MAP_PINS: readonly MapPin[] = Object.freeze([]);

export interface RuntimeOptions {
  /** What lives in the city. Left out, everything does. A benchmark passes none. */
  readonly layers?: readonly WorldLayerFactory[];
  /** What the shell adds to those, asked after them: a career, with rules the engine has not. */
  readonly extraLayers?: readonly WorldLayerFactory[];
  /** Story chapters finished on earlier visits. */
  readonly chaptersDone?: number;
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
  /** The whole look from the creator. Without one it is worked out from {@link appearance}. */
  readonly look?: CharacterLook;
  /** Finds the pictures the look's prints name. */
  readonly pictures?: PictureSource;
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
   * `@upstart/editor` — the same rule, and the same reason, as {@link Runtime.onBuilderChange}.
   * A name that collides with a built-in loses; the built-ins are the ones a player is
   * entitled to assume work.
   */
  readonly commands?: readonly ChatCommand[];
  /**
   * Overrides the spawn point (local ENU metres). The default is the centre of the
   * spawn tile; the parity/interaction harness spawns on the Stonemill sidewalk.
   */
  readonly spawnAt?: { readonly x: number; readonly z: number };
  /** Freezes the sky at an instant, for a harness that compares pictures. */
  readonly skyTimeOverrideMs?: number;
  /**
   * Which game this is: what the pause menu says and offers. Defaults to `mission`. It opens
   * nothing by itself — see {@link Runtime.beginStory} and {@link Runtime.enterFreeRoam}.
   */
  readonly session?: SessionMode;
  /** Where a visit to the city begins, on the nearest street. Defaults to the usual start. */
  readonly cityStart?: Start;
  /** Starts with every input ignored, while a menu is still on top. See {@link Runtime.setHeld}. */
  readonly held?: boolean;
  /** "Quit to main menu". Defaults to loading the page again, which is the surest clean slate. */
  readonly onQuit?: () => void;
}

/** Where the player's input is going this frame. `passenger` is a seat in a shared car
 * someone else drives: input is ignored except `E`, and the ride is the driver's stream. */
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
  /** The glow and the colour grade over the finished picture, and the wet streets with them. */
  readonly film: Film;
  /** Draws the world as it stands, for when the canvas was cleared and no frame is due. */
  redraw(): void;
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
  /** Friends in the same city, who own nothing in it. See `company.ts`. */
  readonly company: Company;
  /** The player says something that suits this, out loud, unless they just did. */
  playPlayerLine(situation: Situation): void;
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
  /** What the travel command of a story step does. Resolves false if it could not. */
  travel(to: Destination): Promise<boolean>;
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
   * Fires when the horn of what the player drives starts, and when it is let go of. For friends
   * in the same city, who hear it from where that car is.
   *
   * @returns An unsubscribe function.
   */
  onHorn(listener: (kind: HornKind, isOn: boolean) => void): () => void;
  /** A friend's horn starts, or is let go of. */
  friendHorn(playerId: PlayerId, isOn: boolean): void;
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
  /** The room that gives out the seats in friends' cars, `null` while there is none. */
  setSeatRoom(room: SeatRoom | null): void;
  hearSeats(message: SeatsMessage): void;
  setPingSource(source: (() => number | null) | null): void;
  /**
   * What the `spawnPointFor` ring is drawn around, in local metres: the middle of the starting
   * lane, `{x: 0, z: 0}` when no city is streaming. The shell offsets the character to its
   * slot with it after the relay's ack.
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
  /** Whether somebody at that height has the street above them: a station, a cellar, a room. */
  isUnderground(at: LocalPosition): boolean;
  /** The delta read path, or `null` when streaming is off. Tooling and tests read it. */
  readonly deltas: DeltaLayer | null;
  /**
   * Notified when `/build` toggles the camera between playing and editing.
   *
   * The editor cannot be wired in from here — ESLint forbids `packages/engine` from
   * importing `@upstart/editor`, and correctly so: the game must not carry the editor's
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
  /** Resolves when the player would find themselves on a real street rather than a grid. */
  whenPlayable(report: (progress: LoadProgress) => void, signal: AbortSignal): Promise<void>;
  /**
   * Draws one of everything there is, seen or not, so that nothing has to be made ready for the
   * graphics card in the middle of play. The last step of loading. See `render/warm-up.ts`.
   */
  warmUp(report: (progress: LoadProgress) => void, signal: AbortSignal): Promise<void>;
  /**
   * Downloads the full-size San Francisco and stands the player in one of its streets, the car
   * beside them. Rejects with a sentence fit to show a player. An aborted load leaves no trace.
   */
  enterFreeRoam(report: (progress: LoadProgress) => void, signal: AbortSignal): Promise<void>;
  /** Starts the story from its save, or from the first chapter. Solo only: see `docs/GAMEPLAY.md`. */
  beginStory(startOver: boolean): void;
  /** Story Mode has begun again: what the city kept for the career that is over goes with it. */
  forgetCareer(): void;
  /** Keeps the world drawing and streaming while a menu is on top, with every input ignored. */
  /** @param padInHand Whether the menu was left with a controller, so the first hint fits it. */
  setHeld(held: boolean, padInHand?: boolean): void;
  /** Called as the pause menu opens and closes. @returns An unsubscribe function. */
  onPauseChange(listener: (open: boolean) => void): () => void;
  /** Begins the render loop. Idempotent. */
  start(): void;
  /** Stops the render loop, releases GPU resources and removes the canvas. */
  dispose(): void;
}

/** What each small thing on the map sounds like: a menu, since it is one. */
const MAP_CUES: Readonly<Record<MapSound, CueName>> = Object.freeze({
  move: 'uiMove',
  confirm: 'uiSelect',
  back: 'uiBack',
  save: 'note',
});
/** Small sounds, and the one for finding the way again the smallest: it is heard most. */
const WAY_CUES: Readonly<
  Record<WaypointCue, { readonly name: CueName; readonly strength: number }>
> = Object.freeze({
  set: { name: 'pinDrop', strength: 1 },
  clear: { name: 'pinPull', strength: 1 },
  onTrack: { name: 'uiSelect', strength: 0.6 },
  arrived: { name: 'arrived', strength: 1 },
});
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
/** Up, and not off the edge of a pavement. */
const TAKEN_OFF_MPS = 1;
/** How far a line said out loud carries, and how far when it is friends who are spoken to. */
const HEARD_M = 9;
const HEARD_AMONG_FRIENDS_M = 3;
const SF_CAMERA_NEAR_M = 0.5;
const SF_CAMERA_FAR_M = 3600;
/** Longer than this nobody is kept in the dark for the ground of a street. */
const GROUND_WAIT_MS = 10_000;
/** And for the houses, whose simple copies stand there meanwhile. */
const HOUSES_WAIT_MS = 4000;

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
/** The part of the model that no street from outside runs into, whenever that street is fetched. */
const MODEL_OWN = Object.freeze({
  minX: MODEL_BOX.minX + 100,
  maxX: MODEL_BOX.maxX - 100,
  minZ: MODEL_BOX.minZ + 100,
  maxZ: MODEL_BOX.maxZ - 100,
});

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
 * How far above the spawn to start the ground probe, and how far down to look.
 *
 * The Mission sits around 8–35 m in the local frame, so 200 m clears every roof in the bake
 * without being so high that the ray crosses a neighbouring tile's overhang first.
 */
const SPAWN_PROBE_HEIGHT_M = 200;

/** Largest frame step the simulation will accept. A backgrounded tab returns a delta of
 * many seconds, which would teleport the character through the world in one step. */
const MAX_STEP_S = 0.1;

/** How often another square of road ahead is made ready for wheels. */
const ROADS_EVERY_MS = 250;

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

/** Camera rate at full stick: a half turn in a little over a second. */
const PAD_YAW_RAD_S = 2.8;
/** Between a rowing boat, which comes round at 0.7, and skates, which do at 2.4. */
const TOUCH_TURN_RAD_S = 1.2;
const PAD_PITCH_RAD_S = 1.8;
/** How long the right stick rests before the camera swings back behind a vehicle. */
const PAD_RECENTRE_AFTER_S = 1;
/** Slower than this and the player is parking, where the view they chose matters more. */
const PAD_RECENTRE_MIN_MPS = 3;
const PAD_RECENTRE_RATE = 2.5;

/** Speed lost in one frame that counts as hitting something, in metres per second. */
const CRASH_SPEED_DROP_MPS = 3;
/** How much road speed the engine's note is worth for each m/s its tyres are spinning. */
const WHEELSPIN_REVS = 2;

/** Long enough that the press which was a jump a moment ago is not also the respawn. */
const RESPAWN_DELAY_S = 1.5;

const MAX_HEALTH = 100;
const FOOD_HEALTH = 28;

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

/** What an item is called in a sentence, where the slot's own label is too short to read. */
const ITEM_NAMES: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: 'Burrito',
  drink: 'Drink',
  building: 'Building',
  laptop: 'Laptop',
  coffee: 'Coffee',
  boardingPass: 'Boarding pass',
  sushi: 'Sushi',
});
/** Standing on food with a full bag says so again this often, not sixty times a second. */
const FULL_NOTE_EVERY_S = 3;
/** Air kept between the camera and a wall. Less, and the near plane cuts into the bricks. */
const CAMERA_MARGIN_M = 0.3;
const CAMERA_STEPS = 10;
/** Further than anything moves in one frame, so it was a teleport and the arm should not chase. */
const CAMERA_SNAP_M = 20;
const NOBODY: readonly StagedPerson[] = Object.freeze([]);
const BIKE_EXTENTS = Object.freeze({ halfWidthM: 0.35, halfLengthM: 0.85 });
/** Past this the bake is not coming, and the placeholder plane is the street. */
const STREET_WAIT_MS = 20_000;
const TRAVEL_NAMES: Readonly<Record<Destination, string>> = Object.freeze({
  mission: 'the Mission',
  airport: 'SFO',
  city: 'the city',
});
/** The same on the one line there is while driving. */
const SHORTCUT_NAMES: Readonly<Record<Destination, string>> = Object.freeze({
  mission: 'Mission',
  airport: 'SFO',
  city: 'City',
});
/** Long enough that nobody skips a drive with a stray finger. */
const SKIP_HOLD_S = 0.8;
/** The cover stays for the first frames at the far end, and for as long as the land there needs. */
const SKIP_COVER_MS = 500;
const SKIP_LONGEST_MS = 5000;
/** A key and a picture, and the player is looking at a city rather than at them. */
const CONTROL_HINT_MS = 7000;
/** Seconds of play before slowed time is mentioned, to somebody nobody is after. */
const SLOW_HINT_AFTER_S = 60;
/** Twenty per cent per press, against the 0.4–4 clamp `placed-buildings.ts` enforces. */
const BUILD_SCALE_STEP = 0.2;

/**
 * Where the driver sits, in car-local metres. Moved to `vehicle/vehicle.ts` and imported,
 * because the remote assembly derives a car's pose from its driver's wire transform with
 * the same numbers — restating them here is how fists stop lining up with glass.
 */
const SEAT_OFFSET = DRIVER_SEAT_OFFSET;
const OWN_REAR_AXLE_M = -1.35;
const OWN_HALF_TRACK_M = 0.79;
/** Hopped off at the saddle, so it counts for less than its handlebars are wide. */
const OWN_BIKE_SIZE = Object.freeze({ halfWidthM: 0.15, halfLengthM: 0.8 });

/** Half-extents of the box that counts as "the car ran into you", in car-local metres. */
const CAR_HALF_LENGTH_M = 2.2;
const CAR_HALF_WIDTH_M = 0.95;
const OWN_CAR_SIZE = Object.freeze({
  halfWidthM: CAR_HALF_WIDTH_M,
  halfLengthM: CAR_HALF_LENGTH_M,
});
const OWN_CAR_SPEC = Object.freeze({
  widthM: CAR_HALF_WIDTH_M * 2,
  lengthM: CAR_HALF_LENGTH_M * 2,
  heightM: 1.45,
});
/** Below this the car is parking, not hitting. */
const CAR_HIT_SPEED_MPS = 4;
const CAR_HIT_DAMAGE = 18;
/** One hit per pass, rather than one per frame of contact. */
const CAR_HIT_COOLDOWN_S = 1.2;
/** How long a passing expression stays on the player's face. */
const HURT_FACE_S = 0.8;
const EATING_FACE_S = 2.2;
/** On `5`, where it has always been, also now that there are quick slots after it. */
const LAPTOP_SLOT = 4;
const PUNCH_FACE_S = 0.6;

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

  // No antialiasing and no depth: the world is drawn into a target that has both, and all this
  // canvas ever gets is the finished picture. At four samples a pixel it cost a second full-size
  // picture in memory and the work of averaging it, every frame, for edges that were smooth.
  const renderer = new WebGLRenderer({
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  // Above 2x the pixel-ratio cost is real and the visible gain is not. Retina caps here.
  const { pixelRatio, leastFrameMs, pausedFrameMs } = deviceProfile();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatio));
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
  const slowTime: SlowTime = createSlowTime();
  const handbrakeSound: HandbrakeSound = createHandbrakeSound();
  const voiceSettings = createVoiceSettings();
  const playerVoice: PlayerVoice = createPlayerVoice({
    mixer,
    settings: voiceSettings,
    now: () => slowTime.playerS,
    onSpeak: ({ text, durationS }) => {
      dressed?.setExpression('talking', durationS);
      if (voiceSettings.captions) {
        hud.note(`You: ${text}`, Math.max(durationS + 0.6, 2) * 1000);
      }
    },
  });
  /** A voice was picked in the paused menu, where nothing can be heard. */
  let voicePicked = false;
  const flight: Flight = createFlight();
  const flightBoost: FlightBoost = createFlightBoost();
  const session: SessionMode = options.session ?? 'mission';
  /** The two that are played in the whole city rather than on the Mission block. */
  const isCitySession = session === 'free' || session === 'career';
  /** The two that are played alone, from beginning to end. Only there can time be slowed. */
  const isStorySession = session === 'story' || session === 'career';
  const cityStart = options.cityStart ?? SF_START;
  /** Work, and the phone it comes in on, is something the shell adds to a session in the city. */
  const hasPhone = isCitySession && options.extraLayers !== undefined;
  const keyboard = createKeyboard();
  const gamepad = createGamepad();
  const gamepadSettings = createControllerSettings({ mixer });
  /** Which device the player touched last: it decides whose button names the prompts use. */
  let padInUse = false;
  let padGreeted = false;
  let lookIdleS = 0;
  const lookBack = createLookBack();
  const rideLookBack = createLookBack();
  const lookBackView: { rideHeadingRad: number | null; hasRoof: boolean } = {
    rideHeadingRad: null,
    hasRoof: false,
  };
  let isLookingBack = false;
  let isRideLookingBack = false;
  /** R3 as the pad has it, also while a panel has the rest of the pad. */
  let padLookBack = false;
  const onAnyKey = (): void => {
    padInUse = false;
  };
  window.addEventListener('keydown', onAnyKey);
  const stopHearingTouch = touchMode().onChange(() => {
    if (touchMode().active) padInUse = false;
  });
  /** What the controls are called for whoever plays, or `null` for a keyboard. */
  const handLabels = (): PadLabels | null =>
    padInUse ? gamepad.labels : touchMode().active ? TOUCH_LABELS : null;

  /** Everything the player feels. One mixer, because a pad plays one effect at a time. */
  const vibration: Haptics = createHaptics({
    device: () => gamepad.device,
    strength: () => gamepadSettings.vibration,
    pace: () => slowTime.playerPace,
  });
  /** And everything they hear at the same moments. */
  const haptics: Haptics = withEventSounds(vibration, mixer, () => slowTime.playerS);
  /**
   * Read from `localStorage` and from the OS's reduced-motion preference before anything is
   * built, so the first frame already obeys them. A player who needs the sway off must never
   * see it at all, not see it and then watch it stop.
   */
  const accessibility: AccessibilityState = createAccessibilityState();
  const follow: FollowCamera = createFollowCamera({
    camera,
    domElement: renderer.domElement,
    clearance: (from, to) => cameraClearance(from, to),
    isByTouch: () => touchMode().active,
  });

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
            console.warn(`[upstart] tile ${tileId ?? '(index)'} failed to load:`, error);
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
          materialKey: 'facades',
        });
  const facadeModelsC: ContentModels | null =
    city === null
      ? null
      : createContentModels({
          baseUri: '/content/models/block-facades-c/',
          materials,
          materialKey: 'facades',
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
  /**
   * The same, or `null` where there is none of it to touch. The city and the rooms share the
   * Mission's coordinates, so its bins and bikes would answer there without being seen.
   */
  const streetPropsHere = (): StreetProps | null =>
    sfPreview === null && (layers?.room ?? null) === null ? streetProps : null;
  // Stonemill Matcha's doorway, on the 561 Valencia frontage (see docs/stonemill-block).
  const chime: Chime = createDoorChime({
    x: -211.2,
    z: 1700.8,
    ring: () => {
      if (!mixer.cue('shopBell')) {
        mixer.doorChime();
      }
    },
  });
  /** The one rideable bike. Jacking another replaces it — nobody rides two. */
  let bike: Bike | null = null;
  let riding: 'car' | 'bike' = 'car';
  /**
   * Somebody else's, while the player drives it, and the last one for as long as it is still
   * rolling with nobody in it. Whichever layer lent it draws it: see `vehicle/loaned.ts`.
   */
  let loan: Loan | null = null;
  let rolling: Loan | null = null;
  const drivenCar = (): Vehicle => loan?.car ?? car;
  const drivenBike = (): Bike | null =>
    riding !== 'bike' ? null : loan === null ? bike : loan.bike;
  /** The reach of the punch that frees it, so it can be ridden from where its lock broke. */
  const BIKE_ENTER_REACH_M = LOCK_REACH_M;
  const BIKE_SEAT_Y_M = 0.5;
  /** Behind the middle of the bike, where the saddle is. */
  const BIKE_SEAT_BACK_M = 0.35;

  const spawnX = options.spawnAt?.x ?? (city === null ? 0 : MISSION_START.x);
  const spawnZ = options.spawnAt?.z ?? (city === null ? 0 : MISSION_START.z);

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
   *
   * `laid` is what walls are looked for in: the grid, under whatever the layers put on it.
   */
  let sfPreview: (SfPreview & { readonly laid: SfHeightfield }) | null = null;
  /** Where the world the player is in ends in haze. */
  const fogParts = (): typeof WORLD_PARTS | null =>
    sfPreview !== null ? CITY_PARTS : city !== null ? WORLD_PARTS : null;
  /** People, traffic, shops, the airport. Declared here for the reason `sfPreview` is. */
  let layers: LayerStack | null = null;
  /** Fading from one part of the world to another. */
  let travelling = false;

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
  /** The same for whatever is being driven. Rewritten just before each vehicle steps. */
  const sfDriveFrom = { x: 0, z: 0 };

  /**
   * Ground height under a point, for anything that walks.
   *
   * {@link isStandableSurface} is the policy — roofs are a floor, props are not — and it
   * lives beside the bucket table in `stream/tile-mesh.ts` that it is written against.
   */
  function groundHeightAt(x: number, z: number): number {
    const height = probeHeightAt(x, z, isStandableSurface);
    // The ray cannot see a building the delta layer has swapped for a model, so ask it.
    const roof = sfPreview === null ? (deltaLayer?.roofAt(x, z) ?? null) : null;
    return roof === null ? height : Math.max(height, roof);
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

  const roadSurface = createRoadSurface(
    () => sfPreview?.root ?? null,
    () => [sfPreview?.outer, sfPreview?.close].flatMap((part) => part?.near ?? []),
  );
  /** When the roads ahead were last seen to. */
  let roadsReadyMs = 0;

  /** In San Francisco, what is drawn nearest to that height, and not the grid of steps. */
  function drawnHeightAt(x: number, z: number, y: number): number {
    if (sfPreview === null || layers?.landAt(x, z) != null) {
      return y;
    }
    return roadSurface.heightAt(x, z, y) ?? y;
  }

  /** What a wheel stands on. */
  function wheelHeightAt(x: number, z: number): number {
    return drawnHeightAt(x, z, drivableHeightAt(x, z));
  }

  /** What feet stand on, and whatever is put down beside them. */
  function feetHeightAt(x: number, z: number): number {
    return drawnHeightAt(x, z, groundHeightAt(x, z));
  }

  const carStance = createStance(
    { halfBaseM: -OWN_REAR_AXLE_M, halfTrackM: OWN_HALF_TRACK_M },
    wheelHeightAt,
  );
  const riderPose = createRiderPose();
  const seatPose = createSeatPose();
  const bikeStance = createStance({ halfBaseM: 0.53, halfTrackM: 0 }, wheelHeightAt);

  /** What the player's own feet are on: the floor of the room they are in, or the street. */
  function walkerHeightAt(x: number, z: number): number {
    const room = layers?.room ?? null;
    return room === null ? feetHeightAt(x, z) : (room.floorAt(x, z) ?? player.position.y);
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
    const beside = layers?.besideAt(x, z) ?? null;
    if (beside !== null) return beside;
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
    /** How many of them, from the front, stay where they are. The rest are cars and people. */
    readonly standing: number;
    refresh(x: number, z: number): void;
  }

  function createBlockerCache(radiusM: number, refreshM: number): BlockerCache {
    const list: Blocker[] = [];
    let originX = Number.POSITIVE_INFINITY;
    let originZ = Number.POSITIVE_INFINITY;
    let residentCount = -1;
    let placedRevision = -1;
    let editVersion = -1;
    let fromWorld = 0;
    let standing = 0;

    const addLayers = (x: number, z: number): void => {
      list.length = fromWorld;
      // Up on a freeway, what stands and drives in the streets below is in nobody's way.
      const floorY = layers?.landAt(x, z) ?? null;
      const isUp = floorY !== null && isAloft(x, floorY, z);
      const dropBelow = (from: number): void => {
        if (!isUp) return;
        let kept = from;
        for (let i = from; i < list.length; i += 1) {
          const box = list[i];
          if (box !== undefined && box.maxY > floorY - 1) list[kept++] = box;
        }
        list.length = kept;
      };
      layers?.collectBlockers(x, z, radiusM, list);
      dropBelow(fromWorld);
      standing = list.length;
      layers?.collectMovers(x, z, radiusM, list);
      dropBelow(standing);
    };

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
      get standing(): number {
        return standing;
      },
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
          placed.revision === placedRevision &&
          // And for a shop whose model arrives after the tile it stands on.
          (deltaLayer?.version ?? 0) === editVersion
        ) {
          addLayers(x, z);
          return;
        }
        originX = x;
        originZ = z;
        residentCount = resident;
        placedRevision = placed.revision;
        editVersion = deltaLayer?.version ?? 0;

        list.length = 0;
        if (baked !== null) {
          for (const tile of baked.tiles()) {
            for (const blocker of deltaLayer?.blockers(tile) ?? tile.scene.blockers) {
              consider(blocker);
            }
          }
        }
        for (const blocker of placed.blockers) {
          consider(blocker);
        }
        fromWorld = list.length;
        addLayers(x, z);
      },
    };
  }

  // 40 m against a 2.2 m half-length and a half-metre step at 20 m/s.
  const carBlockers = createBlockerCache(40, 20);
  // Tighter, because a character is a third of a metre wide and covers 4.2 m/s — a 12 m
  // margin is over two seconds of running, and the shorter radius keeps the rebuild cheap
  // enough to sit on the walking path as well as the driving one.
  const playerBlockers = createBlockerCache(24, 12);
  const bikeBlockers = createBlockerCache(24, 12);
  const loanBlockers = createBlockerCache(40, 20);

  /**
   * How wide the character is, for the purpose of not being inside a wall.
   *
   * Narrower than the visible shoulders on purpose. A disc sized to the widest part of a
   * body cannot fit through a doorway its own model walks through, and being stopped a
   * shoulder's width short of a wall reads as sticky far more than clipping it does.
   */
  const PLAYER_RADIUS_M = 0.35;
  /** Scratch: the walls and the people of the room the player is in. */
  const roomBlockers: Blocker[] = [];

  /** What is left of the speed after something in the street gave way. Taken once. */
  let rideKept = 1;
  /** How long the frame being stepped is, for how far one still gets where the world ends. */
  let stepS = 0;
  function slowed(at: CarPose): CarPose {
    const parts = fogParts();
    const inside = parts === null ? at : keptInside(at, parts);
    const speedMps = (parts === null ? at.speedMps : easedSpeed(at, parts)) * rideKept;
    rideKept = 1;
    if (inside === at && speedMps === at.speedMps) return at;
    return { ...at, x: inside.x, z: inside.z, speedMps };
  }

  const car: Vehicle = createVehicle(sceneBudget, materials, {
    ...carSpotNear(spawnX, spawnZ),
    resolvePose: (posture) => {
      const driven = resolveCarCollision(slowed(posture), OWN_CAR_SIZE, carBlockers.list);
      return sfPreview === null || layers?.landAt(posture.x, posture.z) != null
        ? driven
        : resolveSfDrive(sfPreview.laid, sfDriveFrom, driven, CAR_HALF_LENGTH_M);
    },
  });
  // The glazing is transparent and `depthWrite: false`; casting from it would stamp a solid
  // windscreen-shaped hole into the depth-only shadow pass, which does not know it is glass.
  car.root.traverse((node) => {
    if (node instanceof Mesh) {
      node.castShadow = node.material !== materials.get('car-glass');
    }
  });
  scene.add(car.root);

  const parkedCar: Blocker[] = [];
  const parkedCarBody = { x: 0, y: 0, z: 0, headingRad: 0, spec: OWN_CAR_SPEC };
  const parkedCarBlocker = createMovingBlocker();

  /** Somebody else's car, out of the walls and out of the side of the player's own. */
  function resolveLoan(ride: LoanedRide, pose: CarPose): CarPose {
    const size = { halfWidthM: ride.halfWidthM, halfLengthM: ride.halfLengthM };
    const clear = resolveCarCollision(
      resolveCarCollision(slowed(pose), size, loanBlockers.list),
      size,
      parkedCar,
    );
    return sfPreview === null || layers?.landAt(pose.x, pose.z) != null
      ? clear
      : resolveSfDrive(sfPreview.laid, sfDriveFrom, clear, ride.halfLengthM);
  }

  /** Tells {@link resolveLoan} what is about before it is asked. */
  function prepareLoan({ x, z }: { readonly x: number; readonly z: number }): void {
    prepareRide({ x, z });
    loanBlockers.refresh(x, z);
    parkedCar.length = 0;
    if (!car.root.visible) return;
    parkedCarBody.x = car.state.x;
    parkedCarBody.y = car.groundY;
    parkedCarBody.z = car.state.z;
    parkedCarBody.headingRad = car.state.headingRad;
    placeBlocker(parkedCarBlocker, parkedCarBody);
    parkedCar.push(parkedCarBlocker);
  }

  function lend(ride: LoanedRide): boolean {
    if (!mayLend() || mode !== 'onFoot' || health <= 0 || controller.flying) return false;
    settleUp();
    loan = createLoan(sceneBudget, materials, ride, wheelHeightAt, (pose) =>
      resolveLoan(ride, pose),
    );
    loan.settle(1);
    riding = ride.kind;
    enterCar();
    return true;
  }

  /** For a car nobody drives any more: whether it can roll on there, or stops at a wall. */
  function isClearFor(rolled: Car): IsClear {
    const size = { halfWidthM: rolled.spec.widthM / 2, halfLengthM: rolled.spec.lengthM / 2 };
    return (from, to, headingRad) => {
      loanBlockers.refresh(to.x, to.z);
      const pose = { x: to.x, z: to.z, headingRad, speedMps: rolled.speedMps };
      const { x, z } = atLevel(rolled.y, () => {
        const clear = resolveCarCollision(pose, size, loanBlockers.list);
        return sfPreview === null || layers?.landAt(to.x, to.z) != null
          ? clear
          : resolveSfDrive(sfPreview.laid, from, clear, size.halfLengthM);
      });
      return Math.hypot(x - to.x, z - to.z) < 0.05;
    };
  }

  /** Online every car belongs to the server, and a street of one's own to nobody. */
  const mayLend = (): boolean => vehicleNet === null;

  /** Whatever was still rolling stands where it is. */
  function settleUp(): void {
    rolling?.report();
    rolling?.ride.giveBack();
    rolling = null;
  }

  /** What was hopped off or got out of, for the second or two until it stands. */
  function stepRolling(deltaS: number): void {
    if (rolling === null) return;
    const on = rolling.car ?? rolling.bike;
    if (on !== null) {
      prepareLoan(on.state);
      on.update(rolling.car === null ? HOPPED_OFF_INPUT : PARKED_INPUT, deltaS);
    }
    rolling.settle(deltaS);
    rolling.report();
    if (Math.abs(rolling.speedMps) < 0.05) settleUp();
  }

  const tyreSmoke = createTyreSmoke(sceneBudget, materials.get('tyre-smoke'));
  const tyreSource: { -readonly [Key in keyof TyreSource]: TyreSource[Key] } = {
    root: car.root,
    rearZ: OWN_REAR_AXLE_M,
    halfTrackM: OWN_HALF_TRACK_M,
    spin: 0,
    slide: 0,
  };

  // The shared cars everyone agrees on: meshes for every vehicle the relay knows, posed
  // from their drivers' snapshot streams. Same geometry, same registry materials — eight
  // cars add zero new materials and 3 draw calls each. Offline it simply stays empty.
  const remoteVehicles: RemoteVehicles = createRemoteVehicles({
    budget: sceneBudget,
    materials,
    parent: scene,
    // One that was left up on a freeway stays there.
    groundHeightAt: (x, z, nearY) => atLevel(nearY, () => drivableHeightAt(x, z)),
  });

  // The character now walks on terrain rather than on an assumed plane at zero.
  controller.groundHeightAt = walkerHeightAt;
  // ...and around buildings rather than up them. The cache is refreshed here rather than in
  // the frame loop because the controller is the only thing that reads it, and refreshing it
  // from the pose it is about to resolve keeps the two from drifting by a frame.
  controller.resolveWalls = (asked, feetY) => {
    const room = layers?.room ?? null;
    if (room !== null) {
      roomBlockers.length = 0;
      roomBlockers.push(...room.blockers);
      // In a chair nobody is in the way of anybody: a waiter who leans over must not shove him out.
      if (layers?.isSittingDown !== true) {
        layers?.collectMovers(asked.x, asked.z, 6, roomBlockers);
      }
      return resolveWalkerCollision(asked, feetY, PLAYER_RADIUS_M, roomBlockers);
    }
    // Where the world ends their steps get them less and less far, and that is all.
    const parts = fogParts();
    const pose = parts === null ? asked : easedStep(sfWalkFrom, asked, stepS, parts);
    // Land a layer has laid has footprints of its own, and the model's grid does not reach it.
    if (sfPreview !== null && layers?.landAt(pose.x, pose.z) == null) {
      // San Francisco has no baked footprints — the blockers come from tiles and there is no
      // tile under this. The grid is the only thing that knows a wall is there, and it knows
      // because the ground in front of you is three metres higher than the ground you are on.
      //
      // Flying too: only what rises above the feet is a wall, so a roof is still something you
      // land on, and a house flown into below its eaves no longer throws you up on top of it.
      // Then the player's own buildings on top of the grid, because those *are* footprints
      // and the heightfield has never heard of them. The cache holds nothing else here, so
      // this is a handful of boxes rather than a neighbourhood.
      //
      // The grid is measured against itself: feet stand on the drawn street, which on a steep one
      // is far enough under the grid for the next cell to look like a wall.
      const { x, z } = sfWalkFrom;
      const gridY = feetY + groundHeightAt(x, z) - feetHeightAt(x, z);
      const walked = resolveSfWalk(sfPreview.laid, sfWalkFrom, pose, gridY, PLAYER_RADIUS_M);
      playerBlockers.refresh(walked.x, walked.z);
      return resolveWalkerCollision(walked, feetY, PLAYER_RADIUS_M, playerBlockers.list);
    }
    playerBlockers.refresh(pose.x, pose.z);
    return resolveWalkerCollision(pose, feetY, PLAYER_RADIUS_M, playerBlockers.list);
  };
  // Placed before the first frame so the streamer's very first `update` is already centred
  // on the Mission and ring 0 loads under the player rather than around the origin.
  controller.teleport(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ);
  if (options.spawnAt === undefined && city !== null) {
    controller.face(MISSION_START.headingRad);
    follow.setYaw(MISSION_START.headingRad + Math.PI);
  }

  const tileSurfaceAt = createTileSurfaceProbe((x, z) =>
    city === null
      ? null
      : (city.tile(tileIdFromCoord(tileCoordFromLocal({ x, y: 0, z })))?.scene.objects ?? null),
  );
  const surfaceAt: SurfaceProbe = (x, z) => {
    const laid = layers?.laidAt(x, z) ?? null;
    if (laid !== null) return laid;
    if (sfPreview === null) return tileSurfaceAt(x, z);
    // A pond somebody can wade in is land to its layer, and no place to put anything down.
    return layers?.landAt(x, z) == null || isSfPond(x, z)
      ? sfSurfaceAt(sfPreview.heightfield, sfPreview.isRoad, x, z)
      : 'unknown';
  };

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
  const trash: TrashField = createTrashField({
    centreX: spawnX,
    centreZ: spawnZ,
    // Nobody wheels his cart onto the footpaths of a park, the rails of the T, over the bridge
    // or along a freeway.
    surfaceAt: (x, z) =>
      sfPreview !== null &&
      (isInAPark(x, z) || isOnTramway(x, z) || onBridge(x, z) !== null || isOffTheRound(x, z))
        ? 'yard'
        : surfaceAt(x, z),
    keepFree: [...STORY_POSTS, ...stairSpots()],
  });
  // Contact is felt when the clip's fist gets there, which is when it is heard.
  trash.onImpact = (impact) => {
    if (!impact.local || impact.phase === 'landed') {
      return;
    }
    haptics.play(impact.phase === 'burst' ? 'binBurst' : 'binWobble', { delayS: IMPACT_DELAY_S });
  };
  /** Rewritten each frame. Which way the camera looks decides where a cart may come back. */
  const trashViewer = { x: 0, z: 0, headingRad: 0 };
  scene.add(trash.group);
  /** Cleared by the first frame that has a street under it. See {@link TrashField.settle}. */
  let trashSettled = false;

  const inventory: Inventory = createInventory();
  // Out of the way of the food, and always there.
  inventory.exchange(LAPTOP_SLOT, 'laptop');
  const quickBar: QuickBar = createQuickBar(inventory, { hasPhone });
  const hud: Hud = createHud(container, {
    reduceMotion: () => accessibility.reduceMotion,
    onPhone: () => {
      // A chat that loses the keyboard closes, as it does for a click on the street. The tile takes
      // no focus of its own, so without this a click on it in the middle of a line did nothing.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      openPhone();
    },
  });
  const slowSign: SlowSign = createSlowSign(container);
  const slowLook: SlowLook = createSlowLook();
  /** What the phone's tile shows. Rewritten in place each frame, like {@link quickView}. */
  const phoneTile = { key: '', isHeld: false, isNew: false, isInHand: false };
  const controlHints = createControlHints(defaultStoryStorage());
  /** Shown by {@link hintOnce} already, in this visit. */
  const hinted = new Set<ControlHint>();
  /** The one for whoever has just arrived, until there is nothing in front of it. */
  let arrivalHint: ControlHint | null = null;
  /** Hints and the controller's greeting share one line, and take turns on it. */
  let hintUntilS = 0;
  let hintShown: ControlHint | null = null;
  /**
   * One control, at the moment it is of use. Once a visit, and only the first few visits. Whether
   * it is being shown.
   */
  function hintOnce(hint: ControlHint): boolean {
    if (hinted.has(hint)) return false;
    hinted.add(hint);
    const shown = controlHints.take(hint, handLabels());
    if (shown === null) return false;
    hud.note(shown, CONTROL_HINT_MS);
    hintUntilS = elapsedS + CONTROL_HINT_MS / 1000;
    hintShown = hint;
    return true;
  }
  // A hint is a picture of a button, and the buttons have just become others.
  const stopRedrawingHint = touchMode().onChange(() => {
    const leftMs = (hintUntilS - elapsedS) * 1000;
    if (hintShown !== null && leftMs > 0) hud.note(drawHint(hintShown, handLabels()), leftMs);
  });
  /**
   * The crafting grid, which is neither the bag nor the world.
   *
   * It lives here rather than inside `Inventory` because an item on the grid is out of the
   * bag: it does not count against capacity, `E` cannot consume it, and the HUD never draws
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
      haptics.play('menuConfirm');
      mixer.cue('craft');
      storyEvents.push({ kind: 'craft', item: craftResult.output });
      craft.fill(null);
      craftResult = null;
    },
    onSelect: (index) => {
      quickBar.select(index);
    },
  });
  /**
   * The character portrait, drawn into the hole in the panel.
   *
   * It has to paint its own background — the hole really is a hole, so without a clear the
   * street the player is standing in shows through the model. A sky between light and dark:
   * paler than any hair and darker than any shirt, so that whoever stands there is seen.
   */
  const previewPass: PreviewPass = createPreviewPass(renderer, 0xa9c3d2);
  const film = createFilm(renderer);
  const looks = createLookSwitch({ renderer, film, scene, camera, sky });
  /** The loaded rig, for the portrait. `null` until the GLB arrives — the screen still opens. */
  let characterRoot: Object3D | null = null;
  /** Last frame's screen state, so a close can be detected however it was triggered. */
  let screenWasOpen = false;
  let mapWasOpen = false;
  /**
   * The slots the HUD strip draws, rebuilt in place each frame.
   *
   * In place because this runs sixty times a second against a "heap growth ~0 MB/min" budget,
   * and `slice` would hand the collector a fresh array every frame for a list of seven.
   */
  const quickView: (ItemKind | null)[] = [];

  /**
   * Arrow keys, `Enter` and `Escape`, which the game itself has no use for.
   *
   * Its own listener rather than more edges on the keyboard, following `ui/settings.ts`: the
   * one window listener in `input/keyboard.ts` samples *gameplay* intent, and menu navigation
   * is not that. `Tab` stays on the keyboard's edge so the toggle is sampled with everything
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
  const timeOfDay: TimeOfDayState = createTimeOfDayState({
    starts: session === 'free' ? 'clock' : session === 'career' ? 'story' : 'daylight',
    storage: defaultStoryStorage(),
    ...(options.skyTimeOverrideMs === undefined ? {} : { fixedMs: options.skyTimeOverrideMs }),
  });
  const storySky = createStorySky();
  /** The one time everything shows: the sky, the lamps, the card and the phone. */
  const skyMs = (): number => timeOfDay.overrideMs ?? storySky.nowMs ?? Date.now();
  // A `Set` rather than an array so an unsubscribe during iteration is safe, which is
  // exactly what the throw-detaches path below does.
  const frameListeners = new Set<(deltaS: number) => void>();
  const swingListeners = new Set<(clip: SwingClip) => void>();
  const hornListeners = new Set<(kind: HornKind, isOn: boolean) => void>();
  const playerHitListeners = new Set<(targetId: PlayerId) => void>();
  const selfDamageListeners = new Set<(amount: number) => void>();

  /** The download in flight, and the handle `/sf off` cancels it with. */
  let sfLoad: AbortController | null = null;
  /** The frustum and the fog the preview borrowed, held so leaving gives them back exactly. */
  let sfCameraNear: number | null = null;
  /** The near plane the last room asked for, so that it is only touched at a door. */
  let roomNearM = SF_CAMERA_NEAR_M;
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
    return sfPreview === null ? 0 : (layers?.landAt(x, z) ?? sfPreview.heightfield.heightAt(x, z));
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
    if (builder.active && pointerHolder() === renderer.domElement) {
      releasePointer();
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
    // The shopfronts and street furniture put over the tiles are not the tiles' own objects.
    deltaLayer?.setVisible(visible);
  }

  /** A narrow room is not cut open by the near plane of a city. */
  function fitNearToRoom(): void {
    const nearM = layers?.room?.nearM ?? SF_CAMERA_NEAR_M;
    if (sfPreview === null || nearM === roomNearM) return;
    camera.near = roomNearM = nearM;
    camera.updateProjectionMatrix();
  }

  function showSfPreview(preview: SfPreview, street = false): void {
    tyreSmoke.clear();
    const heightfield = withSfSea(
      preview.heightfield,
      preview.isRoad,
      // The map comes some time after the first ground does. Till then a lake is as firm as a lawn.
      (x, z) => preview.outer?.map?.lakeDepthAt(x, z) ?? 0,
    );
    const laid = withLaidGround(heightfield, (x, z) => layers?.landAt(x, z) ?? null);
    sfPreview = { ...preview, heightfield, laid };
    layers?.enter('city');
    scene.add(preview.root);
    if (preview.outer !== null) scene.add(preview.outer.root);

    sfCameraNear = camera.near;
    sfCameraFar = camera.far;
    camera.near = roomNearM = SF_CAMERA_NEAR_M;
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
    if (sfFog !== null) {
      // The same colour object the sky keeps up to date, so the haze gets dark when it does.
      scene.fog.color = sfFog.color;
    }

    // The car needs nothing: it is grounded on whatever terrain is under it every frame, so it
    // parks itself on the model.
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
    settleUp();

    // Both worlds are the same ENU frame, so arriving in the air keeps the block you were
    // standing on, and leaving always puts you back on it.
    sfReturnPoint.copy(player.position);
    const { bounds } = preview;
    const x = clampToRange(player.position.x, bounds.minX, bounds.maxX, SF_EDGE_MARGIN_M);
    const z = clampToRange(player.position.z, bounds.minZ, bounds.maxZ, SF_EDGE_MARGIN_M);
    if (street) {
      standNear(cityStart, () => {
        arriveInSf(cityStart);
      });
      return;
    }
    controller.teleport(x, sfHeightAt(x, z) + SF_ARRIVAL_HEIGHT_M, z);
    moveTrashTo(x, z);
    // Granted rather than offered. Survival cannot fly and this is survival, but a character
    // dropped 250 m over San Francisco with no way to slow down is a character who arrives as
    // a crater — `mayFly` is widened for as long as the model is up, in the frame loop.
    flight.start();
    applyCameraOwner();
  }

  /**
   * The carts and whatever they dropped follow the player into another world. In a shared room
   * they are the server's and cannot, and left where they are they would hang in the air.
   */
  function moveTrashTo(x: number, z: number): void {
    if (trash.rescatter(x, z, feetHeightAt(x, z))) {
      trash.settle(feetHeightAt);
      trashSettled = true;
      trash.group.visible = true;
    } else {
      trash.group.visible = sfPreview === null;
    }
  }

  /**
   * The nearest good street of the San Francisco model, and where on it a car could be parked.
   *
   * Beside the road rather than in it: the longest view is down the middle, and so is the traffic.
   */
  function streetInSf(at: Start): SfKerbside | { readonly player: SfArrival; readonly car: null } {
    const { x, z } = at;
    const nowhere: SfArrival = { x, z, headingRad: 0 };
    if (sfPreview === null) return { player: nowhere, car: null };
    if (layers !== null && layers.laidAt(x, z) !== null) {
      // Streets the model knows nothing of: it would send them to the last of its own.
      carBlockers.refresh(x, z);
      return besideStreet(at, districtRoads(), carBlockers.list, surfaceAt);
    }
    const { heightfield, isRoad } = sfPreview;
    const { headingRad } = at;
    const kept =
      headingRad === undefined ? null : keepSfSpot(heightfield, { x, z, headingRad }, isRoad);
    if (kept !== null) return kept;
    const found = findSfArrival(heightfield, x, z, isRoad) ?? findSfArrival(heightfield, x, z);
    if (found === null) return { player: nowhere, car: null };
    return findSfKerbside(heightfield, found, isRoad) ?? { player: found, car: null };
  }

  /**
   * Stands the player in a street of the San Francisco model with the car beside them.
   *
   * On foot rather than in the air: a car at your elbow and a hill in front of it says what to
   * do next, and flying is two presses away from anywhere.
   */
  function arriveInSf(at: Start): void {
    const { player: spot, car: kerb } = streetInSf(at);
    placePlayer({ ...spot, headingRad: at.headingRad ?? spot.headingRad });
    flight.cancel();
    animator?.hold(null);
    if (kerb === null) {
      bringCar(spot);
    } else {
      sharedRide?.reclaim();
      car.park(kerb.x, kerb.z, kerb.headingRad);
      car.groundY = drivableHeightAt(kerb.x, kerb.z);
    }
    moveTrashTo(spot.x, spot.z);
    applyCameraOwner();
  }

  /** This far under the street nobody is in a dip of it any more. */
  const CELLAR_M = 2.5;
  /** As far as {@link streetInSf} looks, or nearly: the ground of all that has to have come. */
  const STREET_REACH_M = 220;

  /**
   * Stands somebody up near a place at once, and again in the dark if the ground of that part of
   * town was still on its way. The first search then ends at the last streets that had come, and
   * those were seen to be 130 and even 218 m off.
   */
  function standNear({ x, z }: Start, stand: () => void): void {
    stand();
    const { outer = null, close = null } = sfPreview ?? {};
    const isFirm = outer?.isReady(x, z, STREET_REACH_M) ?? true;
    if ((close?.isReady(x, z) ?? true) && isFirm) return;
    mapTrip.run(
      () => {
        if ((sfPreview?.outer ?? null) === outer && health > 0 && mode === 'onFoot') stand();
      },
      groundComesAt(x, z, STREET_REACH_M),
    );
  }

  /** Out of whatever it is, and out of a friend's car too. */
  function getOut(): void {
    if (mode === 'driving') exitVehicle();
    else if (friendsCar() !== null) exitPassenger(true);
  }

  /** Feet on the street, body and camera facing the same way, and no arm flying in behind. */
  function placePlayer(pose: Pose): void {
    getOut();
    controller.teleport(pose.x, drivableHeightAt(pose.x, pose.z), pose.z);
    controller.face(pose.headingRad);
    sfWalkFrom.x = pose.x;
    sfWalkFrom.z = pose.z;
    follow.setYaw(pose.headingRad + Math.PI);
    follow.snap();
    // A button still down from before the move is not an instruction for after it. A Waymore
    // moves its passenger along every moment, which is not a reason to stop looking behind.
    if (layers?.inSeat !== true) {
      gamepad.release();
    }
  }

  /** Whether a car's width is free of walls from just behind (x, z) to well ahead of it. */
  function hasRoomToDrive(x: number, z: number, headingRad: number, groundY: number): boolean {
    const sin = Math.sin(headingRad);
    const cos = Math.cos(headingRad);
    carBlockers.refresh(x, z);
    let before = groundY;
    for (let along = -2; along <= 10; along += 1.5) {
      const atX = x + sin * along;
      const atZ = z + cos * along;
      if (sfPreview !== null) {
        // Step by step: ten metres down a steep street is a long way below where it started.
        const here = sfHeightAt(atX, atZ);
        if (Math.abs(here - before) > 1) {
          return false;
        }
        before = here;
        continue;
      }
      for (const box of carBlockers.list) {
        if (pushOut(atX, atZ, 1.2, box) !== null) {
          return false;
        }
      }
    }
    return true;
  }

  /** How far it is to the edge of the road that way, if the player is on one and it is near. */
  function kerbFrom(
    from: { x: number; z: number },
    towardsX: number,
    towardsZ: number,
  ): number | null {
    if (sfPreview?.isRoad(from.x, from.z) !== true) return null;
    for (let awayM = 0.25; awayM < 6; awayM += 0.25) {
      if (!sfPreview.isRoad(from.x + towardsX * awayM, from.z + towardsZ * awayM)) return awayM;
    }
    return null;
  }

  /**
   * Parks the car beside the pose: close enough to get in without a step, and facing the way
   * the player is looking. If that way is a wall it tries the other side, then along the street
   * in the other directions, because a car handed over nose first against a building is a chore.
   * In the San Francisco model it goes to the nearest kerb instead, which may be a step away.
   */
  function bringCar(pose: Pose): void {
    sharedRide?.reclaim();
    const parkCar = (at: Pose): void => {
      car.park(at.x, at.z, at.headingRad);
      car.groundY = drivableHeightAt(at.x, at.z);
    };
    let kerb: Pose | null = null;
    if (sfPreview !== null && layers !== null && layers.laidAt(pose.x, pose.z) !== null) {
      carBlockers.refresh(pose.x, pose.z);
      kerb = kerbBeside(pose, districtRoads(), carBlockers.list, surfaceAt);
    } else if (sfPreview !== null) {
      kerb = findSfKerbPark(sfPreview.heightfield, pose, sfPreview.isRoad);
    }
    if (kerb !== null) {
      parkCar(kerb);
      return;
    }
    const groundY = drivableHeightAt(pose.x, pose.z);
    const posts =
      sfPreview === null && city !== null
        ? postsNear(city.tiles(), deltaLayer?.features() ?? [], pose)
        : [];
    let fallback: Pose | null = null;
    let roomy: Pose | null = null;
    for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const headingRad = pose.headingRad + turn;
      const sin = Math.sin(headingRad);
      const cos = Math.cos(headingRad);
      // Towards the nearer kerb. The other way is the middle of the road, and all the traffic.
      const isKerbLeft =
        sfPreview !== null && !sfPreview.isRoad(pose.x + cos * 4, pose.z - sin * 4);
      for (const side of isKerbLeft ? [-1, 1] : [1, -1]) {
        // Along the kerb, all four wheels in the road. Where that is too close to the player to
        // stand beside them, a car's length further on. The map of the roads is good to a metre.
        const kerbM = kerbFrom(pose, -cos * side, sin * side);
        const acrossM = kerbM === null ? 2.2 : kerbM - 1.8;
        const alongM = acrossM < 2 ? 4.4 : 1.5;
        const x = pose.x + sin * alongM - cos * acrossM * side;
        const z = pose.z + cos * alongM + sin * acrossM * side;
        fallback ??= { x, z, headingRad };
        if (!hasRoomToDrive(x, z, headingRad, groundY)) {
          continue;
        }
        if (isClearOfPosts({ x, z, headingRad }, posts)) {
          parkCar({ x, z, headingRad });
          return;
        }
        roomy ??= { x, z, headingRad };
      }
    }
    const second = roomy ?? fallback;
    if (second !== null) {
      parkCar(second);
    }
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
    // Somebody else's car stays in the street it belongs to.
    if (loan !== null && mode === 'driving') exitVehicle();
    else if (friendsCar() !== null) exitPassenger(true);
    settleUp();
    tyreSmoke.clear();
    sfPreview.dispose();
    sfPreview = null;
    layers?.enter('mission');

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
    // Never below the street: from inside a shop the way back is up, since the shop is gone.
    controller.teleport(
      sfReturnPoint.x,
      Math.max(sfReturnPoint.y, drivableHeightAt(sfReturnPoint.x, sfReturnPoint.z)),
      sfReturnPoint.z,
    );
    // Survival lands the character on the next frame by itself — `mayFly` narrows back and
    // `flight.step` stops. Creative keeps the flight, which is what creative is for.
    if (!gamemode.rules.mayFly) {
      flight.cancel();
      animator?.hold(null);
    }

    moveTrashTo(sfReturnPoint.x, sfReturnPoint.z);
    setCityVisible(true);
    // Shown rather than left to the frame loop, which only decides between the placeholder
    // plane and a streamed city when there *is* a streamer: with `cityBaseUri: null` nothing
    // would ever turn the reference grid back on, and leaving the preview would drop the
    // player into empty space.
    ground.visible = true;
    grid.visible = true;
    applyCameraOwner();
  }

  /** Free roam's own way in: progress to the menu, failure to the menu, nothing in the chat. */
  async function enterFreeRoam(
    report: (progress: LoadProgress) => void,
    signal: AbortSignal,
  ): Promise<void> {
    report({ label: 'Downloading San Francisco', fraction: 0 });
    let preview: SfPreview;
    try {
      preview = await loadSfPreview({
        modelUrl: SF_MODEL_URL,
        georefUrl: SF_GEOREF_URL,
        startAt: cityStart,
        signal,
        onProgress: (fraction) => {
          if (fraction === null) {
            report({ label: 'Downloading San Francisco' });
          } else if (fraction < 1) {
            report({ label: 'Downloading San Francisco', fraction });
          } else {
            report({ label: 'Building the city' });
          }
        },
      });
    } catch (error) {
      if (!signal.aborted) {
        // The loader's own message is written for whoever keeps the repository.
        console.warn('San Francisco did not load:', error);
      }
      throw new Error(
        'The full city could not be loaded here. Neighborhood story does not need it to start.',
        {
          cause: error,
        },
      );
    }
    if (signal.aborted) {
      preview.dispose();
      return;
    }
    showSfPreview(preview, true);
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

  // Friends bring their own cars, and strangers in the Mission share the server's.
  const friendRides =
    session === 'free'
      ? createFriendRides({
          scene,
          budget: sceneBudget,
          materials,
          ground: {
            heightAt: (x, z, nearY) => atLevel(nearY, () => wheelHeightAt(x, z)),
            isClear: isClearFor,
          },
        })
      : null;

  // The same GLB the local player uses, and the same one-download rule: nothing is fetched
  // until a snapshot for somebody else arrives. `seats` is the rigid assembly: a remote
  // driver's stream moves the shared car, and remote passengers are drawn on it.
  const remotePlayers: RemotePlayers = createRemotePlayers({
    scene,
    materials,
    characterUrl,
    drunkClipsUrl,
    seats: remoteVehicles,
    ...(friendRides === null ? {} : { rides: friendRides }),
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
          controller.teleport(x, feetHeightAt(x, z), z);
        },
        // The whole city has ground and houses everywhere, long before one gets there.
        built: (x, z) =>
          sfPreview !== null ||
          (city !== null &&
            city.tile(tileIdFromCoord(tileCoordFromLocal({ x, y: 0, z }))) !== null),
      },
    }),
    builderCommand(builder, () => touchMode().active),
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
        const groundY = feetHeightAt(spot.x, spot.z);
        if (kind === 'trash') {
          trash.spawnBag(spot.x, spot.z, groundY);
        } else {
          trash.spawnPickup(kind, spot.x, spot.z, groundY);
        }
        if (!mixer.cue('putDown')) {
          mixer.play('placeItem');
        }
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
  const touch: TouchControls = createTouchControls({
    container,
    canvas: renderer.domElement,
    openChat: (initial) => {
      chat.openNow(initial);
    },
  });
  /** To friends, while there are any. */
  let deliverChat: ((text: string) => boolean) | null = null;
  let linesSaid = 0;
  chat.setSayHandler((text) => {
    const isDelivered = deliverChat?.(text) ?? false;
    linesSaid += 1;
    // Among friends it is them who are talked to, unless somebody is right in front.
    if (health > 0) {
      layers?.tell(text, controller.headingRad, isDelivered ? HEARD_AMONG_FRIENDS_M : HEARD_M);
    }
    return isDelivered;
  });

  let animator: Animator | null = null;
  let dressed: DressedCharacter | null = null;
  let wornLook =
    options.look ?? (appearance === undefined ? DEFAULT_LOOK : lookFromAppearance(appearance));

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
      dressed = dressCharacter(character, wornLook, options.pictures ?? ((): null => null));
      // Only a character the dresser does not know still wears its own mesh, and its tints.
      if (dressed.triangles === 0 && appearance !== undefined && !isUntinted(appearance)) {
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
      if (!character.clips.has('driving')) borrowClips(character.clips);
      if (character.unrecognised.length > 0) {
        console.warn(
          `Character exported clips with no runtime binding: ${character.unrecognised.join(', ')}`,
        );
      }
    },
  );

  /** Without them she stands up in a chair and at the wheel. Never holds up the start. */
  function borrowClips(own: LoadedCharacter['clips']): void {
    loadClipSet({ url: DEFAULT_CHARACTER_URL, label: 'seated and flying clips' })
      .then((clips) => {
        animator?.addClips(clipsToBorrow(own, clips));
        if (mode !== 'onFoot') animator?.hold('driving');
      })
      .catch((error: unknown) => {
        console.warn('Seated and flying clips failed to load.', error);
      });
  }

  let mode: PlayerMode = 'onFoot';
  /** Seats in one another's cars. Only friends have a room that gives them out. */
  const sharedRide =
    friendRides === null
      ? null
      : createSharedRide({
          rides: friendRides,
          own: { body: car, frame: car.root },
          mode: () => mode,
          driven: drivenByMe,
          showOwn: (isHere) => {
            car.root.visible = isHere;
          },
          placeOwn: ({ position, rotation }) => {
            car.park(position.x, position.z, rotation.y);
            car.groundY = position.y;
          },
          letGo: (body) => {
            if (loan?.ride === body) {
              leaveWheel();
              loan = null;
              mode = 'passenger';
            }
            if (body === car && mode === 'driving' && drivenBike() === null && loan === null) {
              sitDown();
            }
            if (rolling?.ride === body) rolling = null;
            if (body !== car) (body as LoanedRide).forget?.();
          },
          takeWheel: takeFriendsWheel,
          sitDown,
          standUp: () => {
            exitPassenger(true);
          },
        });
  const seatPicture = createSeatPicture(container);
  /** Friends are drawn where they were at this moment, and those in a car all at the same one. */
  let friendsNowMs = Date.now();
  /** The wire, when connected. `null` is the offline game, exactly as it always was. */
  let vehicleNet: VehicleNetPort | null = null;
  /** The shared vehicle the local player drives. The local drivable `car` is its body on
   * this screen; the pooled mesh for the id is hidden so there is never a ghost twin. */
  let sharedDriveId: VehicleId | null = null;
  /** The shared vehicle the local player rides in as a passenger. */
  let sharedPassengerId: VehicleId | null = null;
  let health = MAX_HEALTH;
  const drunkenness = createDrunkenness(Math.random);
  /** The drunkenness and the boost state the car's current tuning was built for. See `retuneCar`. */
  let carTunedAt = 0;
  let carTunedBoost = false;
  let carTunedFrom = DEFAULT_VEHICLE_TUNING;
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
  /** Seconds as whoever is playing has them. What time can be slowed for is on `slowTime`. */
  let elapsedS = 0;
  let lastPunchAtS = Number.NEGATIVE_INFINITY;
  let lastCarHitAtS = Number.NEGATIVE_INFINITY;
  /**
   * Which entry of `BUILDING_KINDS` the build key places. Stepped by `[` and `]`. Starts on the
   * bay-window house: the first building most players put up is the one the story ends around.
   */
  let buildingChoice = 1;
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
    // And once the pack is in, `layers/sound-layer.ts` puts down one foot at a time instead.
    const moving = mode === 'onFoot' && health > 0 && !mixer.cuesReady('body');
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
      haptics.play('handbrake');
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
  let diedAtS = 0;
  let lastFullNoteS = -Infinity;
  let lastSwing: SwingClip | null = null;

  /** Whether the player may stand back up on their own. Online, the server decides. */
  function mayRespawn(): boolean {
    return (
      health <= 0 &&
      vehicleNet === null &&
      !netRespawnPending &&
      // Whoever goes down while they are wanted gets up at the police station.
      wantedStars() === 0 &&
      !isInCustody() &&
      elapsedS - diedAtS > RESPAWN_DELAY_S
    );
  }

  /** The offline respawn: what the relay does for a connected player, without the relay. */
  function respawn(at: { readonly x: number; readonly z: number } = player.position): void {
    getOut();
    health = MAX_HEALTH;
    // Left by a relay that went away before it raised them, it would be where the next one does.
    wakeSpot = null;
    // Or the drain that killed them carries straight on through the new life.
    drunkenness.sober();
    haptics.play('respawn');
    layers?.vacate();
    if (sfPreview !== null) {
      // The nearest street to wherever that was. Back to the first one would be an hour's walk.
      const { x, z } = at;
      standNear({ x, z }, () => {
        arriveInSf({ x, z });
      });
    } else {
      placePlayer({ x: spawnX, z: spawnZ, headingRad: MISSION_START.headingRad });
    }
    animator?.release();
  }

  /** A blow that shook them, which is not how a drink too many wears one down. */
  let lastKnockAtS = -Infinity;
  /** Where somebody the relay is about to raise is to wake, in place of where it says. */
  let wakeSpot: { readonly x: number; readonly z: number } | null = null;

  /** Out of whatever the player was in or up to, and onto the pavement at (x, z), well again. */
  function wakeAt(x: number, z: number): void {
    controller.flying = false;
    if (vehicleNet === null) {
      respawn({ x, z });
      return;
    }
    // Health and cars are the relay's there. Only the walk is not.
    if (health <= 0) {
      wakeSpot = { x, z };
      return;
    }
    layers?.vacate();
    if (mode === 'driving') {
      exitVehicle();
      releaseSharedDrive();
    } else if (mode === 'passenger') {
      exitPassenger(true);
    }
    flight.cancel();
    animator?.hold(null);
    standNear({ x, z }, () => {
      const { player: spot } = streetInSf({ x, z });
      placePlayer(spot);
      moveTrashTo(spot.x, spot.z);
    });
    applyCameraOwner();
  }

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
      diedAtS = elapsedS;
      haptics.play('death');
      animator?.play('death');
      // How to fly is no news to somebody who reads "You died".
      hud.note('', 0);
      // The death clip has the body now; a queued or mid-flight swing has nothing left to
      // protect, exactly as the jump's takeover reasons.
      combat.cancel();
    } else if (reaction) {
      lastKnockAtS = slowTime.playerS;
      haptics.play('hurt');
      animator?.play('ribHit');
      dressed?.setExpression('hurt', HURT_FACE_S);
      playerVoice.say('hit');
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
  function consume(item: 'food' | 'drink' | 'coffee' | 'sushi', isNamed = true, had?: Meal): void {
    // Good for exactly what a burrito is, and the story does not mind which it was.
    const kind = item === 'sushi' ? 'food' : item;
    // No clip plays. Neither pack ships an eat or a drink animation — the closest Mixamo
    // clips ("Drinking", "Drinking Fountain") were never downloaded — so consuming is still
    // instant. It is no longer silent, and the sound is currently carrying the whole beat.
    const effect = kind === 'food' ? 'eat' : 'drink';
    mixer.play(effect);
    haptics.play(effect);
    storyEvents.push({ kind: 'use', item: kind });
    dressed?.setExpression('eating', EATING_FACE_S);
    const before = health;
    if (had !== undefined) heal(mealHealth(had));
    else heal(kind === 'food' ? FOOD_HEALTH : DRINK_HEALTH);
    const gained = Math.round(health - before);
    if (gained > 0) hud.note(`${picture('heart', 'health')}+${String(gained)}`);
    else if (isNamed) hud.note(pictured('check', had?.name ?? ITEM_NAMES[item]));
    if (kind === 'coffee') {
      // Not a cure, whatever anybody says, but it helps.
      drunkenness.coffee();
    }
    if (kind !== 'drink') {
      return;
    }
    drunkenness.drink();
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
    if (drunkenness.level > 0) {
      applyDamage(drunkenness.update(deltaS), false);
    }
    const wasDrunk = animator?.drunk ?? false;
    const drunk = drunkenness.level > 0;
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

    // The walk, the camera and the car all stop at the same moment, when the level reaches zero.
    // A sober-looking player watching a horizon that still tips reads it as a broken camera.
    // Sober returns `NO_SWAY` by identity, so it costs nothing per frame.
    const sway = drunk && !accessibility.reduceMotion;
    follow.setSway(sway ? dizzySway(slowTime.playerS, drunkenness.level, exertion) : NO_SWAY);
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
    const factory = loan?.ride.tuning ?? DEFAULT_VEHICLE_TUNING;
    if (
      Math.abs(drunkenness.level - carTunedAt) <= 0.01 &&
      boost.active === carTunedBoost &&
      factory === carTunedFrom
    ) {
      return;
    }
    carTunedFrom = factory;
    carTunedAt = drunkenness.level;
    carTunedBoost = boost.active;
    // Boost on the outside: drinking multiplies the car it is applied to, and the boost
    // multiplies whatever car you are actually driving. Composed the other way the drunk gains
    // would silently scale the boost as well.
    drivenCar().tuning = boostedTuning(drunkTuning(factory, drunkenness.level), boost.active);
  }

  function enterCar(): void {
    mode = 'driving';
    // Six bare pictures on the glass, and nothing says which one goes: that comes first. Keys are
    // where every other game has them.
    const isNewToPedals = isTouchLabels(handLabels()) && riding === 'car';
    if (!isNewToPedals || !hintOnce('drive')) hintOnce('lookBack');
    if (riding === 'car') {
      mixer.play('carEnter');
    }
    haptics.play('carDoor');
    if (riding === 'car') mixer.cue('seatBelt', { delayS: 0.55 });
    // The engine starts with the door, not with the throttle: an idling car you are sitting in
    // is the sound that tells you the mode changed. `engineGain` keeps it under everything else
    // until you actually pull away. A bicycle has none.
    if (riding === 'car') {
      engine ??= mixer.loop('carDriving', {
        rate: ENGINE_IDLE_RATE,
        gain: engineGain(0),
        fadeInS: 0.2,
      });
    }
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

  /** Puts the player on a seat, leaning with the hill the way the whole car does. */
  function sitOn(ride: Object3D, x: number, y: number, z: number): void {
    ride.updateWorldMatrix(true, false);
    ride.getWorldQuaternion(player.quaternion);
    ride.localToWorld(player.position.set(x, y, z));
  }

  /**
   * Whether somebody can stand at a point beside a car they are getting out of: on the same
   * street rather than over a drop or on a roof, not in a wall or another car, and with no wall
   * between them and the seat.
   */
  function isRoomToStepOut(from: { x: number; z: number }, x: number, z: number): boolean {
    const steps = 4;
    let before = drivableHeightAt(from.x, from.z);
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const y = drivableHeightAt(from.x + (x - from.x) * t, from.z + (z - from.z) * t);
      if (Math.abs(y - before) > 0.9) {
        return false;
      }
      before = y;
    }
    playerBlockers.refresh(x, z);
    return playerBlockers.list.every(
      (box) =>
        box.maxY <= before + 0.3 ||
        (pushOut(x, z, PLAYER_RADIUS_M, box) === null && wallAhead(from, { x, z }, 0, box) > 1),
    );
  }

  /** Hands off the wheel, for the pavement or for another seat. */
  function leaveWheel(): void {
    if (riding === 'car') {
      mixer.play('carExit');
    }
    haptics.play('carDoor');
    engine?.stop(0.25);
    engine = null;
    // Stepping out mid-skid leaves the handbrake howling in a car nobody is in, and leaves the
    // press armed so the next drive would start already spent.
    handbrake?.stop(0.1);
    handbrake = null;
    handbrakeSound.cancel();
  }

  function exitVehicle(): void {
    mode = 'onFoot';
    leaveWheel();
    animator?.hold(null);
    // Step out to the side, clear of the shell, and hand control back level. A bike is
    // hopped off at the saddle; a car is left by the driver's door.
    const from = (drivenBike() ?? drivenCar()).state;
    const size = loan?.ride ?? (riding === 'bike' ? OWN_BIKE_SIZE : OWN_CAR_SIZE);
    const { x, z } = findStepOut(
      from,
      {
        sideM: size.halfWidthM + 0.65,
        endM: size.halfLengthM + 0.6,
        door: 1,
        doorM: loan?.ride.cabin?.hipZ ?? 0,
      },
      (atX, atZ) => isRoomToStepOut(from, atX, atZ),
    );
    if (loan !== null) {
      settleUp();
      rolling = loan;
      loan = null;
    }
    controller.face(from.headingRad);
    // On the pavement beside the car, not at `y = 0`. Zero is the placeholder plane's height
    // and nothing else's: the Mission's streets are 9 to 15 m up and San Francisco's run past
    // 80, so stepping out used to drop the character through the world and leave him under it.
    // Street height: with the door against a wall this point is under somebody's roof.
    controller.teleport(x, drivableHeightAt(x, z), z);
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
    haptics.play('carDoor');
    footsteps?.stop(FOOTSTEP_FADE_OUT_S);
    footsteps = null;
    flight.cancel();
    controller.flying = false;
    animator?.hold('driving');
    seatLocalPassenger();
  }

  const OWN_CAR: FriendRide = Object.freeze({ kind: 'car', paint: 0 });
  const driverSeat = new Vector3();
  function drivenByMe(): DrivenCar | null {
    if (mode !== 'driving' || drivenBike() !== null) return null;
    const { root, state } = drivenCar();
    const cabin = loan?.ride.cabin ?? null;
    if (cabin === null) driverSeat.set(SEAT_OFFSET.x, SEAT_OFFSET.y, SEAT_OFFSET.z);
    else driverSeat.set(cabin.seatX, cabin.hipY - SEAT_HIP_Y_M, cabin.hipZ);
    root.updateWorldMatrix(true, false);
    const { x, y, z } = root.localToWorld(driverSeat);
    const { headingRad, speedMps } = state;
    return {
      ride: loan?.ride.looks ?? OWN_CAR,
      body: loan?.ride ?? car,
      frame: root,
      at: { x, y, z, headingRad, speedMps },
      isKept: loan === null || loan.ride.forget !== undefined,
    };
  }

  /** From the wheel or the pavement into another seat. */
  function sitDown(): void {
    if (mode === 'passenger') return;
    if (mode === 'driving') leaveWheel();
    else mixer.play('carEnter');
    haptics.play('carDoor');
    footsteps?.stop(FOOTSTEP_FADE_OUT_S);
    footsteps = null;
    flight.cancel();
    controller.flying = false;
    mode = 'passenger';
    animator?.hold('driving');
  }

  /** To the wheel of a friend's car, which goes on at the speed it has. */
  function takeFriendsWheel({ id, ride }: SharedCar): boolean {
    const body = friendRides?.bodyOf(id) ?? null;
    if (body === null || health <= 0) return false;
    const { car: theirs, frame } = body;
    const { x, z, headingRad, speedMps } = theirs;
    const { y } = frame.position;
    const was = mode;
    mode = 'onFoot';
    if (ride.kind === 'car') {
      car.root.visible = true;
      car.park(x, z, headingRad, speedMps);
      car.groundY = y;
      riding = 'car';
      enterCar();
      return true;
    }
    const lent = rideOf(theirs, {
      isOpen: true,
      follow: (pose) => {
        followLoan(theirs, pose);
      },
      giveBack: () => {
        settleCar(theirs);
      },
    });
    if (lent === null || !lend(lent) || loan === null) {
      mode = was;
      return false;
    }
    loan.car?.park(x, z, headingRad, speedMps);
    loan.settle(1);
    return true;
  }

  /** On into whatever seat a friend's car has for the player, wherever that is this frame. */
  function rideAlong(): void {
    const at = sharedRide?.seat ?? null;
    const body = at === null ? null : (friendRides?.bodyOf(at.car.id) ?? null);
    if (at === null || body === null || !isCarKind(at.car.ride.kind)) return;
    const { x, y, z } = bodyAt(at.car.ride.kind, at.seat);
    sitOn(body.frame, x, y, z);
  }

  /** The car a friend drives the player in, `null` everywhere else. */
  function friendsCar(): FriendBody | null {
    const at = mode === 'passenger' ? (sharedRide?.seat ?? null) : null;
    return at === null ? null : (friendRides?.bodyOf(at.car.id) ?? null);
  }

  function friendsCabin(): Cabin {
    const at = sharedRide?.seat ?? null;
    return at !== null && isCarKind(at.car.ride.kind)
      ? cabinAt(at.car.ride.kind, at.seat)
      : OWN_CABIN;
  }

  /** One with a seat for the player, within reach. */
  function friendsCarNear(): number | null {
    if (mode !== 'onFoot' || health <= 0 || controller.flying) return null;
    if ((layers?.room ?? null) !== null) return null;
    return sharedRide?.near(player.position) ?? null;
  }

  /** Out by the door beside the seat, onto the ground the car is on. */
  function leaveFriendsCar(seat: number, { frame, car: left }: FriendBody): void {
    mode = 'onFoot';
    mixer.play('carExit');
    haptics.play('carDoor');
    animator?.hold(null);
    const size = { sideM: left.spec.widthM / 2 + 0.65, endM: left.spec.lengthM / 2 + 0.6 };
    const door = seat % 2 === 0 ? 1 : -1;
    const doorM = friendsCabin().hipZ;
    atLevel(frame.position.y, () => {
      const { x, z } = findStepOut(left, { ...size, door, doorM }, (atX, atZ) =>
        isRoomToStepOut(left, atX, atZ),
      );
      controller.face(left.headingRad);
      controller.teleport(x, drivableHeightAt(x, z), z);
    });
  }

  /**
   * Step out of the passenger seat onto the street beside the car. `notify` is false when
   * the exit was not the player's choice — a dropped connection — where there is nobody
   * left to tell.
   */
  function exitPassenger(notify: boolean): void {
    const inFriends = friendsCar();
    if (inFriends !== null) {
      leaveFriendsCar(sharedRide?.seat?.seat ?? 1, inFriends);
      return;
    }
    const vehicleId = sharedPassengerId;
    sharedPassengerId = null;
    mode = 'onFoot';
    mixer.play('carExit');
    haptics.play('carDoor');
    animator?.hold(null);
    if (notify && vehicleId !== null) {
      vehicleNet?.unseat(vehicleId);
    }
    const pose = vehicleId === null ? null : remoteVehicles.poseOf(vehicleId);
    const from = {
      x: pose?.x ?? player.position.x,
      z: pose?.z ?? player.position.z,
      headingRad: pose?.headingRad ?? 0,
    };
    // The passenger door is the -x side — the mirror of the driver's exit.
    const { x, z } = findStepOut(from, { sideM: 1.6, endM: 2.8, door: -1 }, (atX, atZ) =>
      isRoomToStepOut(from, atX, atZ),
    );
    // Street height: with the door against a wall this point is under somebody's roof.
    atLevel(player.position.y, () => {
      controller.teleport(x, drivableHeightAt(x, z), z);
    });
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

  /** Up or down a kerb, a roof or a jump: still beside the car. */
  const BOARD_HEIGHT_M = 2;

  /** Distance from the player to the nearest point on the local car's body, in metres. */
  function distanceToCarBody(): number {
    // A friend is out in it.
    if (sharedRide !== null && !car.root.visible) return Infinity;
    // Height counts past arm's length, or a car can be boarded from the sky over it.
    const above = Math.max(0, Math.abs(player.position.y - car.groundY) - BOARD_HEIGHT_M);
    return Math.hypot(bodyDistanceAt(car.state.x, car.state.z, car.state.headingRad), above);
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
      syncPausedSound();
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
      syncPausedSound();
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
    drawnRatio: () => film.getPixelRatio(),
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
    controller: gamepadSettings,
    onVibrationChange: () => {
      haptics.play('sample');
    },
  });

  const streetsHere = createStreetsHere(
    () => (sfPreview === null ? 'mission' : 'city'),
    () => layers?.roads() ?? [],
  );
  const waypoint = createWaypoint({
    budget: sceneBudget,
    container,
    streets: streetsHere,
    onCue: (cue) => {
      const { name, strength } = WAY_CUES[cue];
      mixer.cue(name, { strength });
      if (cue === 'arrived') haptics.play('objectiveDone');
      if (cue === 'onTrack') haptics.play('menuMove');
    },
  });
  // Only a city has the flat in it.
  const savedPlaces = createSavedPlaces(undefined, isCitySession ? placeOf(HOME_PIN) : null);
  // The map draws the stops itself. Only the search has to be told of them.
  const stops = STOPS.filter(({ isSoon }) => !isSoon).map(stopPin);
  const finder = createPlaceFinder({
    pins: () => (sfPreview === null ? pinsNow() : [...pinsNow(), ...stops]),
    own: savedPlaces,
    // The Mission block is laid out in a frame of its own, where no address would be right.
    hasAddresses: () => sfPreview !== null,
    loadBook: loadAddressBook,
    frontOf: (spot) =>
      frontOf(spot, {
        heightAt: sfHeightAt,
        isRoad: (x, z) => {
          const laid = layers?.laidAt(x, z) ?? null;
          return laid === null ? sfPreview?.isRoad(x, z) === true : laid === 'road';
        },
      }),
  });
  const mapLand = createMapLand();
  const map: MapPanel = createMapPanel({
    mount: container,
    land: mapLand,
    onPin: (pin) => {
      waypoint.toggle(pin);
      haptics.play('menuConfirm');
    },
    onGo: goThere,
    finder,
    saved: savedPlaces,
    onSound: (sound) => {
      haptics.play(sound === 'move' ? 'menuMove' : 'menuConfirm');
      mixer.cue(MAP_CUES[sound]);
    },
  });
  const mapTrip = createDoorFade(container);
  const mapWish = createMapWish();
  /** When somebody last had to wait for the ground under them. */
  let waitedMs = -Infinity;
  const phoneHand = createPhoneInHand({
    camera,
    clearance: (from, to) => cameraClearance(from, to),
    canvas: renderer.domElement,
    follow,
    isStill: () => accessibility.reduceMotion,
    look: () => wornLook,
    body: () => ({
      root: player,
      mode,
      speedMps:
        mode === 'driving' ? (drivenBike() ?? drivenCar()).state.speedMps : controller.speedMps,
      isShutIn: loan?.ride.cabin?.isOpaque === true,
      safety: {
        alive: health > 0,
        verticalMps: mode === 'onFoot' ? controller.verticalMps : 0,
        grounded: mode !== 'onFoot' || controller.grounded,
        flying: mode === 'onFoot' && controller.flying,
        speedMps: mode === 'onFoot' ? controller.speedMps : 0,
        sinceHurtS: slowTime.playerS - lastKnockAtS,
      },
    }),
    face: (headingRad) => {
      controller.face(headingRad);
    },
    waypoint,
    streets: streetsHere,
    land: mapLand,
    landSource: currentMapSource,
  });
  const selfiePose = createSelfiePose();
  const handPose = createHandPose();
  /** Everything solid that could be landed on, which is only asked for when somebody lands. */
  const landingBlockers = createBlockerCache(LANDING_REACH_M, 0);

  /** Only for the fun of it: where time or a trip across town means something, nobody skips it. */
  const mayGoThere = (): boolean =>
    session === 'free' &&
    sfPreview !== null &&
    health > 0 &&
    !held &&
    !layersBusy() &&
    wantedStars() === 0;

  /** What the city's ground is, on the model and on the land that a layer has added to it. */
  function landInSf(
    { heightfield, isRoad }: Pick<SfPreview, 'heightfield' | 'isRoad'>,
    x: number,
    z: number,
  ): LandSurface {
    return layers?.surfaceAt(x, z) ?? sfLandAt(heightfield, isRoad, x, z);
  }

  /**
   * The same for the map, which shows all of the city and not only what has been fetched, and sees
   * it from above: a freeway and not the street under it.
   */
  function drawnInSf(
    drawn: Pick<SfPreview, 'heightfield' | 'isRoad'>,
    x: number,
    z: number,
  ): LandSurface {
    // prettier-ignore
    const map = sfPreview?.outer?.map;
    return map?.covers(x, z) === true
      ? (atLevel(Infinity, () => layers?.surfaceAt(x, z)) ?? map.surfaceAt(x, z))
      : atLevel(Infinity, () => landInSf(drawn, x, z));
  }
  function mapHeightAt(x: number, z: number): number {
    const map = sfPreview?.outer?.map;
    return atLevel(Infinity, () =>
      map?.covers(x, z) === true ? (layers?.landAt(x, z) ?? map.heightAt(x, z)) : sfHeightAt(x, z),
    );
  }

  function landingGround(preview: SfPreview, walls: readonly Blocker[]): LandingGround {
    const isWalled = blockedBy(walls);
    return {
      heightAt: sfHeightAt,
      isSea: (x, z) => landInSf(preview, x, z) === 'sea',
      surfaceAt: (x, z) => landInSf(preview, x, z),
      isBlocked: (x, z) => isWalled(x, z) || company.isStoodOn(x, z),
    };
  }

  const stuckWatch = createStuckWatch();

  /** Whoever is where there is no way out of finds themselves on the nearest pavement. */
  function stepRescue(deltaS: number, pushRad: number | null): void {
    const preview = sfPreview;
    const { x, y, z } = player.position;
    // From a chase nobody is lifted out, and a room has a door.
    if (
      preview === null ||
      controller.flying ||
      wantedStars() > 0 ||
      held ||
      layersBusy() ||
      (layers?.room ?? null) !== null
    ) {
      stuckWatch.reset();
      return;
    }
    const says = stuckWatch.step(deltaS, x, z, pushRad);
    if (says === 'fine') return;
    if (says === 'ask') {
      landingBlockers.refresh(x, z);
      // What can be jumped on or over shuts nobody in.
      const walls = landingBlockers.list.filter(({ maxY }) => maxY - y > CLIMB_M);
      if (!isShutIn(landingGround(preview, walls), x, z)) return;
    }
    mapTrip.run(() => {
      if (sfPreview !== preview || health <= 0 || mode !== 'onFoot') return;
      landingBlockers.refresh(x, z);
      const spot = findLanding(landingGround(preview, landingBlockers.list), x, z);
      if (spot === null) return;
      placePlayer(spot);
      moveTrashTo(spot.x, spot.z);
    });
  }

  /**
   * To a place on the map, in the blink of a door. Whatever the player was in or doing stays
   * behind, and the car comes along where there is a kerb for it.
   */
  function goThere(to: MapPin): void {
    if (mayGoThere()) landBy(to);
  }

  function landBy(to: MapPin): void {
    // Out of the water first, by the map: the ground of a far shore has not been fetched yet.
    const ashore = isIslandSide(to.x, to.z) ? undefined : sfPreview?.outer?.map?.ashore(to.x, to.z);
    const pin =
      ashore === undefined || layers?.landAt(to.x, to.z) != null ? to : { ...to, ...ashore };
    map.close();
    haptics.play('menuConfirm');
    mixer.cue('travel');
    mapTrip.run(
      () => {
        const preview = sfPreview;
        if (preview === null || health <= 0) return;
        const landing = (x: number, z: number): Pose | null => {
          landingBlockers.refresh(x, z);
          return landingFor(
            { ...pin, x, z },
            landingGround(preview, landingBlockers.list),
            layers?.arrival('airport') ?? null,
          );
        };
        let spot = landing(pin.x, pin.z);
        // Brought ashore from far out, past the walls that were asked for: once more, from there.
        if (
          spot !== null &&
          (pin.kind === 'spot' || pin.kind === 'friend') &&
          Math.hypot(spot.x - pin.x, spot.z - pin.z) > LANDING_REACH_M / 2
        ) {
          spot = landing(spot.x, spot.z);
        }
        if (spot === null) return;
        // Not before there is somewhere to go: a room that was left is not there to stay in.
        layers?.vacate();
        if (mode === 'driving') {
          exitVehicle();
          releaseSharedDrive();
        } else if (mode === 'passenger') {
          exitPassenger(true);
        }
        flight.cancel();
        controller.flying = false;
        animator?.hold(null);
        placePlayer(spot);
        if (vehicleNet === null) {
          const stall = bayStall(spot.x, spot.z);
          const kerb = stall ?? findKerbBeside(preview.heightfield, spot, preview.isRoad);
          if (kerb !== null && (stall !== null || layers?.landAt(spot.x, spot.z) == null)) {
            sharedRide?.reclaim();
            car.park(kerb.x, kerb.z, kerb.headingRad);
            car.groundY = drivableHeightAt(kerb.x, kerb.z);
          }
        }
        moveTrashTo(spot.x, spot.z);
        applyCameraOwner();
      },
      groundComesAt(pin.x, pin.z, LANDING_REACH_M),
    );
  }

  /** For a fade: whether the ground of a far part of town has come, or is not going to. */
  function groundComesAt(x: number, z: number, roundM?: number): () => boolean {
    const { outer = null, close = null } = sfPreview ?? {};
    const askedMs = performance.now();
    return () => {
      const waitMs = performance.now() - askedMs;
      const isFirm = outer === null || outer.isReady(x, z, roundM) || waitMs > GROUND_WAIT_MS;
      // Where a phone has only the simple houses so far, a moment more in the dark brings the rest.
      return (close === null || close.isReady(x, z) || waitMs > HOUSES_WAIT_MS) && isFirm;
    };
  }

  /**
   * Fetches the city ahead of the player. Whoever is somewhere before its ground is, which takes a
   * leap across town or a very bad line, waits in the dark and is then stood on it.
   */
  function stepOuterCity(): void {
    const outer = sfPreview?.outer ?? null;
    const { x, z } = player.position;
    sfPreview?.close?.step(x, z, held);
    if (outer === null) return;
    outer.step(x, z, held);
    if (mapTrip.busy || travelling || outer.isReady(x, z)) return;
    // Under the street, a train is faster than any download. The ground is for the way up.
    if ((layers?.room ?? null) !== null) return;
    // Not again and again on a line that has gone dead: the survey underneath is walkable.
    if (performance.now() - waitedMs < 2 * GROUND_WAIT_MS) return;
    waitedMs = performance.now();
    mapTrip.run(
      () => {
        // What is driven finds its own height every frame, and what flies has no need of one.
        if (sfPreview?.outer !== outer || mode === 'driving' || controller.flying) return;
        if ((layers?.room ?? null) !== null) return;
        controller.teleport(
          player.position.x,
          feetHeightAt(player.position.x, player.position.z),
          player.position.z,
        );
      },
      groundComesAt(x, z),
    );
  }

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
      yield* deltaLayer?.blockers(tile) ?? tile.scene.blockers;
    }
  }

  /**
   * The default spawn's map. One object for the life of the runtime — what it draws changes as
   * tiles arrive, but the source describing it never does.
   */
  const cityMapSource: MapSource = Object.freeze({
    key: 'city',
    label: 'The Mission',
    rampM: CITY_MAP_RAMP_M,
    bounds: null,
    around: null,
    followM: CITY_MAP_WINDOW_M,
    heightAt: null,
    surfaceAt: null,
    isHere: null,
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
    if (sfMapSource !== null) return sfMapSource;
    const { heightfield, isRoad } = sfPreview;
    const drawn = { heightfield, isRoad: straightRoads(heightfield, isRoad, MODEL_OWN) };
    sfMapSource = Object.freeze({
      key: 'sf',
      label: 'San Francisco',
      rampM: SF_MAP_RAMP_M,
      bounds: withLand(sfPreview.bounds),
      around: ROUND_BOUNDS,
      followM: 0,
      heightAt: mapHeightAt,
      surfaceAt: (x: number, z: number) => drawnInSf(drawn, x, z),
      isHere: () => sfPreview?.outer?.isMapHere !== false,
      boxes: null,
      gridM: SF_MAP_GRID_M,
    });
    return sfMapSource;
  }

  // Mutated in place each frame, for the reason `cameraPosition` above is.
  const mapFrame: {
    source: MapSource | null;
    playerX: number;
    playerZ: number;
    playerHeadingRad: number;
    carX: number;
    carZ: number;
    carHeadingRad: number;
    carVisible: boolean;
    goal: Spot | null;
    pins: readonly MapPin[];
    waypoint: MapPin | null;
    route: ArrayLike<number> | null;
    canGo: boolean;
    isDriving: boolean;
  } = {
    source: null,
    playerX: 0,
    playerZ: 0,
    playerHeadingRad: 0,
    carX: 0,
    carZ: 0,
    carHeadingRad: 0,
    carVisible: false,
    goal: null,
    pins: [],
    waypoint: null,
    route: null,
    canGo: false,
    isDriving: false,
  };

  /** The bars of a phone's browser come and go without the window saying so in time. */
  const sizeWatch = new ResizeObserver(() => {
    isResized = true;
  });
  let isResized = false;

  function onResize(): void {
    isResized = false;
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
  const lastFocus = new Vector3();

  const pauseListeners = new Set<(open: boolean) => void>();
  /** Set while a menu outside the runtime is still on top of it. */
  let held = options.held ?? false;

  const company = createCompany({
    whereabouts: () => remotePlayers.whereabouts(),
    driven: () => (mode === 'driving' ? { kind: riding, loan: loan?.ride ?? null } : null),
    goThere: (pin) => {
      if (!mayGoThere()) return false;
      // Set down beside a friend, whoever had the map open still has it.
      if (map.open) mapWish.keep();
      goThere(pin);
      return true;
    },
    look: () => wornLook,
    note: (text) => {
      hud.note(text);
    },
    onChange: syncPausedSound,
  });

  /** Online the world belongs to everybody in it, and it goes on without whoever paused. */
  const pauseStopsWorld = (): boolean => vehicleNet === null && !company.isHere;
  const isStill = (): boolean => pauseMenu.open && pauseStopsWorld();

  /** The connection can come or go behind the pause menu, and the world starts or stops with it. */
  function syncPausedSound(): void {
    if (pauseMenu.open) {
      mixer.setPaused(pauseStopsWorld());
    }
  }

  const pauseMenu: PauseMenu = createPauseMenu({
    container,
    mode: () => session,
    subheading: () => {
      if (!pauseStopsWorld()) {
        return 'Everybody else keeps playing';
      }
      const { chapter } = story === null ? { chapter: null } : story.view;
      if (story?.view.finished === true) {
        return 'Story finished';
      }
      return chapter === null ? '' : `Chapter ${String(chapter.number)}: ${chapter.title}`;
    },
    entries: pauseEntries,
    settings: standardMenuSettings({
      accessibility,
      controller: gamepadSettings,
      onVibrationChange: () => {
        haptics.play('sample');
      },
      extra: [
        timeMenuRow(timeOfDay),
        speechMenuRow(mixer),
        ...chaseMenuRows(),
        ...voiceMenuRows(voiceSettings, () => {
          voicePicked = true;
        }),
      ],
    }),
    onOpenChange: (open) => {
      for (const listener of pauseListeners) {
        listener(open);
      }
      keyboard.setCaptured(open);
      gamepad.release();
      touch.letGo();
      mixer.cue(open ? 'uiPause' : 'uiResume');
      if (open) {
        haptics.stop();
        mixer.setPaused(pauseStopsWorld());
        mixer.duckChase(true);
      } else {
        mixer.setPaused(false);
        mixer.duckChase(false);
        if (voicePicked) {
          voicePicked = false;
          playerVoice.sample();
        }
        // Refused within a second of an Escape, and then the click on the world still works.
        if (!padInUse && !builder.active) {
          follow.requestLock();
        }
      }
    },
    onQuit:
      options.onQuit ??
      ((): void => {
        window.location.reload();
      }),
    onFeedback: (kind) => {
      haptics.play(kind === 'move' || kind === 'denied' ? 'menuMove' : 'menuConfirm');
    },
    reduceMotion: () => accessibility.reduceMotion,
  });

  function pauseEntries(): PauseEntry[] {
    const entries: PauseEntry[] = [...company.pauseEntries()];
    if (story !== null && story.view.finished) {
      const over = story;
      entries.push(
        {
          id: 'ending',
          label: 'Choose another ending',
          description: 'Back to the last decision',
          run: () => {
            over.start('resume');
          },
        },
        {
          id: 'again',
          label: 'Play it again',
          description: 'From nothing, with other choices',
          run: () => {
            over.start('beginning');
          },
        },
      );
    } else if (story !== null && story.active) {
      const running = story;
      entries.push(
        {
          id: 'retry',
          label: 'Restart this step',
          description: 'Back to the last checkpoint',
          run: () => {
            running.retry();
          },
        },
        {
          id: 'skip',
          label: 'Skip this chapter',
          description: 'On to the next one',
          run: () => {
            running.skipChapter();
          },
        },
      );
    }
    // Either is a way out of a chase, and neither of them is running away.
    if (vehicleNet === null && health > 0 && wantedStars() === 0) {
      // From a shop it would be parked in the building overhead, where nobody could reach it.
      const inRoom = (layers?.room ?? null) !== null;
      if (session !== 'story' && mode === 'onFoot' && !inRoom) {
        entries.push({
          id: 'car',
          label: 'Bring the car here',
          description: 'Parks it beside you',
          run: () => {
            bringCar({
              x: player.position.x,
              z: player.position.z,
              // The way the camera looks, which is the way the player means to go.
              headingRad: follow.yawRad - Math.PI,
            });
          },
        });
      }
      if (isCitySession && sfPreview === null) {
        entries.push({
          id: 'city',
          label: 'Back to the whole city',
          description: 'Out of the Mission, to where you began',
          run: () => {
            void travel('city');
          },
        });
      }
    }
    return entries;
  }

  function canPause(): boolean {
    return (
      !held &&
      !pauseMenu.open &&
      !chat.open &&
      !inventoryScreen.open &&
      !settings.open &&
      !map.open &&
      !builder.active &&
      !layersBusy()
    );
  }

  const unwatchPauseKey = watchPauseKey({
    canvas: renderer.domElement,
    canPause,
    onPause: () => {
      pauseMenu.setOpen(true);
    },
  });

  let story: Story | null = null;
  let objective: ObjectiveHud | null = null;
  let beacon: Beacon | null = null;
  let party: Party | null = null;
  /** What happened this frame that a story might be waiting for. Emptied at the end of it. */
  const storyEvents: StoryEvent[] = [];
  let labelledFrom: PadLabels | null = null;
  let storyLabels: StoryLabels = KEYBOARD_STORY_LABELS;

  /** Rebuilt only when the controller changes, because this is asked for every frame. */
  function currentStoryLabels(): StoryLabels {
    const from = handLabels();
    if (from !== labelledFrom) {
      labelledFrom = from;
      storyLabels =
        from === null
          ? KEYBOARD_STORY_LABELS
          : from === TOUCH_LABELS
            ? TOUCH_STORY_LABELS
            : padStoryLabels(from);
    }
    return storyLabels;
  }

  function beginStory(startOver: boolean): void {
    if (story === null) {
      story = createStory();
      objective = createObjectiveHud(container);
      beacon = createBeacon(sceneBudget);
      party = createParty({
        budget: sceneBudget,
        parent: scene,
        material: materials.get('car-body'),
        load: () => loadCharacter({ url: characterUrl, label: 'party guests' }),
        groundAt: feetHeightAt,
        built: placed,
      });
    }
    wallet.use('story');
    hud.changePurse();
    if (startOver) layers?.startOver('story');
    story.start(startOver ? 'beginning' : 'resume');
  }

  const stage = createStage();
  const wallet = createWallet();
  let chaptersDone = options.chaptersDone ?? 0;
  const travelCover = createTravelCover(container);
  let sharedCharacter: Promise<LoadedCharacter> | null = null;
  const nearbyScratch = createBlockerCache(60, 0);

  /** The model's bounds, stretched over whatever land a layer has added to it. */
  function withLand(bounds: SfPreview['bounds']): SfPreview['bounds'] {
    const land = layers?.landBounds() ?? null;
    return land === null
      ? bounds
      : {
          minX: Math.min(bounds.minX, land.minX),
          maxX: Math.max(bounds.maxX, land.maxX),
          minZ: Math.min(bounds.minZ, land.minZ),
          maxZ: Math.max(bounds.maxZ, land.maxZ),
          maxY: bounds.maxY,
        };
  }

  /**
   * To another part of the world, behind a cover, with the car waiting at the far end.
   *
   * Everything that can go wrong is a download, and leaves the player where they were.
   */
  async function travel(to: Destination): Promise<boolean> {
    if (travelling || vehicleNet !== null || wantedStars() > 0) {
      return false;
    }
    travelling = true;
    mixer.cue('travel');
    travelCover.show(`On the way to ${TRAVEL_NAMES[to]}`);
    try {
      getOut();
      const wasInMission = sfPreview === null;
      if (to !== 'mission' && wasInMission) {
        // One load at a time: a `/sf` still downloading would put a second city on top of this one.
        sfLoad?.abort();
        const load = new AbortController();
        sfLoad = load;
        try {
          const preview = await loadSfPreview({
            modelUrl: SF_MODEL_URL,
            georefUrl: SF_GEOREF_URL,
            startAt: cityStart,
            signal: load.signal,
            onProgress: (fraction) => {
              travelCover.progress(fraction);
            },
          });
          if (load.signal.aborted) {
            preview.dispose();
            return false;
          }
          // Not before the download is in: a trip that fails leaves them in the room they were in.
          layers?.vacate();
          showSfPreview(preview, true);
        } finally {
          if (sfLoad === load) sfLoad = null;
        }
      } else {
        layers?.vacate();
      }
      if (to === 'mission') {
        leaveSfPreview();
        controller.teleport(MISSION_START.x, 0, MISSION_START.z);
        const startedMs = performance.now();
        while (
          groundHeightAt(MISSION_START.x, MISSION_START.z) === 0 &&
          performance.now() - startedMs < STREET_WAIT_MS
        ) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
      if (to === 'city') {
        // Put down in a street already, if the city was only just loaded.
        if (!wasInMission) arriveInSf(cityStart);
        return true;
      }
      const pose = layers?.arrival(to) ?? (to === 'mission' ? MISSION_START : null);
      if (pose === null) {
        return false;
      }
      flight.cancel();
      animator?.hold(null);
      placePlayer(pose);
      bringCar(pose);
      if (to === 'mission' && isCitySession) {
        hud.note(pictured('car', 'The way back: a Waymore, or pause'), 6000);
      }
      return true;
    } catch (error) {
      console.warn('[upstart] could not travel:', error);
      hud.note(pictured('again', 'No connection. Try again'));
      return false;
    } finally {
      travelling = false;
      travelCover.hide();
    }
  }

  const skipHold = createHold(SKIP_HOLD_S);
  const skipMovers: Blocker[] = [];

  /** The rest of the drive, while the player may leave it out. Cars online are the server's. */
  function shortcutHere(): Shortcut | null {
    return mode === 'driving' &&
      riding === 'car' &&
      vehicleNet === null &&
      health > 0 &&
      !travelling &&
      !map.open
      ? (layers?.shortcut ?? null)
      : null;
  }

  /** The same car, with the same driver, at the end of the road they are on. */
  async function skipDrive({ to, spots, isBuilt }: Shortcut): Promise<void> {
    const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
    travelling = true;
    mixer.cue('travel');
    travelCover.show(`On the way to ${TRAVEL_NAMES[to]}`);
    try {
      await pause(COVER_FADE_MS);
      const roomM = (loan?.ride.halfLengthM ?? CAR_HALF_LENGTH_M) + 1;
      const isFree = ({ x, z }: Pose): boolean => {
        skipMovers.length = 0;
        layers?.collectMovers(x, z, roomM, skipMovers);
        return skipMovers.length === 0;
      };
      const spot = spots.find(isFree) ?? spots[0];
      if (spot === undefined || mode !== 'driving' || riding !== 'car') return;
      drivenCar().park(spot.x, spot.z, spot.headingRad);
      follow.setYaw(spot.headingRad + Math.PI);
      follow.snap();
      gamepad.release();
      touch.letGo();
      const sinceMs = performance.now();
      await pause(SKIP_COVER_MS);
      while (!isBuilt() && performance.now() - sinceMs < SKIP_LONGEST_MS) await pause(50);
    } finally {
      travelling = false;
      travelCover.hide();
    }
  }

  const layerHost: WorldHost = {
    container,
    scene,
    budget: sceneBudget,
    materials,
    mixer,
    haptics,
    inventory,
    wallet,
    character: () => (sharedCharacter ??= loadCharacter({ url: characterUrl, label: 'people' })),
    groundAt: groundHeightAt,
    streetAt: drivableHeightAt,
    wheelAt: wheelHeightAt,
    pavementAt(x: number, z: number, nearY: number): number | null {
      if (sfPreview === null) return null;
      const drawn = roadSurface.heightAt(x, z, nearY);
      if (drawn !== null || (layers?.laidAt(x, z) ?? null) === null) return drawn;
      // A street that a layer has laid is drawn from the very heights it answers with.
      return layers?.landAt(x, z) ?? null;
    },
    isRoad(x: number, z: number): boolean | null {
      const laid = layers?.laidAt(x, z) ?? null;
      if (laid !== null) return laid === 'road';
      if (sfPreview === null) {
        return city === null ? null : surfaceAt(x, z) === 'road';
      }
      if (layers?.landAt(x, z) != null || onFreeway(x, z)) return null;
      return sfPreview.isRoad(x, z);
    },
    footprintsNear(x: number, z: number, radiusM: number): readonly Blocker[] {
      nearbyScratch.refresh(x, z);
      return nearbyScratch.list
        .slice(0, nearbyScratch.standing)
        .filter(
          (box) =>
            Math.hypot(
              Math.max(box.minX - x, 0, x - box.maxX),
              Math.max(box.minZ - z, 0, z - box.maxZ),
            ) <= radiusM,
        );
    },
    moversNear(x: number, z: number, radiusM: number, out: Blocker[]): void {
      layers?.collectMovers(x, z, radiusM, out);
    },
    roads: () => layers?.roads() ?? [],
    room: () => layers?.room ?? null,
    isCovered: () =>
      map.open ||
      inventoryScreen.open ||
      (layers?.phoneOut ?? null) !== null ||
      (layersBusy() && layers?.inSeat !== true),
    note(text: string): void {
      hud.note(text);
      mixer.cue('note');
    },
    emit(event: StoryEvent): void {
      storyEvents.push(event);
      if (event.kind === 'buy' && event.item === 'coffee') {
        playerVoice.say('coffee');
      }
    },
    movePlayer(pose: WorldPose, y?: number): void {
      placePlayer(pose);
      if (y !== undefined) {
        controller.teleport(pose.x, y, pose.z);
      }
      if (pose.lookRad !== undefined) {
        follow.setYaw(pose.lookRad + Math.PI);
        follow.snap();
      }
    },
    hurt(amount: number): void {
      applyDamage(amount, true);
    },
    stage: (owner, people) => {
      stage.set(owner, people);
    },
    staged: () => stage.all(),
    travel,
    goHome(): boolean {
      const { home } = savedPlaces;
      if (home === null || sfPreview === null || health <= 0) return false;
      landBy(savedPin(home));
      return true;
    },
    isFreeRoam: isCitySession,
    places: { saved: savedPlaces, finder, pins: pinsNow },
    isCareer: session === 'career',
    lend,
    get mayLend(): boolean {
      return mayLend();
    },
    push(what, dx, dz, turnRad, joltRad) {
      if (!mayLend() || (what === 'ride' && mode !== 'driving')) return null;
      const cycled = what === 'ride' ? drivenBike() : what === 'bike' ? bike : null;
      const it = cycled ?? (what === 'ride' ? drivenCar() : what === 'car' ? car : null);
      if (it === null) return null;
      if (what === 'ride' && loan !== null) prepareLoan(it.state);
      else if (it === bike) prepareBike(it.state);
      else prepareRide(it.state);
      return it.nudge(dx, dz, turnRad, joltRad);
    },
    whisk(pose, y, onThere) {
      if (mapTrip.busy || travelling) return;
      mapTrip.run(() => {
        onThere();
        const { x, z, headingRad } = pose;
        // A bicycle stays behind. Nobody may cycle over there anyway.
        if (drivenBike() !== null) exitVehicle();
        if (mode === 'driving') {
          const driven = drivenCar();
          driven.park(x, z, headingRad, driven.state.speedMps);
          driven.groundY = y;
        } else if (mode === 'onFoot') {
          controller.teleport(x, y, z);
          controller.face(headingRad);
        }
        follow.setYaw(headingRad + Math.PI);
        follow.snap();
      });
    },
    slowRide(kept) {
      rideKept *= kept;
    },
    wakeAt,
    restUp: () => {
      // Among friends it is the relay that says how anybody is.
      if (vehicleNet === null) health = MAX_HEALTH;
      drunkenness.sober();
      timeOfDay.set(null);
    },
    eat: (had) => {
      if (typeof had === 'object') consume(had.item, true, had);
      // From a plate, not from the bag: there is no item to name.
      else consume(had ?? 'food', had !== undefined);
    },
    lessMotion: () => accessibility.reduceMotion,
    bagWithinM: (x, z, headingRad) => trash.nearestBagDistanceM(x, z, headingRad),
    padLabels: handLabels,
    sit: (seated) => animator?.hold(seated ? 'driving' : null) ?? false,
    wear: (look) => {
      wornLook = look;
      dressed?.apply(look);
    },
    skyMs,
    playPlayerLine: (situation) => {
      playerVoice.say(situation);
    },
    isPlayerTalking: () => playerVoice.talking,
    phone: phoneHand.host,
    friends: company.friends,
  };
  layers = createLayerStack(layerHost, [
    ...(options.layers ?? WORLD_LAYERS),
    ...(options.extraLayers ?? []),
  ]);
  const focusControl: FocusControl = createFocusControl({
    container,
    camera,
    follow,
    layers: () => layers,
    voice: playerVoice,
    face: (headingRad) => {
      controller.face(headingRad);
    },
    reduceMotion: () => accessibility.reduceMotion,
    onAddress: () => {
      haptics.play('slotTick');
    },
  });
  const unwatchIncome = wallet.watch(
    watchIncome(wallet.dollars, () => {
      playerVoice.say('money');
    }),
  );

  type Mutable<T> = { -readonly [Key in keyof T]: T[Key] };
  const layerPlayer: Mutable<WorldFrame['player']> = {
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    speedMps: 0,
    alive: true,
    mode: 'onFoot',
    flying: false,
  };
  const layerRide: Mutable<NonNullable<WorldFrame['ride']>> = {
    kind: 'car',
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    speedMps: 0,
  };
  const layerFrame: Mutable<WorldFrame> = {
    deltaS: 0,
    elapsedS: 0,
    world: 'mission',
    held: false,
    detached: false,
    steerX: 0,
    steerZ: 0,
    player: layerPlayer,
    ride: null,
    car: null,
    camera,
    forwardX: 0,
    forwardZ: -1,
    lookBack: false,
    story: null,
    chaptersDone: 0,
    ...(friendRides === null ? {} : { friendCars: friendRides }),
  };

  const horn = createHorn(
    mixer,
    (honk) => layers?.hear(honk),
    (kind, isOn) => {
      for (const listener of hornListeners) listener(kind, isOn);
    },
  );

  const hearing = { x: 0, z: 0, forwardX: 0, forwardZ: 1 };
  const friendHorns = createFriendHorns(
    (kind, gain, pan) => mixer.holdHorn(kind, gain, pan),
    (playerId) => friendRides?.rideOf(playerId) ?? null,
  );

  /** What the player has a horn in front of them in. After `stepLayers`, which places it. */
  function hooter(): Hooter | null {
    const { ride } = layerFrame;
    if (ride === null || health <= 0) return null;
    return {
      kind: ride.kind === 'bike' ? 'cyclist' : hornOf(loan?.ride.looks?.kind),
      x: ride.x,
      z: ride.z,
      headingRad: ride.headingRad,
      speedMps: ride.speedMps,
      noseM:
        loan?.ride.halfLengthM ?? (ride.kind === 'bike' ? OWN_BIKE_SIZE : OWN_CAR_SIZE).halfLengthM,
    };
  }

  function stepLayers(deltaS: number): void {
    layerFrame.deltaS = deltaS;
    layerFrame.elapsedS = slowTime.worldS;
    layerFrame.world = sfPreview === null ? 'mission' : 'city';
    layerFrame.held = held || pauseMenu.open || travelling;
    layerFrame.detached = builder.active;
    layerFrame.open = map.open ? 'map' : inventoryScreen.open ? 'bag' : chat.open ? 'chat' : null;
    layerFrame.linesSaid = linesSaid;
    layerPlayer.x = player.position.x;
    layerPlayer.y = player.position.y;
    layerPlayer.z = player.position.z;
    layerPlayer.headingRad = controller.headingRad;
    layerPlayer.speedMps = mode === 'onFoot' ? controller.speedMps : 0;
    layerPlayer.alive = health > 0;
    layerPlayer.mode = mode;
    layerPlayer.flying = controller.flying;
    layerPlayer.drunk = drunkenness.level > 0;
    layerPlayer.jumping =
      mode === 'onFoot' &&
      !controller.grounded &&
      !controller.flying &&
      controller.verticalMps > TAKEN_OFF_MPS;
    if (mode === 'driving') {
      const cycled = drivenBike();
      const ridden = (cycled ?? drivenCar()).state;
      layerRide.kind = cycled === null ? 'car' : 'bike';
      layerRide.x = ridden.x;
      layerRide.y = (cycled ?? drivenCar()).root.position.y;
      layerRide.loan = loan?.ride ?? null;
      layerRide.z = ridden.z;
      layerRide.headingRad = ridden.headingRad;
      layerRide.speedMps = ridden.speedMps;
      layerFrame.ride = layerRide;
    } else {
      layerFrame.ride = null;
    }
    layerFrame.car = car.root.visible ? car.state : null;
    layerFrame.bike = bike?.state ?? null;
    camera.getWorldDirection(cameraForward);
    const planar = Math.hypot(cameraForward.x, cameraForward.z);
    layerFrame.forwardX = planar === 0 ? 0 : cameraForward.x / planar;
    layerFrame.forwardZ = planar === 0 ? -1 : cameraForward.z / planar;
    layerFrame.lookBack = isLookingBack || isRideLookingBack;
    layerFrame.story = story?.view ?? null;
    layerFrame.chaptersDone = chaptersDone;
    layers?.update(layerFrame);
    // Nor behind glass nobody can see through, where they would only show if they did not fit.
    player.visible =
      layers?.inSeat !== true && loan?.ride.cabin?.isOpaque !== true && !phoneHand.hidesBody;
  }

  function stepStory(deltaS: number): void {
    if (story === null || objective === null || beacon === null) {
      storyEvents.length = 0;
      return;
    }
    if (vehicleNet !== null || travelling || builder.active || held) {
      // A trip starts by leaving somewhere, and the story hears about it on arrival.
      if (!travelling) storyEvents.length = 0;
      storyGoal = null;
      beacon.update(null, 0, camera);
      // Or the card and the arrow stay where they were, pointing at another world.
      objective.update(EMPTY_VIEW, currentStoryLabels());
      return;
    }
    const bag = {
      food: 0,
      drink: 0,
      building: 0,
      laptop: 0,
      coffee: 0,
      boardingPass: 0,
      sushi: 0,
      free: 0,
    };
    for (const slot of inventory.slots) {
      bag[slot ?? 'free'] += 1;
    }
    const step = story.step({
      dtS: deltaS,
      world: sfPreview === null ? 'mission' : 'city',
      indoors: (layers?.room ?? null) !== null,
      dollars: wallet.dollars,
      x: player.position.x,
      z: player.position.z,
      travel: mode === 'driving' ? riding : mode === 'passenger' ? 'passenger' : 'foot',
      borrowed: mode === 'driving' && loan !== null,
      alive: health > 0,
      drunk: drunkenness.level,
      bag,
      bagOpen: inventoryScreen.open,
      // Their own two, wherever they stand, also while they ride something they took.
      bike: bike === null ? null : { x: bike.state.x, z: bike.state.z },
      car: { x: car.state.x, z: car.state.z },
      events: storyEvents,
    });
    storyEvents.length = 0;
    for (const command of step.commands) {
      switch (command.kind) {
        case 'movePlayer':
          // The room first, or the new street is drawn with the old shop's lamps and walls.
          layers?.vacate();
          placePlayer(command.pose);
          // The camera has had its turn this frame, and would draw the street from under the shop.
          follow.update(0, focus.copy(player.position));
          break;
        case 'placeCar':
          sharedRide?.reclaim();
          car.park(command.pose.x, command.pose.z, command.pose.headingRad);
          car.groundY = drivableHeightAt(command.pose.x, command.pose.z);
          break;
        case 'placeBike':
          spawnBike(command.pose.x, command.pose.z, command.pose.headingRad);
          break;
        case 'grant':
          if (command.item === 'laptop' && inventory.slots[LAPTOP_SLOT] === null) {
            // Out of the way of the food and drink the story talks the player through.
            inventory.exchange(LAPTOP_SLOT, 'laptop');
            break;
          }
          for (let count = 0; count < command.count; count += 1) {
            addToHand(inventory, command.item);
          }
          break;
        case 'take': {
          const slot = inventory.slots.indexOf(command.item);
          if (slot !== -1) {
            inventory.exchange(slot, null);
          }
          break;
        }
        case 'pay':
          wallet.earn(command.dollars);
          mixer.cue('coinsIn');
          break;
        case 'spawnBag':
          if (!trash.bagStandsAt(command.at.x, command.at.z)) {
            trash.spawnBag(
              command.at.x,
              command.at.z,
              drivableHeightAt(command.at.x, command.at.z),
            );
          }
          break;
        case 'refresh':
          if (health <= 0) {
            animator?.release();
          }
          health = MAX_HEALTH;
          drunkenness.sober();
          break;
        case 'purse':
          wallet.topUp(command.dollars, command.exact);
          if (command.exact) hud.changePurse();
          break;
        case 'travel':
          void travel(command.to);
          break;
        case 'chapterDone':
          haptics.play('chapterComplete');
          break;
        case 'storyDone':
          break;
      }
    }
    const { view } = step;
    // From the view and not from `chapterDone`, so that skipping a chapter opens the shops too.
    chaptersDone = Math.max(
      chaptersDone,
      view.finished ? view.chapter.count : view.chapter.number - 1,
    );
    stage.set('story', view.people ?? NOBODY);
    if (view.objective !== lastObjective) {
      // Not when the closing card goes away, which is not something the player did.
      if (lastObjective !== null && view.active && view.objective !== '') {
        haptics.play('objectiveDone');
      }
      lastObjective = view.objective;
    }
    const { marker } = view;
    storyGoal = marker;
    beacon.update(marker, marker === null ? 0 : groundHeightAt(marker.x, marker.z), camera);
    objective.update(view, currentStoryLabels());
  }
  let lastObjective: string | null = null;

  /** After the camera, whoever has it, so that the sign stays over its place while it turns. */
  function stepWaypoint(deltaS: number): void {
    const wheels = mode === 'driving' ? (drivenBike() ?? drivenCar()).state : null;
    waypoint.update({
      deltaS,
      pins: mapFrame.pins,
      x: player.position.x,
      z: player.position.z,
      headingRad: wheels?.headingRad ?? controller.headingRad,
      speedMps: Math.abs(wheels?.speedMps ?? controller.speedMps),
      byCar: wheels !== null || mode === 'passenger' || layers?.inSeat === true,
      isFlying: controller.flying,
      groundY: groundHeightAt,
      streetY: wheelHeightAt,
      camera,
      story: storySent(),
      otherwise: layers?.goal ?? null,
      marks: layers?.compass ?? NO_COMPASS_MARKS,
      quiet:
        (layers?.room ?? null) !== null || held || pauseMenu.open || builder.active || health <= 0,
      isCovered: map.open,
    });
  }

  let sent: SentTo | null = null;
  function storySent(): SentTo | null {
    if (storyGoal === null) return (sent = null);
    if (sent?.x !== storyGoal.x || sent.z !== storyGoal.z) {
      sent = { name: 'the light', x: storyGoal.x, z: storyGoal.z };
    }
    return sent;
  }
  /** The marker as of the last step, for the map, which is drawn before this one. */
  let storyGoal: Spot | null = null;

  /**
   * How much of the camera's arm is clear, `0`–`1`.
   *
   * Exact against the city's boxes, because a stepped answer would make the camera tick as the
   * arm slides along a wall. San Francisco has no boxes, so there the arm is walked over the
   * height grid and the last step is halved until the ticks are too small to see.
   */
  function cameraClearance(from: Vector3, to: Vector3): number {
    let clear = 1;
    const room = layers?.room ?? null;
    if (room !== null) {
      return Math.min(
        room.armClear?.(from, to) ?? 1,
        clearOfBoxes(from, to, room.blockers, room.blockers.length),
      );
    }
    if (sfPreview !== null) {
      // On a doorstep a layer has laid, the grid still holds the roof over it.
      const onStep = (layers?.landAt(from.x, from.z) ?? null) !== null;
      const heightAt = (x: number, z: number): number =>
        (onStep ? layers?.landAt(x, z) : null) ?? sfHeightAt(x, z);
      if (heightAt(from.x, from.z) > from.y) {
        return 1;
      }
      const isClear = (t: number): boolean => {
        const [x, z] = [from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t];
        const y = from.y + (to.y - from.y) * t;
        return (
          heightAt(x, z) + CAMERA_MARGIN_M < y && y + CAMERA_MARGIN_M < ceilingAt(x, z, from.y)
        );
      };
      let safe = 0;
      for (let step = 1; step <= CAMERA_STEPS; step += 1) {
        const t = step / CAMERA_STEPS;
        if (!isClear(t)) {
          let wall = t;
          for (let halving = 0; halving < 5; halving += 1) {
            const middle = (safe + wall) / 2;
            if (isClear(middle)) {
              safe = middle;
            } else {
              wall = middle;
            }
          }
          clear = safe;
          break;
        }
        safe = t;
      }
      playerBlockers.refresh(from.x, from.z);
      return Math.min(clear, clearOfBoxes(from, to, playerBlockers.list, playerBlockers.standing));
    }
    const blockers = mode === 'driving' && riding === 'car' ? carBlockers : playerBlockers;
    blockers.refresh(from.x, from.z);
    return clearOfBoxes(from, to, blockers.list, blockers.standing);
  }

  /** Only what stands still: an arm that shortened for every passer-by would never rest. */
  function clearOfBoxes(
    from: Vector3,
    to: Vector3,
    boxes: readonly Blocker[],
    count: number,
  ): number {
    let clear = 1;
    for (let index = 0; index < count; index += 1) {
      const box = boxes[index];
      if (box === undefined) {
        break;
      }
      const enter = wallAhead(from, to, CAMERA_MARGIN_M, box);
      // Over the top of a low one is over it, not through it.
      if (enter < clear && from.y + (to.y - from.y) * enter < box.maxY) {
        clear = enter;
      }
    }
    return clear;
  }

  /** A conversation, a shop counter or a laptop has the controls, or the world is changing. */
  /** One array until something in it changes: the map compares it by identity. */
  let pinsShown: readonly MapPin[] = [];
  let pinsFrom: readonly MapPin[] | null = null;
  let friendsFrom: readonly MapPin[] | null = null;
  let policeFrom: readonly MapPin[] | null = null;
  let marketFrom: readonly MapPin[] | null = null;
  let pinsWorld: 'mission' | 'city' | null = null;
  let savedFrom = -1;
  function pinsNow(): readonly MapPin[] {
    const world = sfPreview === null ? 'mission' : 'city';
    const added = layers?.pins ?? NO_MAP_PINS;
    const friends = company.pins(performance.now());
    const police = policePins();
    const market = marketPins();
    if (
      added !== pinsFrom ||
      friends !== friendsFrom ||
      police !== policeFrom ||
      market !== marketFrom ||
      world !== pinsWorld ||
      savedPlaces.version !== savedFrom
    ) {
      // A spot in one world is somewhere else in the other.
      if (pinsWorld !== null && world !== pinsWorld) waypoint.clear();
      pinsFrom = added;
      friendsFrom = friends;
      savedFrom = savedPlaces.version;
      policeFrom = police;
      marketFrom = market;
      pinsWorld = world;
      // What a layer adds stands in the city. The Mission block has its own streets.
      pinsShown =
        world === 'mission'
          ? PLACE_PINS.mission
          : withSavedPins(
              [...PLACE_PINS.city, ...SIGHT_PINS, ...added, ...friends, ...police, ...market],
              savedPlaces,
            );
    }
    return pinsShown;
  }

  /**
   * The phone, by its key, its button held, its tile or the use button. Not over something else
   * that is open, nor for somebody who is dead or has left their body to build.
   */
  function openPhone(): void {
    if (
      hasPhone &&
      health > 0 &&
      !builder.active &&
      !inventoryScreen.open &&
      !map.open &&
      !chat.open
    ) {
      if (phoneHand.host.mayBeOut) layers?.openPhone();
      else mixer.cue('uiDenied');
    }
  }

  function layersBusy(): boolean {
    return travelling || mapTrip.busy || (layers?.busy ?? false);
  }

  /**
   * Whether to show what is behind. Worked out once a frame, before anything moves.
   *
   * A Waymore ride has the controls like any panel does, but there is a street to look at, so it
   * is asked separately and the ride turns its own camera.
   */
  function updateLookBack(wanted: boolean): void {
    const mayLook =
      !held &&
      !pauseMenu.open &&
      !inventoryScreen.open &&
      !chat.open &&
      !map.open &&
      !builder.active &&
      health > 0 &&
      document.hasFocus();
    isLookingBack = lookBack.step(wanted, mayLook && !layersBusy());
    isRideLookingBack = rideLookBack.step(wanted, mayLook && (layers?.inSeat ?? false));
    if (!isLookingBack) {
      follow.setLookBack(null);
    }
  }

  /**
   * Focus: slowed time, on and off with one press. Before anything moves, like the look back.
   *
   * Read off the keys and the pad before anybody else has a say: a Waymore has the rest of the
   * controls while the player rides in it, and there is a street to look at from there.
   */
  function updateSlowTime(pressed: boolean): void {
    const may = maySlowTime({
      inStory: isStorySession,
      alive: health > 0,
      hasFocus: document.hasFocus(),
      held: held || pauseMenu.open || travelling || mapTrip.busy || builder.active,
      busy: layers?.busy ?? false,
      inSeat: layers?.inSeat ?? false,
      inRoom: (layers?.room ?? null) !== null,
      phoneOut: (layers?.phoneOut ?? null) !== null,
    });
    if (!may) {
      if (slowTime.end()) mixer.slow(1);
      return;
    }
    // Under a panel it stays as it was, but the press is the panel's.
    if (!pressed || inventoryScreen.open || map.open || (layers?.phoneOut ?? null) !== null) return;
    const isOn = slowTime.toggle();
    haptics.play(isOn ? 'focusIn' : 'focusOut');
    mixer.slow(isOn ? PLAYER_PACE : 1);
    hinted.add('slowTime');
    controlHints.learnt('slowTime');
  }

  /** What it does to the picture, and the sign that it is on. Before every picture. */
  function drawSlowTime(realS: number): void {
    const isStill = accessibility.reduceMotion;
    slowLook.update({
      realS,
      on: slowTime.on,
      amount: slowTime.amount,
      pace: slowTime.worldPace,
      aspect: camera.aspect,
      still: isStill,
    });
    slowSign.update(slowTime.amount, slowTime.worldS, isStill);
    seatPicture.show(sharedRide?.shown ?? null, seatKey());
  }

  const seatKey = (): string =>
    padInUse ? gamepad.labels.dpadRight : touchMode().active ? 'touch:swapSeat' : 'V';

  /** Once the player has been moved, so a car is looked back from where it is now. */
  function aimLookBack(): void {
    if (!isLookingBack) {
      return;
    }
    const shared =
      mode === 'passenger' && sharedPassengerId !== null
        ? remoteVehicles.poseOf(sharedPassengerId)
        : (friendsCar()?.car ?? null);
    const driven = (drivenBike() ?? drivenCar()).state;
    lookBackView.rideHeadingRad =
      mode === 'driving' ? driven.headingRad : (shared?.headingRad ?? null);
    lookBackView.hasRoof = mode !== 'onFoot' && !(mode === 'driving' && riding === 'bike');
    follow.setLookBack(lookBackView);
  }

  /** What the pad's buttons mean at this instant. */
  function padContext(): PadContext {
    if (inventoryScreen.open || pauseMenu.open || held || layersBusy()) {
      return 'menu';
    }
    if (mode !== 'onFoot') {
      return 'driving';
    }
    if (controller.flying) {
      return 'flying';
    }
    // Nobody is focused on in a room, nor by somebody lying in the road.
    return (layers?.room ?? null) !== null || health <= 0 ? 'indoors' : 'onFoot';
  }

  /** In a Waymore: everything waits like behind a panel, but there is a street to look at. */
  const isInCab = (): boolean =>
    layers?.inSeat === true &&
    layers.busy &&
    layers.room === null &&
    mode === 'onFoot' &&
    !travelling &&
    !mapTrip.busy;

  /** The same for fingers, for whom a map or a line being typed is a panel like any other. */
  function touchPlace(isPhoneInUse: boolean): TouchPlace {
    if (map.open || chat.open || inventoryScreen.open || pauseMenu.open || held) return 'menu';
    if (builder.active) return 'builder';
    // The one thing that can be open and leaves the legs something to do.
    if (isPhoneInUse) return mode === 'onFoot' ? 'indoors' : 'driving';
    if (isInCab()) return 'driving';
    return padContext();
  }

  /** Flight, by the mode or by the model of the city, and never under a roof. */
  function mayFlyHere(): boolean {
    return (
      (layers?.room ?? null) === null &&
      // A courier who can fly has no round to drive, so a career stays on the ground.
      (gamemode.rules.mayFly || (sfPreview !== null && session !== 'career'))
    );
  }

  /** In a seat that draws the picture and leaves the stick alone: a boat, a lift, a telescope. */
  const isRidingByTouch = (): boolean =>
    touchMode().active &&
    layers?.inSeat === true &&
    !layers.isSittingDown &&
    !layers.isSteering &&
    mode === 'onFoot';

  /** What there is for a thumb to press now. @returns what is left for the HUD's own line. */
  function drawTouch(prompt: string | null, isPhoneInUse: boolean): string | null {
    if (!touchMode().active) {
      touch.view.place = 'menu';
      touch.draw();
      return prompt;
    }
    const { view } = touch;
    const isWalking = mode === 'onFoot';
    const shortcut = mode === 'driving' && riding === 'car' ? shortcutHere() : null;
    const inHand = quickBar.held;
    const isBuilding = isWalking && (gamemode.mode === 'creative' || inHand === 'building');
    view.place = touchPlace(isPhoneInUse);
    view.seat = isInCab() ? 'cab' : isWalking ? 'foot' : mode === 'passenger' ? 'passenger' : riding === 'bike' ? 'bike' : 'car'; // prettier-ignore
    view.isDead = health <= 0;
    view.mayStartAgain = mayRespawn();
    view.isStill = layers?.isSittingDown === true || layers?.isSteering === true;
    view.isRiding = isRidingByTouch();
    view.prompt = prompt;
    view.item = inHand === 'building' ? null : inHand;
    view.mayFly = isWalking && mayFlyHere();
    view.isFocusing = focusControl.prompt(null) !== null;
    view.builds =
      isBuilding && (layers?.room ?? null) === null
        ? (BUILDING_KINDS[buildingChoice]?.label ?? 'Building')
        : null;
    view.skipTo = shortcut === null ? null : SHORTCUT_NAMES[shortcut.to];
    view.hasPhone = hasPhone;
    view.isPhoneOut = isPhoneInUse;
    view.hasNews = layers?.phoneHasNews === true;
    view.maySlow = isStorySession;
    view.isSounding = mode === 'driving' && horn.isSounding;
    touch.draw();
    const isAtWheel = mode === 'driving' && riding === 'car';
    const left = boost.remainingS / (boost.recharging ? BOOST_REARM_S : BOOST_CAPACITY_S);
    // A full one is not news.
    touch.gauge('boost', isAtWheel && left < 1 ? left : null);
    touch.gauge('skip', shortcut !== null && skipHold.share > 0 ? skipHold.share : null);
    return view.place === 'menu' ? prompt : lineLeft(prompt);
  }

  /** The parts of a pad frame that are not an intent: whose turn it is, and the menus. */
  function readPad(): PadFrame {
    const sampled = gamepad.sample(padContext());
    padLookBack = sampled.intent.lookBackHeld;
    if (sampled.active && !padInUse) {
      padInUse = true;
      touchMode().set(false);
      // A pad button is not a gesture the mixer can listen for.
      mixer.wake();
    }
    // The menu reads the controller itself while it is open. Sampled all the same, so nothing
    // pressed in there counts as new out here: what is still held when it closes stays stale.
    if (held || menuPadOwnsInput()) {
      return IDLE_FRAME;
    }
    if (sampled.active && !padGreeted && elapsedS >= hintUntilS) {
      padGreeted = true;
      hintShown = null;
      hintUntilS = elapsedS + CONTROL_HINT_MS / 1000;
      const { east, options: pauseButton } = gamepad.labels;
      // At the wheel and in the air that button is something else.
      const bag = mode !== 'onFoot' || controller.flying ? '' : `${key(east)}Bag`;
      hud.note(
        `${picture('pad', 'Controller ready')}${bag}${key(pauseButton)}Pause`,
        CONTROL_HINT_MS,
      );
    }
    // Chat has the floor: a stick nudged while typing must not walk the character off.
    const pad = keyboard.captured ? IDLE_FRAME : sampled;
    if (inventoryScreen.open) {
      for (const code of pad.menuKeys) {
        const isMove = code.startsWith('Arrow') || code === 'Tab';
        haptics.play(isMove ? 'menuMove' : 'menuConfirm');
        mixer.cue(isMove ? 'uiMove' : 'uiSelect');
        // The shoulders are `Tab` in every other menu, and here `Tab` is the bag's own key.
        inventoryScreen.handleKey(code === 'Tab' ? SECTION_KEY : code);
      }
    }
    if (pad.pause) {
      // From inside the bag too: whatever is open, this button always means the same thing.
      inventoryScreen.setOpen(false);
      map.close();
      pauseMenu.setOpen(true);
      return IDLE_FRAME;
    }
    return pad;
  }

  /** Right stick to camera, and the camera's own drift back behind a moving vehicle. */
  function updatePadCamera(pad: PadFrame, finger: TouchFrame, deltaS: number): void {
    // A boat goes where one looks, and a thumb looks for a wheel on the stick.
    if (finger.intent.x !== 0 && isRidingByTouch()) {
      follow.look(finger.intent.x * TOUCH_TURN_RAD_S * deltaS, 0);
    }
    if (finger.yawRad !== 0 || finger.pitchRad !== 0) {
      lookIdleS = 0;
      follow.look(finger.yawRad, finger.pitchRad);
      return;
    }
    if (pad.lookX !== 0 || pad.lookY !== 0) {
      lookIdleS = 0;
      follow.look(pad.lookX * PAD_YAW_RAD_S * deltaS, pad.lookY * PAD_PITCH_RAD_S * deltaS);
      return;
    }
    lookIdleS += deltaS;
    // Only for thumbs. A mouse stays where it was put; they have to leave the view to brake.
    if (!(padInUse || touchMode().active) || mode !== 'driving' || accessibility.reduceMotion) {
      return;
    }
    const ridden = (drivenBike() ?? drivenCar()).state;
    if (lookIdleS > PAD_RECENTRE_AFTER_S && ridden.speedMps > PAD_RECENTRE_MIN_MPS) {
      follow.easeYaw(ridden.headingRad + Math.PI, 1 - Math.exp(-PAD_RECENTRE_RATE * deltaS));
    }
  }

  function frame(timestampMs: number): void {
    frameHandle = requestAnimationFrame(frame);
    const sinceMs = previousMs === null ? Infinity : timestampMs - previousMs;
    if (sinceMs < (isStill() ? pausedFrameMs : leastFrameMs)) return;
    if (isResized) onResize();

    const deltaS =
      previousMs === null ? 0 : Math.min((timestampMs - previousMs) / 1000, MAX_STEP_S);
    previousMs = timestampMs;

    const pad = readPad();
    const keys = keyboard.sample();
    // A layer's phone holds the picture only as long as the layer is not also the driver.
    const phoneOut = layers?.inSeat === true || builder.active ? null : (layers?.phoneOut ?? null);
    const isPhoneInUse = phoneOut !== null && health > 0 && !travelling && !mapTrip.busy;
    const fingers = touch.sample(touchPlace(isPhoneInUse), timestampMs);
    if (fingers.pause) pauseMenu.setOpen(true);
    if (fingers.leavesBuilder) builder.set(false);
    if (isStill()) {
      // Nothing below runs, so nothing below has to know. The picture is still drawn, because
      // the window can be resized and the menu is see-through.
      const wasLookingBack = isLookingBack;
      updateLookBack(keys.lookBackHeld || padLookBack);
      updateSlowTime(false);
      drawTouch(null, false);
      // It has just ended, and is not left standing behind the menu.
      if (slowTime.amount > 0) slowTime.step(deltaS);
      drawSlowTime(deltaS);
      if (wasLookingBack) {
        follow.update(0, lastFocus);
      }
      haptics.update(null, padInUse);
      sky.draw(0, camera.position);
      film.render(scene, camera);
      overlay.update(timestampMs);
      return;
    }
    elapsedS += deltaS;
    updateLookBack(keys.lookBackHeld || padLookBack || fingers.intent.lookBackHeld);
    const merged = mergeIntents(
      mergeIntents(keys, hasPhone ? pad.intent : phoneAsMap(pad.intent)),
      fingers.intent,
    );
    updateSlowTime(merged.edges.slowTime);
    slowTime.step(deltaS);
    // Whatever moves in here takes one of these two. `deltaS` itself is for what only looks on:
    // the camera, the menus, and friends, whose own computers say where they are.
    const { worldDeltaS, playerDeltaS } = slowTime;
    stepS = playerDeltaS;
    // The controller's own map button is the one that brought the phone out, so only the keys.
    const past = isPhoneInUse && !held && !pauseMenu.open ? pastThePhone(keys) : null;
    if (past !== null) layers?.closePhone();
    const typed =
      held || pauseMenu.open
        ? STILL_INTENT
        : isPhoneInUse
          ? (past ?? phoneHand.intent(merged, phoneOut, deltaS))
          : layersBusy()
            ? STILL_INTENT
            : merged;
    chat.update(typed);

    // Read off `typed`, like chat and the map: the bag is a thing you open, not a thing the
    // character does, so it opens while driving and in builder mode too. A captured keyboard
    // has already zeroed this, so `Tab` out of the chat field opens nothing.
    // Dead, it shuts and stays shut: the button that picks things up in it is the one that
    // starts again.
    // On the map `Tab` is the next filter and Circle the way back, and one press does one thing.
    // The map hears it between two frames, so one that has only just shut still counts as open.
    const isForMap = map.open || mapWasOpen;
    if (health <= 0 ? inventoryScreen.open : typed.edges.inventory && !isForMap) {
      inventoryScreen.setOpen(!inventoryScreen.open);
    }
    // The screen can also close on `Escape`, from inside its own listener, so both the grid and
    // the mouse are handed back on the *edge* rather than in the toggle above — there is no
    // other single place both routes pass through.
    if (inventoryScreen.open !== screenWasOpen) {
      screenWasOpen = inventoryScreen.open;
      haptics.play('menuConfirm');
      mixer.cue(inventoryScreen.open ? 'bagOpen' : 'uiOpen');
      if (inventoryScreen.open) {
        map.close();
        // The mouse comes back to the player, exactly as chat does it: a locked pointer has no
        // position to click a slot with. Unconditional — this is a no-op when nothing is
        // locked, which is every frame of builder mode: that camera never takes one.
        releasePointer();
      } else {
        clearCraft();
        // Asked for, not assumed: the browser refuses a lock with no gesture behind it or one
        // released moments ago, and `requestLock` swallows that — the click on the world the
        // camera already answers is the fallback.
        //
        // Builder mode asks for nothing. The cursor is what that mode runs on, and taking it
        // away to close a bag is the bug this camera exists to make impossible.
        if (!builder.active && !pauseMenu.open && !padInUse) {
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
    if (typed.edges.phone) {
      openPhone();
    }
    const walksTo = mode === 'onFoot' ? (layers?.walksTo ?? null) : null;
    const intent =
      detached || inventoryScreen.open || health <= 0
        ? STILL_INTENT
        : layers?.isSittingDown === true
          ? onAChair(typed)
          : layers?.isSteering === true
            ? { ...onAChair(typed), x: 0, z: 0 }
            : isRidingByTouch()
              ? { ...onAChair(typed), x: 0, z: 0 }
              : map.open
                ? besideTheMap(typed)
                : walksTo !== null
                  ? inALine(
                      typed,
                      { x: walksTo.x - player.position.x, z: walksTo.z - player.position.z },
                      follow.yawRad,
                    )
                  : typed;
    const isStuck = detached || inventoryScreen.open || health <= 0 || map.open;
    layerFrame.steerX = isStuck ? 0 : typed.x;
    layerFrame.steerZ = isStuck ? 0 : typed.z;
    if (typed.edges.jump && mayRespawn()) {
      respawn();
    }
    if (!detached && !inventoryScreen.open && !map.open && !layersBusy()) {
      updatePadCamera(pad, fingers, deltaS);
    }
    focusControl.update({
      deltaS: playerDeltaS,
      allowed:
        mode === 'onFoot' &&
        !detached &&
        !inventoryScreen.open &&
        !layersBusy() &&
        !controller.flying &&
        health > 0 &&
        (layers?.room ?? null) === null,
      held: intent.focusHeld,
      greet: intent.edges.greet,
      tease: intent.edges.tease,
      x: player.position.x,
      z: player.position.z,
      headingRad: controller.headingRad,
      speedMps: controller.speedMps,
    });

    // The city's own clock, the part of the day a career has got to, or the time somebody chose.
    storySky.update(worldDeltaS, layers?.skyMs ?? null);
    sky.update(skyMs());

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
    const settle = (): void => {
      carStance.settle(car.state.x, car.state.z, car.state.headingRad, playerDeltaS);
    };
    // Left up on a freeway it stays there, wherever they have gone since.
    if (mode === 'driving' && loan === null && drivenBike() === null) settle();
    else atLevel(car.groundY, settle);
    car.groundY = carStance.y;
    car.slope(carStance.pitchRad, carStance.rollRad);
    loan?.settle(playerDeltaS);
    stepRolling(playerDeltaS);

    // `E` eats, boards and leaves, and one press must do exactly one of them. Boarding is
    // self-limiting — `enterCar` moves the mode out of `onFoot`, and the consume block below
    // never runs — but *leaving* moves it the other way, so without this the press that got
    // the player out of the car would also eat whatever they were holding as they landed.
    let vehicleEdgeSpent = false;

    // Before anybody rides in one: friends' cars, to where they are in this frame.
    if (friendRides !== null) {
      const aheadMs = Date.now() - friendsNowMs - deltaS * 1000;
      // At the pace of the frames, or a car at speed would shiver by as much as the clock does.
      if (Math.abs(aheadMs) > 100) friendsNowMs = Date.now();
      else friendsNowMs += deltaS * 1000 + aheadMs * 0.05;
      remotePlayers.moveRides(friendsNowMs, deltaS);
    }

    if (mode === 'driving') {
      const cycled = drivenBike();
      const driven = drivenCar();
      if (intent.edges.vehicle) {
        exitVehicle();
        // A shared car is handed back to the room: unseat on the wire, mesh takes over.
        // (A bike is purely local; releasing a null shared drive is a no-op.)
        releaseSharedDrive();
        vehicleEdgeSpent = true;
      } else if (cycled !== null) {
        const speedBefore = Math.abs(cycled.state.speedMps);
        if (loan === null) prepareBike(cycled.state);
        else prepareLoan(cycled.state);
        cycled.update(
          driveInputFromAxes(intent.z, intent.x, intent.sprintHeld, cycled.state.speedMps),
          playerDeltaS,
        );
        const shed = speedBefore - Math.abs(cycled.state.speedMps);
        if (shed > CRASH_SPEED_DROP_MPS) {
          haptics.crash(shed);
          if (isRealCrash(shed)) {
            playerVoice.say('crash');
          }
        }
        // Straddle the saddle: posed like the car seat, but centred and higher.
        if (loan === null) standBike(cycled, playerDeltaS);
        const saddle = loan?.ride.saddle;
        sitOn(cycled.frame, 0, saddle?.y ?? BIKE_SEAT_Y_M, saddle?.z ?? -BIKE_SEAT_BACK_M);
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
        // With the brake down as well it is a burnout, which goes nowhere and spends nothing.
        boost = updateBoost(boost, intent.jumpHeld && intent.bothPedals === 0, playerDeltaS);
        retuneCar();

        // Shift is the handbrake here rather than sprint: it is the only key already
        // bound to "hold", and a car has no use for a sprint.
        //
        // `sprintHeld`, not `sprint` — the accessibility setting can latch the on-foot
        // sprint, and a latched handbrake is a car that keeps drifting after the key is
        // released. Sticky keys exist for a sustained request; a handbrake is a momentary
        // one, and the two must not share a latch.
        const speedBefore = Math.abs(driven.state.speedMps);
        if (loan === null) prepareRide(car.state);
        else prepareLoan(driven.state);
        driven.update(
          driveInputFromAxes(
            forwardAxis,
            intent.x,
            intent.sprintHeld,
            driven.state.speedMps,
            intent.bothPedals,
          ),
          playerDeltaS,
        );
        // No brake sheds this much in one frame, so whatever did was a wall.
        const shed = speedBefore - Math.abs(driven.state.speedMps);
        if (shed > CRASH_SPEED_DROP_MPS) {
          haptics.crash(shed);
          if (isRealCrash(shed)) {
            playerVoice.say('crash');
          }
        }
        // Pitch and level both rise with speed, from the same number the physics just wrote.
        // There is no gearbox and no rev model: this is one clip resampled, which is honest
        // for a car whose whole dynamics are two axes and a drag term.
        // Tyres that spin free of the road take the engine up with them.
        const { speedMps, wheelspinMps } = driven.state;
        const revsMps = Math.abs(speedMps) + wheelspinMps * WHEELSPIN_REVS;
        engine?.setRate(engineRate(revsMps) * (loan?.ride.enginePitch ?? 1));
        engine?.setGain(engineGain(revsMps), 0.1);
        updateHandbrakeSound(playerDeltaS, intent.sprintHeld);
        // Ride in the seat. The character is posed, not simulated, while driving.
        //
        // The `y` is the car's, plus the seat offset. `SEAT_OFFSET` is car-local — it is
        // measured from the road surface the car is standing on — and using it as a world
        // height put the driver at 10 cm below the frame origin however high the road was.
        // In the Mission that is a metre or so underground and in San Francisco it is eighty,
        // which is the camera looking up at the underside of the city with a driver in it.
        const cabin = loan?.ride.cabin ?? null;
        if (cabin === null) sitOn(car.root, SEAT_OFFSET.x, SEAT_OFFSET.y, SEAT_OFFSET.z);
        else sitOn(driven.root, cabin.seatX, cabin.hipY - SEAT_HIP_Y_M, cabin.hipZ);
      }
    } else if (mode === 'passenger') {
      // A passenger's input is the exit key and nothing else — the car is the driver's.
      if (intent.edges.vehicle) {
        exitPassenger(true);
        vehicleEdgeSpent = true;
      } else if (friendsCar() !== null) {
        rideAlong();
        boost = updateBoost(boost, false, playerDeltaS);
        retuneCar();
      } else {
        // Seated on last frame's car pose for the camera and the snapshot; re-snapped
        // to this frame's pose after the remote update below, so the drawn frame is
        // rigid. The ride itself trails the driver's truth by the interpolation delay —
        // ~100 ms, 2 m at 20 m/s — which is the accepted physics of watching a stream.
        seatLocalPassenger();
        // The boost meter belongs to the driver-to-be and refills in any seat.
        boost = updateBoost(boost, false, playerDeltaS);
        retuneCar();
      }
    } else {
      // Boarding is `E` and nothing else, which is what makes this three lines instead of the
      // fifteen it used to be. `Space` boarded until the accelerator wanted it, and it was
      // never a good fit: it already meant jump, and in creative it also meant "fly up", so
      // the runtime had to tell three meanings apart from one key and withdraw the losers
      // before the controller saw them. `E` collides with nothing that can happen at a car
      // door, so the only question left is whether one is in reach.
      //
      // San Francisco is 6.8 km of city with no bake under it, and you arrive over the middle
      // of it. Walking out of that is an hour; falling out of it is instant. So the model
      // grants flight for as long as it is up, whatever the mode says — which is what makes
      // `/sf` in survival "fly to where you want to be, then walk around there".
      const indoors = (layers?.room ?? null) !== null;
      const mayFly = mayFlyHere();
      const friendsCarId = intent.edges.vehicle ? friendsCarNear() : null;
      if (friendsCarId !== null) {
        sharedRide?.getIn(friendsCarId, player.position);
        vehicleEdgeSpent = true;
      }
      // Somebody close enough to talk to is what the button is for, car or no car.
      if (
        intent.edges.vehicle &&
        !vehicleEdgeSpent &&
        !controller.flying &&
        layers?.interact() === true
      ) {
        vehicleEdgeSpent = true;
        // Whoever has just been turned to has the word now.
        if (layers.busy) playerVoice.stop();
      }
      // Offline, boarding is immediate, as it always was. Online, every car is a shared
      // object and the same key sends a seat *request* instead — driver seat if empty,
      // else passenger — and boards only on the server's grant echo. The press is spent
      // either way and re-pressable; the character is never frozen waiting on an RTT.
      //
      // The jacked bike is the exception in both worlds: it is purely local, so it boards
      // immediately, online or not. The car wins a tie — it is bigger, and its reach test
      // is to the body, not the centre.
      const bikeInReach =
        !indoors &&
        bike !== null &&
        Math.hypot(bike.state.x - player.position.x, bike.state.z - player.position.z) <
          BIKE_ENTER_REACH_M;
      const carBoardable =
        !indoors && vehicleNet === null && distanceToCarBody() < VEHICLE_ENTER_REACH_M;
      const boardTarget: 'car' | 'bike' | null =
        intent.edges.vehicle && !vehicleEdgeSpent
          ? carBoardable
            ? 'car'
            : bikeInReach
              ? 'bike'
              : null
          : null;
      if (
        vehicleNet !== null &&
        !indoors &&
        intent.edges.vehicle &&
        !vehicleEdgeSpent &&
        boardTarget !== 'bike'
      ) {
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
      if (airborne.flying && !controller.flying) hintOnce('flying');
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

      const fallingMps = Math.abs(controller.verticalMps);
      controller.update(playerDeltaS, intent, follow.yawRad);
      const isPushing = intent.x !== 0 || intent.z !== 0;
      stepRescue(playerDeltaS, isPushing ? follow.yawRad + Math.atan2(intent.x, intent.z) : null);
      // Coming down until there is ground underneath is landing, and needs no second gesture.
      // Only while asking to descend: skimming a roof at speed must not end the flight.
      if (
        controller.flying &&
        controller.grounded &&
        (intent.descendHeld || intent.sprint) &&
        !intent.jumpHeld
      ) {
        flight.cancel();
        controller.flying = false;
        animator?.hold(null);
      }
      if (controller.landed) {
        haptics.land(fallingMps);
        if (isHardLanding(fallingMps)) {
          playerVoice.say('landing');
        }
      }
      if (controller.tookOff) {
        haptics.play('jump');
        storyEvents.push({ kind: 'jump' });
      }
      // A car with nobody in it is parked, not coasting — see `PARKED_INPUT`. Stepping it
      // with neutral looks the same for a second and then never stops: rolling resistance is
      // viscous, so the speed you stepped out with decays exponentially and the car creeps
      // for ever instead of staying where you left it. The bike is let roll a little way, as a
      // bike does when somebody hops off it, but no further than they can still reach.
      prepareRide(car.state);
      car.update(PARKED_INPUT, worldDeltaS);
      if (bike !== null) {
        prepareBike(bike.state);
        bike.update(HOPPED_OFF_INPUT, worldDeltaS);
      }
      // The meter belongs to the driver, not to the car, so it goes on refilling while they
      // are out of it. Walking somewhere is not a reason to be punished for having boosted to
      // get there.
      boost = updateBoost(boost, false, playerDeltaS);
      retuneCar();

      if (boardTarget !== null) {
        riding = boardTarget;
        enterCar();
      }
    }

    if (sharedRide !== null) {
      const { x, z } = player.position;
      if (intent.edges.swapSeat && mode !== 'onFoot' && !vehicleEdgeSpent) sharedRide.swap();
      sharedRide.sync({ x, z, alive: health > 0 }, deltaS);
      if (mode === 'passenger') rideAlong();
    }

    if (mode === 'onFoot') {
      const placeBefore = quickBar.position;
      if (intent.slot !== null) {
        quickBar.select(intent.slot);
      }
      if (pad.slotStep !== 0 && health > 0 && !detached && !map.open) {
        quickBar.step(pad.slotStep > 0 ? 1 : -1);
      }
      if (quickBar.position !== placeBefore) {
        haptics.play('slotTick');
        hud.pulse(quickBar.position);
        const inHand = quickBar.held;
        hud.note(quickBar.isPhone ? 'Phone' : inHand === null ? 'Empty slot' : ITEM_NAMES[inHand]);
      }
      if (intent.edges.consume && !vehicleEdgeSpent && quickBar.isPhone) {
        openPhone();
      } else if (intent.edges.consume && !vehicleEdgeSpent) {
        // `held` before `take`, which is what `held` is for: a building is not edible, and
        // taking first would mean putting it back into whichever slot happened to be free
        // rather than into the one it was already in.
        const kind = quickBar.held;
        if (kind !== null && layers?.useItem(kind) === true) {
          hud.pulse(inventory.selected);
        } else if (kind === 'laptop' || kind === 'boardingPass') {
          hud.note(
            kind === 'laptop'
              ? pictured('laptop', 'Sit down in a café first')
              : pictured('fly', 'Show this at the airport'),
          );
        } else if (kind !== null && kind !== 'building') {
          inventory.take();
          consume(kind);
          hud.pulse(inventory.selected);
        } else if (health > 0) {
          hud.note(
            kind === 'building'
              ? `${key(handLabels()?.dpadUp ?? 'B')}${picture('company', 'place')}`
              : pictured('cross', 'Empty slot'),
          );
        }
      }
      // The street is still overhead, at the same x and z, and is not to be built on from a shop.
      const inRoom = (layers?.room ?? null) !== null;
      if (!inRoom) {
        updateBuilding(intent);
      }
      // Walking over a pickup collects it. Checked only when there is somewhere to put it,
      // because `collect` removes what it returns and a full inventory would delete food.
      if (inRoom) {
        // What lies on the pavement above is not in reach.
      } else if (!inventory.full) {
        const found = trash.collect(player.position.x, player.position.z);
        if (found !== null) {
          pickUp(found);
        }
      } else if (
        elapsedS - lastFullNoteS > FULL_NOTE_EVERY_S &&
        trash.pickupAt(player.position.x, player.position.z) !== null
      ) {
        // A refusal nobody can see looks like a bug, and this one is standing right on the food.
        lastFullNoteS = elapsedS;
        hud.note(pictured('cross', 'Bag full'));
      }
      if (!inRoom && carIsHittingPlayer() && slowTime.worldS - lastCarHitAtS > CAR_HIT_COOLDOWN_S) {
        lastCarHitAtS = slowTime.worldS;
        applyDamage(CAR_HIT_DAMAGE, true);
      } else if (
        !inRoom &&
        !controller.flying &&
        isNearMiss(passingCars(), player.position.x, player.position.z) &&
        // Not from up on a roof.
        player.position.y - drivableHeightAt(player.position.x, player.position.z) < 2
      ) {
        playerVoice.say('nearMiss');
      }
      if (!inRoom && sfPreview === null) {
        chime.update(player.position.x, player.position.z);
      }
    }
    updateDrunk(playerDeltaS);

    if (animator !== null) {
      // Compared before setting, because `setFighting` re-resolves the gait table and there
      // is no reason to do that sixty times a second to arrive at the same answer.
      const stance = mode === 'onFoot' && slowTime.playerS - lastPunchAtS < FIGHT_STANCE_TAIL_S;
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
      selfiePose.release();
      handPose.release();
      // Seated modes report zero: a passenger at 20 m/s is sitting still, and the
      // controller's number is stale while it is not being stepped.
      animator.update(playerDeltaS, mode === 'onFoot' ? controller.speedMps : 0);
      const inFriends = friendsCar();
      const cycled = mode === 'driving' ? drivenBike() : null;
      if (cycled === null) {
        riderPose.release();
      } else {
        riderPose.hold(player, cycled.frame, cycled.crankRad, loan?.ride.saddle?.fit);
      }
      if (mode === 'driving' && riding === 'car') {
        // Hung off the car rather than the part of it that leans: that is how the seat goes too.
        seatPose.hold(player, drivenCar().root, loan?.ride.cabin ?? OWN_CABIN);
      } else if (inFriends !== null) {
        seatPose.hold(player, inFriends.frame, friendsCabin());
      } else {
        seatPose.release();
      }
      // Read off the state every frame rather than set where it changes: there are four ways
      // back from the dead, and a face that missed one would run about with crosses for eyes.
      const posed = phoneHand.pose;
      dressed?.setExpression(
        health <= 0
          ? 'dead'
          : posed !== null
            ? selfieFace(posed)
            : animator.drunk
              ? 'drunk'
              : 'neutral',
      );
      const hands = layers?.hands ?? null;
      if (posed !== null) selfiePose.hold(player, posed);
      else if (hands !== null) handPose.hold(player, hands);
      dressed?.update(playerDeltaS);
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
    if (!trashSettled && sfPreview === null && !held && groundHeightAt(spawnX, spawnZ) !== 0) {
      trashSettled = true;
      trash.settle(groundHeightAt);
    }

    trashViewer.x = player.position.x;
    trashViewer.z = player.position.z;
    trashViewer.headingRad = follow.yawRad + (isLookingBack ? 0 : Math.PI);
    // Not in the air or behind a menu: a street nobody is standing in needs no carts. Nor does a
    // room, a freeway or a departures hall.
    const noCarts =
      controller.flying ||
      held ||
      (layers?.room ?? null) !== null ||
      (sfPreview !== null &&
        (layers?.landAt(player.position.x, player.position.z) ?? null) !== null);
    trash.update(worldDeltaS, slowTime.worldS, noCarts ? undefined : trashViewer);
    streetProps?.update(worldDeltaS);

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
      god.turn(fingers.yawRad, fingers.pitchRad);
      if (fingers.spread !== 1) god.setDistance(god.distanceM / fingers.spread);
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
        const at = (drivenBike() ?? drivenCar()).root.position;
        focus.set(at.x, riding === 'bike' ? at.y + 1 : at.y, at.z);
      } else if (mode === 'passenger' && sharedPassengerId !== null) {
        // The car, not the dead input: the ride is the thing on screen.
        const ridePose = remoteVehicles.poseOf(sharedPassengerId);
        if (ridePose !== null) {
          focus.set(ridePose.x, ridePose.y, ridePose.z);
        }
      } else if (mode === 'passenger') {
        const inFriends = friendsCar();
        if (inFriends !== null) focus.copy(inFriends.frame.position);
      }
      if (focus.distanceToSquared(lastFocus) > CAMERA_SNAP_M * CAMERA_SNAP_M) {
        follow.snap();
      }
      lastFocus.copy(focus);
      aimLookBack();
      const halfLengthM = loan?.ride.halfLengthM ?? (friendsCar()?.car.spec.lengthM ?? 0) / 2;
      follow.standOff(Math.max(0, halfLengthM - CAR_HALF_LENGTH_M));
      follow.update(deltaS, focus);
    }

    const inCar = mode === 'passenger' || (mode === 'driving' && riding === 'car');
    keepInView(detached ? camera.position : focus, inCar);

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
    car.setLamps(mode === 'driving' && riding === 'car' && loan === null);
    const { state: skidding, root: skiddingRoot } = drivenCar();
    tyreSource.root = skiddingRoot;
    tyreSource.rearZ = loan?.ride.rearAxleM ?? OWN_REAR_AXLE_M;
    tyreSource.halfTrackM = loan?.ride.halfTrackM ?? OWN_HALF_TRACK_M;
    tyreSource.spin = skidding.wheelspinMps / WHEELSPIN_FULL_MPS;
    tyreSource.slide =
      Math.abs(skidding.speedMps) < 4 ? 0 : (Math.abs(skidding.slipRad) - 0.15) * 1.6;
    tyreSmoke.update(
      playerDeltaS,
      mode === 'driving' && riding === 'car' ? tyreSource : null,
      camera,
    );
    remotePlayers.update(friendRides === null ? Date.now() : friendsNowMs, cameraPosition);
    // The local passenger re-snaps to the pose the car was just drawn at, so on screen
    // the body and the shell are one rigid unit — the earlier seat was last frame's, and
    // it only fed the camera.
    if (mode === 'passenger') {
      seatLocalPassenger();
      rideAlong();
    }
    fitNearToRoom();
    // Over whatever the arm behind the back has just drawn, and from the seat as it is now.
    phoneHand.update(deltaS, phoneOut);

    if (sfPreview !== null) {
      // The model owns the screen, and the streamer is not stepped at all: the character
      // ranges over 6.8 km of a city whose neighbourhoods were never baked, and feeding it
      // that viewpoint would evict the Mission and then ask the server for four hundred
      // tiles that do not exist. Frozen, the bake stays exactly as the player left it.
      setCityVisible(false);
      ground.visible = false;
      grid.visible = false;
      if (bike !== null) {
        standBike(bike, worldDeltaS);
      }
    } else if (city !== null) {
      // Driven from the camera rather than the player: in builder mode there is no player
      // to stream around, and even on foot the camera is what decides what you can see —
      // which is the only thing residency is trying to keep ahead of.
      cameraForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      if (isLookingBack) {
        // Which street to load first is about where the player is going, not a glance behind.
        cameraForward.set(-Math.sin(follow.yawRad), 0, -Math.cos(follow.yawRad));
      }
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
        standBike(bike, worldDeltaS);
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
    mapFrame.playerZ = player.position.z;
    mapFrame.playerHeadingRad =
      mode !== 'driving' ? controller.headingRad : (drivenBike() ?? drivenCar()).state.headingRad;
    mapFrame.carX = car.state.x;
    mapFrame.carZ = car.state.z;
    mapFrame.carHeadingRad = car.state.headingRad;
    // Not while driving: the player marker is already the car, and two markers on one pixel
    // read as one smudge rather than as information. Nor while the drivable rig is hidden
    // — online, unbound, it is nowhere at all.
    mapFrame.carVisible =
      (mode !== 'driving' || riding === 'bike' || loan !== null) && car.root.visible;
    mapFrame.goal = storyGoal ?? layers?.goal ?? null;
    mapFrame.pins = pinsNow();
    mapFrame.waypoint = waypoint.at;
    mapFrame.route = waypoint.route;
    mapFrame.canGo = mayGoThere();
    mapFrame.isDriving = mode === 'driving';
    // Whoever has the controls now has the screen too.
    if (held || pauseMenu.open || layersBusy()) map.close();
    const isMapAsked = mapWish.step(
      typed.edges.map || (mapTrip.busy && !held && !pauseMenu.open && merged.edges.map),
      mapTrip.busy,
    );
    map.update(
      { ...typed, edges: { ...typed.edges, map: health > 0 ? isMapAsked : map.open } },
      mapFrame,
    );
    // The mouse, the right stick and a car on its way round a corner are the map's while it is up.
    follow.setHeld(map.open);
    // It also shuts by itself, on a press between two frames, so this looks at what it was before.
    if (map.open !== mapWasOpen) {
      mapWasOpen = map.open;
      haptics.play('menuConfirm');
      mixer.cue(map.open ? 'mapOpen' : 'mapClose');
      if (map.open) {
        storyEvents.push({ kind: 'mapOpen' });
      } else if (
        !builder.active &&
        !pauseMenu.open &&
        !inventoryScreen.open &&
        !chat.open &&
        !held &&
        !padInUse
      ) {
        follow.requestLock();
      }
    }

    stepOuterCity();
    mapTrip.step(deltaS);
    loan?.report();
    stepLayers(worldDeltaS);
    horn.step(
      intent.hornHeld && !layerFrame.held && !layersBusy(),
      hooter(),
      deltaS,
      merged.edges.slowTime,
    );
    hearing.x = layerPlayer.x;
    hearing.z = layerPlayer.z;
    hearing.forwardX = layerFrame.forwardX;
    hearing.forwardZ = layerFrame.forwardZ;
    friendHorns.update(deltaS, hearing);
    const shortcut = shortcutHere();
    if (skipHold.step(shortcut !== null, intent.skipHeld, deltaS) && shortcut !== null) {
      void skipDrive(shortcut);
    }
    stepStory(worldDeltaS);
    party?.update(
      worldDeltaS,
      vehicleNet !== null || sfPreview !== null ? null : (story?.view ?? null),
      player.position,
      mode === 'driving',
      drivenCar().state,
      camera,
    );
    updateHaptics(intent);
    focusControl.draw();

    // The strip draws the quick bar and nothing else. Twenty-two boxes along the bottom of the
    // screen would be the inventory rather than a hint of it, and the seven drawn here are
    // exactly the seven `E` can reach — see `gameplay/inventory.ts` for that invariant.
    quickView.length = inventory.quickSlots;
    for (let index = 0; index < inventory.quickSlots; index += 1) {
      quickView[index] = inventory.slots[index] ?? null;
    }
    // Not behind the card a career opens with: it would be counted, and nobody would have read it.
    if (
      (arrivalHint !== null || (isStorySession && !hinted.has('slowTime'))) &&
      elapsedS >= hintUntilS &&
      // Space is the shutter while the phone is out, and a hint would be in the picture's way.
      phoneOut === null &&
      !held &&
      !pauseMenu.open &&
      !inventoryScreen.open &&
      !chat.open &&
      !layersBusy()
    ) {
      if (arrivalHint !== null) {
        hintOnce(arrivalHint);
        arrivalHint = null;
      } else if (elapsedS > SLOW_HINT_AFTER_S || wantedStars() > 0) {
        // Once they know their way about, or at the moment they would give anything for it.
        hintOnce('slowTime');
      }
    }
    if (hasPhone) {
      const { create, west } = gamepad.labels;
      // In hand it is used like anything else that is, on foot. At a wheel that button is the brake.
      const isUsed = quickBar.isPhone && mode === 'onFoot';
      phoneTile.key = !padInUse ? 'P' : isUsed ? west : create;
      phoneTile.isHeld = padInUse && !isUsed;
      phoneTile.isNew = layers?.phoneHasNews === true;
      phoneTile.isInHand = quickBar.isPhone;
    }
    hud.update({
      health: health / MAX_HEALTH,
      drunk: drunkenness.level,
      slots: quickView,
      selected: quickBar.position,
      // Under a thumb it is one of the small buttons at the top.
      phone: hasPhone && !touchMode().active ? phoneTile : null,
      prompt: drawTouch(currentPrompt(), isPhoneInUse),
      dollars: wallet.dollars,
    });
    // Closed as well: it opens with the cursor on the slot in hand, so it has to know which one
    // that is before it is asked to open. While closed it only reads three numbers.
    inventoryScreen.update({
      slots: inventory.slots,
      selected: inventory.selected,
      quickSlots: inventory.quickSlots,
      craft,
      craftResult: craftResult?.output ?? null,
      carried,
      dollars: wallet.dollars,
      pad: padInUse
        ? {
            confirm: gamepad.labels.south,
            crafting: gamepad.labels.rightShoulder,
            bag: gamepad.labels.leftShoulder,
            close: gamepad.labels.east,
          }
        : null,
    });

    for (const listener of frameListeners) {
      try {
        listener(deltaS);
      } catch (error) {
        // Dropped rather than retried. These listeners are editor code and generated
        // object scripts; one that throws will throw again next frame, and sixty console
        // errors a second is how a small bug becomes an unusable page.
        frameListeners.delete(listener);
        console.error('[upstart] frame listener threw and was detached:', error);
      }
    }

    stepWaypoint(worldDeltaS);

    // Last thing before the draw, because the dome, the disc and the stars are pinned to the
    // camera and both cameras have now had their say about where it is. A frame late here is
    // a visible seam: the sky would swing behind a fast car rather than staying put.
    sky.draw(worldDeltaS, camera.position, camera);

    // One square of road at a time, and only now and then: each takes a millisecond or two.
    if (sfPreview !== null && timestampMs - roadsReadyMs > ROADS_EVERY_MS) {
      roadsReadyMs = timestampMs;
      roadSurface.prepare(player.position.x, player.position.z);
    }

    drawSlowTime(deltaS);
    film.render(scene, camera);
    phoneHand.afterDraw();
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

  // One object, rewritten: this is read sixty times a second.
  const hapticSources: { -readonly [Key in keyof HapticSources]: HapticSources[Key] } = {
    mode: 'onFoot',
  };

  /** What the player is in the middle of, for the vibration that lasts as long as it does. */
  function updateHaptics(intent: MoveIntent): void {
    if (held || inventoryScreen.open || pauseMenu.open) {
      haptics.update(null, padInUse);
      return;
    }
    const cycled = mode === 'driving' ? drivenBike() : null;
    const cycling = cycled !== null;
    const vehicle = (cycled ?? drivenCar()).state;
    hapticSources.mode =
      mode === 'passenger'
        ? 'passenger'
        : mode === 'driving'
          ? cycling
            ? 'cycling'
            : 'driving'
          : controller.flying
            ? 'flying'
            : 'onFoot';
    hapticSources.speedMps =
      mode === 'onFoot' ? controller.speedMps : mode === 'driving' ? vehicle.speedMps : 0;
    hapticSources.throttle = mode === 'driving' ? intent.z : 0;
    hapticSources.boosting =
      mode === 'driving' ? !cycling && boost.active : controller.flying && controller.boosting;
    hapticSources.slipRad = mode === 'driving' && !cycling ? vehicle.slipRad : 0;
    hapticSources.isDoorOpen = loan?.ride.isOpen ?? false;
    hapticSources.wheelspin =
      mode === 'driving' && !cycling ? vehicle.wheelspinMps / WHEELSPIN_FULL_MPS : 0;
    hapticSources.health = health / MAX_HEALTH;
    hapticSources.drunkenness = drunkenness.level;
    haptics.update(hapticSources, padInUse);
  }

  /** Into the bag, and said so. The caller has checked there is room. */
  function pickUp(kind: ItemKind): void {
    inventory.add(kind);
    storyEvents.push({ kind: 'pickup', item: kind });
    haptics.play('pickup');
    hud.note(pictured('check', ITEM_NAMES[kind]));
    for (let index = 0; index < inventory.quickSlots; index += 1) {
      if (inventory.slots[index] === kind) {
        hud.pulse(index);
        break;
      }
    }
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
    const step = combat.step(slowTime.playerS, intent.edges.punch, intent.punchHeld, {
      punchS: animator?.durations.get('punch') ?? PUNCH_FALLBACK_S,
      comboS: animator?.durations.get('punchCombo') ?? null,
    });
    const inRoom = (layers?.room ?? null) !== null;
    if (step.started !== null) {
      const aim = headingToTarget(
        player.position,
        controller.headingRad,
        [
          // The kerb is overhead from in here, at the same x and z.
          ...(inRoom ? [] : trash.carts),
          ...(inRoom ? [] : (streetPropsHere()?.punchable() ?? [])),
          ...punchable(),
          ...(gamemode.mode === 'creative' ? [] : remotePlayers.positions().values()),
        ],
        // Standing still the player means whatever is beside them. Moving, they are aiming.
        intent.x === 0 && intent.z === 0 ? Math.PI : Math.PI / 2,
      );
      if (aim !== null) {
        controller.face(aim);
      }
      animator?.play(step.started.clip);
      dressed?.setExpression('angry', PUNCH_FACE_S);
      lastPunchAtS = slowTime.playerS;
      lastSwing = step.started.clip;
      haptics.play('punchSwing');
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
          : nearestInArc(player.position, controller.headingRad, remotePlayers.positions());
      const bagDistanceM = inRoom
        ? null
        : trash.nearestBagDistanceM(player.position.x, player.position.z, controller.headingRad);
      if (victim !== null && (bagDistanceM === null || victim.distanceM < bagDistanceM)) {
        // A claim, not a verdict: nothing changes locally — the damage arrives as the
        // server's fact, or not at all. The impact layer plays exactly as on a bag hit,
        // because the fist really did land on something this frame.
        lastTrashHit = playVariant(TRASH_HITS, lastTrashHit, IMPACT_DELAY_S);
        haptics.play(lastSwing === 'punchCombo' ? 'comboFinisher' : 'punchHit', {
          delayS: IMPACT_DELAY_S,
        });
        for (const listener of playerHitListeners) {
          listener(victim.target);
        }
        return;
      }

      if (layers?.punch(player.position.x, player.position.z, controller.headingRad) === true) {
        lastTrashHit = playVariant(TRASH_HITS, lastTrashHit, IMPACT_DELAY_S);
        haptics.play('punchHit', { delayS: IMPACT_DELAY_S });
        return;
      }
      if (inRoom) {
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
      const street = streetPropsHere()?.punch(
        player.position.x,
        player.position.z,
        controller.headingRad,
        slowTime.worldS,
      );
      const struck = street?.struck ?? null;
      if (struck?.kind === 'bike') {
        haptics.play(street?.jacked === null ? 'lockHit' : 'lockBreak', { delayS: IMPACT_DELAY_S });
      } else if (struck !== null) {
        haptics.play('binWobble', { delayS: IMPACT_DELAY_S });
        trash.litter(struck.x, struck.y, struck.z, struck.directionX, struck.directionZ);
      }
      if ((outcome.hit || struck !== null) && lastSwing === 'punchCombo') {
        haptics.play('comboFinisher', { delayS: IMPACT_DELAY_S });
      }
      if (outcome.broke) {
        storyEvents.push({ kind: 'binBroke' });
      }
      if (outcome.hit || struck?.kind === 'can') {
        storyEvents.push({ kind: 'binHit' });
      }
      if (street !== undefined) {
        if (street.hit) {
          lastTrashHit = playVariant(TRASH_HITS, lastTrashHit, IMPACT_DELAY_S);
        }
        if (street.dropped !== null) {
          if (inventory.full) {
            hud.note(pictured('cross', 'Bag full'));
          } else {
            pickUp(street.dropped);
          }
        }
        if (street.jacked !== null) {
          mixer.play('trashBreak', { delayS: IMPACT_DELAY_S });
          spawnBike(street.jacked.x, street.jacked.z, street.jacked.yawRad);
          playerVoice.say('steal');
        }
      }
    }
  }

  /** Tells the wall checks where a vehicle is before it steps. They run inside the step. */
  function prepareRide(from: { readonly x: number; readonly z: number }): void {
    sfDriveFrom.x = from.x;
    sfDriveFrom.z = from.z;
  }

  /**
   * The bike's walls as well. The car's are its own cache, refreshed every frame already, and
   * sharing this one would throw it out twice a frame whenever the two are parked apart.
   */
  function prepareBike(from: { readonly x: number; readonly z: number }): void {
    prepareRide(from);
    bikeBlockers.refresh(from.x, from.z);
  }

  /** On the street and in line with it. Never on a roof, whatever it is leaning against. */
  function standBike(on: Bike, deltaS: number): void {
    const settle = (): void => {
      bikeStance.settle(on.state.x, on.state.z, on.state.headingRad, deltaS);
    };
    if (drivenBike() === on) settle();
    else atLevel(bikeStance.y, settle);
    on.stand(bikeStance.y, bikeStance.pitchRad);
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
      resolvePose: (pose: CarPose): CarPose => {
        const ridden = resolveCarCollision(slowed(pose), BIKE_EXTENTS, bikeBlockers.list);
        return sfPreview === null || layers?.landAt(pose.x, pose.z) != null
          ? ridden
          : resolveSfDrive(sfPreview.laid, sfDriveFrom, ridden, BIKE_EXTENTS.halfLengthM);
      },
    });
    standBike(created, 1);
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
      if (creative || quickBar.held === 'building') {
        // In front of the player and facing them back, so a placed building reads as put
        // *there* rather than dropped underfoot, and its front is the side you are looking at.
        // In front means on screen: somebody who walked towards the camera has their back to
        // everything the player can see, and the building would land behind the lens.
        const heading = follow.yawRad + Math.PI;
        controller.face(heading);
        const away = Math.max(kind.widthM, kind.depthM) / 2 + PLAYER_RADIUS_M + BUILD_CLEARANCE_M;
        const x = player.position.x + Math.sin(heading) * away;
        const z = player.position.z + Math.cos(heading) * away;
        if (!creative && placed.isTaken(kind.id, x, z, heading)) {
          hud.note(pictured('cross', 'No room here'));
        } else if (placed.place(kind.id, x, groundHeightAt(x, z), z, heading) !== null) {
          haptics.play('buildingPlaced');
          storyEvents.push({ kind: 'place' });
          if (!creative) {
            inventory.take();
          }
        }
      } else {
        hud.note(
          inventory.slots.includes('building')
            ? pictured('company', 'Pick its slot first')
            : pictured('cross', 'No building in your bag'),
        );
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
      haptics.play('slotTick');
      mixer.cue('buildTurn');
      storyEvents.push({ kind: 'turn' });
    }
    if (resizing) {
      mixer.cue('buildTurn');
      placed.adjust(target, {
        scale: intent.edges.buildBigger ? BUILD_SCALE_STEP : -BUILD_SCALE_STEP,
      });
    }
    if (intent.edges.buildRemove) {
      // Given back in survival, where it cost something. Not in creative, where it did not —
      // and where a bag slowly filling with the buildings you deleted would be a bug.
      const givenBack = gamemode.mode !== 'creative';
      if (givenBack && inventory.full) {
        // Left standing: with nowhere to put it, taking it down would destroy it.
        hud.note(pictured('cross', 'Bag full'));
        return;
      }
      placed.remove(target);
      haptics.play('buildingRemoved');
      if (givenBack) {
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
    // Named as they are printed on whatever the player is holding.
    const held = handLabels();
    const isTouch = held === TOUCH_LABELS;
    const useKey = held?.north ?? 'E';
    if (health <= 0) {
      // Two deaths, two truths: a server-sequenced death ends in a respawn the server has
      // already scheduled, and telling that player to reload would have them skip it.
      if (netRespawnPending) {
        return 'Knocked out — respawning in a moment.';
      }
      return vehicleNet === null
        ? // Not offered before it works: the button does nothing until the fall is over.
          `You died.${!isTouch && mayRespawn() ? `${key(held?.south ?? 'Space')}Start again` : ''}`
        : 'You died. Reload the page to start again.';
    }
    // The buttons under the thumb say all of it by themselves.
    if (isTouch && (chat.open || builder.active || mode !== 'onFoot')) return null;
    if (chat.open) {
      // The keys are captured, so nothing else on screen works and there is no way out that
      // the player can guess: `T` opened this and `T` cannot close it, because it is a
      // letter they are trying to type.
      return `${key('Enter')}Send ${key('Esc')}Close`;
    }
    if (layersBusy()) {
      return null;
    }
    if (inventoryScreen.open) {
      // The panel carries its own keys, and says them for whichever hand the player is using.
      return null;
    }
    if (builder.active) {
      // One line, because there is now only one state to be in. It carries the three camera
      // gestures and nothing else: the editor's own hint bar carries the tool keys, and
      // repeating them here would put the same list on screen twice. It comes ahead of the
      // on-foot building hint because `B`, `R` and `X` belong to the character down on the
      // pavement, and up here `R` and `X` are the editor's.
      return `${key('WASD')}Move ${key('Scroll')}Zoom ${key('Right drag')}Turn ${key('/build off')}Leave`;
    }
    if (mode === 'driving') {
      const hornKey = key(held?.leftStickPress ?? 'H');
      if (riding === 'bike') {
        const bell = `${hornKey}${picture(horn.isSounding ? 'bellRinging' : 'bell', 'bell')}`;
        return `${key(held?.rightTrigger ?? 'W')}${picture('bike', 'pedal')} ${key(held?.leftTrigger ?? 'S')}${picture('brake', 'brake')} ${bell} ${key(useKey)}${picture('leave', 'hop off')}`;
      }
      const boostKey = `${key(held?.east ?? 'Space')}${picture('boost', 'boost')}`;
      const shortcut = shortcutHere();
      const skip =
        shortcut === null
          ? null
          : `${key(held?.leftShoulder ?? 'G')}${picture('skip', 'hold to skip to')}${SHORTCUT_NAMES[shortcut.to]}`;
      if (skip !== null && skipHold.share > 0) return `${skip}${gauge(skipHold.share)}`;
      const leave = `${key(useKey)}${picture('leave', 'get out')}`;
      // The offer takes the handbrake's place, so that the line stays one line.
      const rest =
        skip === null
          ? `${key(held?.south ?? 'Shift')}${picture('brake', 'handbrake')} ${hornKey}${picture(horn.isSounding ? 'carHornSounding' : 'carHorn', 'horn')} ${leave}`
          : `${leave} ${skip}`;
      // The meter is something the player is spending, and nothing else on the screen or in the
      // engine's note carries it, so the prompt line is the gauge.
      if (boost.recharging) {
        // Against the re-arm level rather than the full meter, because that is what the player
        // is waiting for: a full bar here means the key works again. No key until it does.
        return `${picture('boost', 'boost recharging')}${gauge(boost.remainingS / BOOST_REARM_S)} ${rest}`;
      }
      return `${boostKey}${gauge(boost.remainingS / BOOST_CAPACITY_S)} ${rest}`;
    }
    if (mode === 'passenger') {
      // No wheel, no boost, no keys: the one control a passenger has is the door.
      return `${key(useKey)}${picture('leave', 'get out')}`;
    }
    if (friendsCarNear() !== null) return pressTo(useKey, 'to get in');
    const focusing = focusControl.prompt(held);
    if (focusing !== null) {
      return focusing;
    }
    // `E` means two things and the player is never told which, because they never have to
    // choose: within reach of a car it boards, and this line is how they find that out.
    // Boarding wins over eating, so the prompt has to win over the building hint below it.
    // Online the reach is measured against the shared cars; offline against the local one.
    // Not in the air, where the same button comes down and the street is a long way off.
    const here = controller.flying ? null : (layers?.prompt() ?? null);
    if (here !== null) {
      return pressTo(useKey, here);
    }
    // Nor from inside a shop, where none of it is.
    if ((layers?.room ?? null) !== null) return null;
    if (controller.flying) {
      // Nothing to get into up here.
    } else if (vehicleNet === null) {
      if (distanceToCarBody() < VEHICLE_ENTER_REACH_M) {
        return pressTo(useKey, 'to get in');
      }
    } else {
      const near = nearestSharedVehicle();
      if (near !== null && near.distanceM < VEHICLE_ENTER_REACH_M) {
        return pressTo(useKey, 'to get in');
      }
    }
    if (
      !controller.flying &&
      bike !== null &&
      Math.hypot(bike.state.x - player.position.x, bike.state.z - player.position.z) <
        BIKE_ENTER_REACH_M
    ) {
      return pressTo(useKey, 'to ride the bike');
    }
    if (
      !controller.flying &&
      (streetPropsHere()?.nearestLockedBike(player.position.x, player.position.z, LOCK_REACH_M) ??
        null) !== null
    ) {
      return `${key(held?.rightTrigger ?? 'Q')}${picture('fist', 'punch the')}${picture('lock', 'lock to')}${picture('bike', 'take the bike')}`;
    }
    // The one standing hint in the game, and it earns the exception the same way the prompt
    // line's docblock asks: seven keys are not discoverable, and a player who has chosen to
    // hold a building has already said they want to place it. It disappears with the item.
    if (mode === 'onFoot' && (gamemode.mode === 'creative' || quickBar.held === 'building')) {
      if (placed.items.length >= MAX_PLACED_BUILDINGS) {
        // The batch is a fixed allocation and `place` returns null past it. Without this, `B`
        // stops working and looks broken rather than full — which is the same discoverability
        // failure the prompt line exists to prevent.
        return `${String(MAX_PLACED_BUILDINGS)} is the most. ${key(isTouch ? 'touch:buildRemove' : (held?.rightStickPress ?? 'X'))}Remove the nearest`;
      }
      if (isTouch) return null;
      const kind = BUILDING_KINDS[buildingChoice];
      const label = kind === undefined ? 'building' : kind.label;
      return held === null
        ? `${key('B')}Place ${label} ${key('[')}${key(']')}Change ${key('R')}Turn ${key('−')}${key('=')}Size ${key('X')}Remove`
        : `${key(held.dpadUp)}Place ${label} ${key(held.dpadLeft)}${key(held.dpadRight)}Change ${key(held.dpadDown)}Turn ${key(held.rightStickPress)}Remove`;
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

  /**
   * Resolves once there is a character standing on a real street.
   *
   * It gives up waiting for the street rather than for ever: with no bake to serve, the game
   * still runs on its placeholder plane, and a loading screen that never ends is worse.
   */
  async function whenPlayable(
    report: (progress: LoadProgress) => void,
    signal: AbortSignal,
  ): Promise<void> {
    report({ label: 'Getting the street ready' });
    // The roads around, for the first cars to stand on.
    while (roadSurface.prepare(player.position.x, player.position.z));
    await ready;
    const startedMs = performance.now();
    while (
      !signal.aborted &&
      city !== null &&
      sfPreview === null &&
      groundHeightAt(spawnX, spawnZ) === 0 &&
      performance.now() - startedMs < STREET_WAIT_MS
    ) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  async function warmEverything(
    report: (progress: LoadProgress) => void,
    signal: AbortSignal,
  ): Promise<void> {
    report({ label: 'Getting the street ready' });
    // The roads around, for the first cars to stand on.
    while (roadSurface.prepare(player.position.x, player.position.z));
    const gl = renderer.getContext();
    const standIns = new Group();
    for (const mesh of layers?.standIns() ?? []) standIns.add(mesh);
    // The one out of a dock is a mesh of its own, and everything else on that sheet is a batch.
    const dockBike = contentModels?.geometry(modelId('blockcitybike')) ?? null;
    if (dockBike !== null) standIns.add(new Mesh(dockBike.clone(), materials.get('props-atlas')));
    scene.add(standIns);
    try {
      await looks.settled();
      await warmUp({
        scene,
        camera,
        film,
        signal,
        drained: gl instanceof WebGL2RenderingContext ? drainedBy(gl) : async () => undefined,
        drawExtras: () => {
          if (characterRoot !== null) {
            previewPass.render(characterRoot, { left: 0, top: 0, width: 64, height: 64 }, 0);
          }
        },
      });
    } finally {
      scene.remove(standIns);
      for (const mesh of standIns.children) {
        if (mesh instanceof Mesh) (mesh as Mesh).geometry.dispose();
      }
    }
  }

  return {
    renderer,
    film,
    redraw(): void {
      film.render(scene, camera);
    },
    scene,
    camera,
    overlay,
    whenPlayable,
    warmUp: warmEverything,
    enterFreeRoam,
    beginStory,
    forgetCareer: () => layers?.startOver('career'),

    setHeld(next: boolean, padInHand = false): void {
      if (held === next) {
        return;
      }
      held = next;
      padInUse ||= padInHand;
      gamepad.release();
      // Not in a career, which is about the street. Its phone is on the bar with its key on it.
      if (!held && sfPreview !== null && session !== 'career') {
        arrivalHint = 'fly';
      }
    },

    onPauseChange(listener: (open: boolean) => void): () => void {
      pauseListeners.add(listener);
      return () => {
        pauseListeners.delete(listener);
      };
    },

    keyboard,
    ready,
    inventory,

    travel,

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
        const cycled = drivenBike()?.state;
        const { headingRad, speedMps } = cycled ?? drivenCar().state;
        const course = headingRad + (cycled === undefined ? drivenCar().state.slipRad : 0);
        out.velocity.x = Math.sin(course) * speedMps;
        out.velocity.y = 0;
        out.velocity.z = Math.cos(course) * speedMps;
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

    isUnderground({ x, y, z }: LocalPosition): boolean {
      if (sfPreview === null || y > atLevel(y, () => drivableHeightAt(x, z)) - CELLAR_M)
        return false;
      // Right beside a wall the grid already has the roof, and the pavement is still drawn there.
      return roadSurface.heightAt(x, z, y) === null;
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

    onHorn(listener: (kind: HornKind, isOn: boolean) => void): () => void {
      hornListeners.add(listener);
      return () => {
        hornListeners.delete(listener);
      };
    },

    friendHorn(playerId: PlayerId, isOn: boolean): void {
      friendHorns.set(playerId, isOn);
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
      if (mode === 'driving') {
        exitVehicle();
        releaseSharedDrive();
      } else if (mode === 'passenger') {
        exitPassenger(true);
      }
      health = MAX_HEALTH;
      // A room or a train they were in would go on holding them to its own floor.
      layers?.vacate();
      // Ground-probed like `/tp`: the fact's `y` is advisory and the Mission has 30 m of
      // relief to bury a character in.
      // The relay's ring is drawn round the middle of a tile, which is indoors. Street height
      // too, because the roof is no place to come back to life.
      const at = wakeSpot ?? { x, z };
      wakeSpot = null;
      standNear(at, () => {
        carBlockers.refresh(at.x, at.z);
        const spot =
          sfPreview === null ? streetSpot(at, carBlockers.list, surfaceAt) : streetInSf(at).player;
        controller.teleport(spot.x, drivableHeightAt(spot.x, spot.z), spot.z);
      });
      // Stand up: `death` clamps and holds, and this is the moment it stops being right.
      animator?.release();
    },

    announce(text: string, tone: ChatTone = 'system'): void {
      chat.print({ tone, text });
    },

    setChatDelivery(handler: ((text: string) => boolean) | null): void {
      deliverChat = handler;
      company.setDelivery(handler);
    },

    setSeatRoom(room: SeatRoom | null): void {
      sharedRide?.setRoom(room);
    },

    hearSeats(message: SeatsMessage): void {
      sharedRide?.hear(message);
    },

    setPingSource(source: (() => number | null) | null): void {
      pingSource = source;
    },

    spawnPoint:
      options.spawnAt === undefined && city !== null
        ? MISSION_RING_CENTRE
        : { x: spawnX, z: spawnZ },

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
    company,

    playPlayerLine(situation: Situation): void {
      playerVoice.say(situation);
    },

    get health(): number {
      return health;
    },

    get drunkenness(): number {
      return drunkenness.level;
    },

    start(): void {
      if (frameHandle !== null) {
        return;
      }
      window.addEventListener('resize', onResize);
      sizeWatch.observe(container);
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
      sizeWatch.disconnect();
      window.removeEventListener('keydown', onInventoryKey);
      window.removeEventListener('keydown', onAnyKey);
      stopHearingTouch();
      stopRedrawingHint();
      touch.dispose();
      unwatchPauseKey();
      layers?.dispose();
      travelCover.dispose();
      pauseListeners.clear();
      pauseMenu.dispose();
      haptics.dispose();
      objective?.dispose();
      party?.dispose();
      beacon?.dispose();
      waypoint.dispose();
      mapTrip.dispose();
      gamepadSettings.dispose();
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      frameListeners.clear();
      swingListeners.clear();
      hornListeners.clear();
      friendHorns.silence();
      playerHitListeners.clear();
      selfDamageListeners.clear();
      remotePlayers.dispose();
      animator?.dispose();
      dressed?.dispose();
      // Both halves: an 84 MB download still running has to be cancelled, and 1.59 million
      // triangles still resident have to be freed. `leaveSfPreview` is the one place that
      // does both, and it is a no-op when the preview was never opened.
      leaveSfPreview();
      unsubscribeAccessibility();
      chat.dispose();
      map.dispose();
      unwatchIncome();
      focusControl.dispose();
      playerVoice.dispose();
      settings.dispose();
      inventoryScreen.dispose();
      previewPass.dispose();
      looks.dispose();
      film.dispose();
      placed.dispose();
      hud.dispose();
      slowSign.dispose();
      seatPicture.dispose();
      slowLook.dispose();
      trash.dispose();
      // Closes the `AudioContext`, which is a process-level resource: a page that mounts the
      // runtime twice without this leaks one per mount, and browsers cap them.
      mixer.dispose();
      car.dispose();
      tyreSmoke.dispose();
      remoteVehicles.dispose();
      // Before the budget: the loader evicts through it, and a disposed budget would leave
      // every resident tile's geometry on the GPU with nothing left holding a handle to it.
      bike?.dispose();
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

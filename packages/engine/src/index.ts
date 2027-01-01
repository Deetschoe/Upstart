import { CONTRACT_VERSION } from '@upstart/shared';

/**
 * **UpstartEngine** — Upstart's browser runtime layer, built on top of Three.js.
 *
 * UpstartEngine is *not* a renderer. Three.js owns the WebGL context, the render loop
 * primitives, materials, geometry and the scene graph. UpstartEngine is the layer above
 * that: tile streaming, LOD rings, the instancing and merging strategy, the city
 * imposter, the hand-rolled character and vehicle controllers, sun and weather, and the
 * debug overlay that keeps the whole thing inside its performance budget.
 *
 * Writing a custom WebGL renderer here is out of scope permanently, not "for now".
 *
 * ## What exists
 *
 * The F3 debug overlay and the frame loop it measures; a skinned character loaded from a
 * single GLB with its whole clip set; a kinematic WASD controller with turn-to-face; and a
 * third-person follow camera under pointer lock.
 *
 * Phase 0 adds the performance spine: the three-bucket scene registry that every visual
 * element must declare itself to, a capped material registry, the merged-static /
 * `InstancedMesh` / `BatchedMesh` world builders, a hand-rolled arcade vehicle with no
 * physics engine behind it, and a scripted benchmark that produces a report against the
 * budgets in ENGINE.md. See `packages/engine/README.md`.
 *
 * Since Phase 0: the city is real. `./stream/` fetches, decodes off the main thread, builds
 * and evicts baked glTF tiles against the ring policy, and `createRuntime` streams the
 * nine-tile Mission bake. `./render/solar.js` puts the sun where San Francisco's wall clock
 * says it is, and `./render/sun.js` drives sky colour, fog and the one shadow caster from
 * it. `./ui/chat.js` carries `/gamemode`, `/build` and `/time`.
 *
 * ## Not built yet
 *
 * No physics engine. `./world/blockers.js` pushes the car and the character out of building
 * footprints and `Runtime.groundHeightAt` puts them on the terrain, but there is no solver
 * behind either — nothing else in the world collides with anything. No imposters for ring 2,
 * no weather, no multiplayer.
 * The editor is deliberately absent from here: ESLint forbids importing `@upstart/editor`,
 * and the seams this package offers instead are {@link Runtime.onBuilderChange},
 * {@link Runtime.onFrame}, {@link Runtime.setEditorMaterialStats} and
 * {@link RuntimeOptions.commands}, all wired up by the client shell.
 * See docs/ARCHITECTURE.md § Deferred.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@upstart/engine',
  role: 'UpstartEngine — the browser runtime layer over Three.js',
  contractVersion: CONTRACT_VERSION,
});

export { BUDGETS, FRAME_RATE_FLOOR_HZ, FRAME_TIME_BUDGET_MS } from './debug/budgets.js';
export { formatAgainstBudget, isOverBudget } from './debug/budgets.js';
export type { Budget } from './debug/budgets.js';

export { FrameTimer } from './debug/frame-timer.js';

export { PING_AMBER_MS, PING_RED_MS, createDebugOverlay, formatPing } from './debug/overlay.js';
export type { DebugOverlay, DebugOverlayOptions, SceneDebugStats } from './debug/overlay.js';

export { createRuntime } from './runtime/runtime.js';
export type {
  PlayerMode,
  Runtime,
  RuntimeOptions,
  SharedVehicles,
  VehicleNetPort,
} from './runtime/runtime.js';
export type { InviteLink } from './ui/invite-card.js';
export type { PauseEntry } from './ui/pause-menu.js';
export type { Company } from './runtime/company.js';
export { createNameTags } from './net/name-tags.js';
export type { NameTags } from './net/name-tags.js';
export { icon } from './ui/icons.js';
export { BRIDGE, INK, inkVeil, PAPER, paperVeil, PARK } from './ui/paper.js';

export {
  MAX_VISIBLE_REMOTE_PLAYERS,
  createRemotePlayers,
  remoteAvatarCost,
  remotesCommand,
} from './net/remote-players.js';
export type {
  RemoteAvatarCost,
  RemotePlayers,
  RemotePlayersOptions,
  RosterEntry,
} from './net/remote-players.js';

export { createRemoteVehicles, remoteCarCost } from './net/remote-vehicles.js';
export type {
  RemoteCarCost,
  RemoteSeatAnchors,
  RemoteVehiclePose,
  RemoteVehicles,
  RemoteVehiclesOptions,
  SeatWorldPose,
  VehicleSeats,
} from './net/remote-vehicles.js';

export { createChat, dispatchChatLine, parseChatLine, runChatLine } from './ui/chat.js';
export type {
  Chat,
  ChatCommand,
  ChatEntry,
  ChatOptions,
  ChatReply,
  ChatTone,
  SayHandler,
} from './ui/chat.js';

export {
  CREATIVE_SPEED_SCALE,
  GAME_MODE_RULES,
  createGameModeState,
  gameModeCommand,
  parseGameMode,
} from './gameplay/gamemode.js';
export type {
  GameMode,
  GameModeRules,
  GameModeState,
  GameModeTarget,
} from './gameplay/gamemode.js';

export {
  createSavedPlaces,
  placeOf,
  SAVED_PLACES_KEY,
  withSavedPins,
} from './gameplay/saved-places.js';
export { readPlaceText, type SaidPlace } from './gameplay/place-text.js';
export type { SavedPlace, SavedPlaces, SavedStorage } from './gameplay/saved-places.js';
export { createPlaceFinder, searchPlaces, suggestPlaces } from './world/place-search.js';
export type { PlaceAnswer, PlaceFinder, PlaceFinderHost, PlaceHit } from './world/place-search.js';
export { createAddressBook, frontOf, loadAddressBook } from './world/sf-addresses.js';
export type { AddressAnswer, AddressBook, StreetSpot } from './world/sf-addresses.js';

export { createKeyboard } from './input/keyboard.js';
export type { InputEdges, Keyboard, MoveIntent } from './input/keyboard.js';

export { browserPads, createGamepad } from './input/gamepad.js';
export type { GamepadInput, PadContext, PadFrame } from './input/gamepad.js';
export { createControllerSettings } from './input/controller-settings.js';
export type { ControllerSettings, VibrationStrength } from './input/controller-settings.js';

export { createFollowCamera } from './camera/follow-camera.js';
export type { FollowCamera, FollowCameraOptions } from './camera/follow-camera.js';

export {
  CLIP_ALIASES,
  DRUNK_CLIPS,
  OPTIONAL_CLIPS,
  REQUIRED_CLIPS,
  canonicalClipName,
  isKnownClip,
  isRequiredClip,
} from './character/clips.js';
export type { ClipName, OptionalClip, RequiredClip } from './character/clips.js';

export {
  BONE_PREFIX,
  CORE_BONES,
  LOADED_BONE_PREFIX,
  assertRig,
  inspectRig,
} from './character/rig.js';
export type { RigReport } from './character/rig.js';

export { CHARACTER_HEIGHT_M, loadCharacter, loadClipSet } from './character/loader.js';
export type { LoadCharacterOptions, LoadedCharacter } from './character/loader.js';

export {
  AVATAR_CHARACTER_URLS,
  AVATAR_DISPLAY_NAMES,
  applyAppearance,
  appearanceKey,
  collectMaterialSlots,
  isUntinted,
} from './character/appearance.js';

export { dressCharacter } from './character/dresser.js';
export type { DressOptions, DressedCharacter, Expression } from './character/dresser.js';
export { PRINT_ASPECT, printAreaAt } from './character/clothes-layout.js';
export type { PrintSpot } from './character/clothes-layout.js';
export {
  DEFAULT_LOOK,
  LOOK_PRESETS,
  appearanceFromLook,
  lookFromAppearance,
  parseCharacterLook,
  randomLook,
  strangerLook,
} from './character/look.js';
export type { CharacterLook, LookPreset, PictureSource, PrintLayer } from './character/look.js';

export {
  figureOf,
  picturesIn,
  readStoredIdentity,
  showCharacterSelect,
} from './ui/character-select.js';
export { createCharacterStage } from './ui/character-stage.js';
export type { CharacterStage } from './ui/character-stage.js';
export { skylineLight } from './ui/menu-backdrop.js';
export { openPictureStore } from './ui/picture-store.js';
export type { PictureStore } from './ui/picture-store.js';
export type { CharacterSelectOptions, Figure, PlayerIdentity } from './ui/character-select.js';

export { createMediaPanel } from './ui/media-consent.js';
export type { MediaPanel } from './ui/media-consent.js';

export {
  EXPRESSION_TUNING,
  createFaceTracker,
  createIdleFace,
  mapBlendshapes,
  smoothExpression,
} from './face/index.js';
export type { BlendshapeScores, FaceTracker, FaceTrackerStats } from './face/index.js';

export { desiredPeers } from './voice/mesh.js';
export type { PeerCandidate } from './voice/mesh.js';
export { createVoiceChat } from './voice/voice-chat.js';
export type { VoiceChat, VoiceChatOptions, VoiceChatStats } from './voice/voice-chat.js';

export { AUTHORED_SPEED_MPS, createAnimator } from './character/animator.js';
export type { Animator, PlayOptions } from './character/animator.js';

export { createCombat } from './character/combat.js';
export type { Combat, CombatStep, SwingClip, SwingDurations } from './character/combat.js';

export { DOUBLE_TAP_S, createFlight } from './character/flight.js';
export type { Flight, FlightStep } from './character/flight.js';

export {
  FLIGHT_SPEED_MPS,
  RUN_SPEED_MPS,
  SPRINT_SPEED_MPS,
  WALK_SPEED_MPS,
  createCharacterController,
} from './character/controller.js';
export type { CharacterController } from './character/controller.js';

export { INVENTORY_SLOTS, createInventory } from './gameplay/inventory.js';
export type { Inventory, ItemKind } from './gameplay/inventory.js';

export {
  PICKUP_RADIUS_M,
  PUNCH_REACH_M,
  activeTrashField,
  createTrashField,
} from './gameplay/trash.js';
export type {
  PunchOutcome,
  TrashField,
  TrashFieldOptions,
  TrashRemotePort,
} from './gameplay/trash.js';

export { PUNCH_ARC_COS, nearestInArc, withinPunchArc } from './gameplay/melee.js';
export type { MeleeSpot, MeleeTarget } from './gameplay/melee.js';

export { WORLD_PICKUP_REQUEST_RATE_PER_S, createWorldSync } from './gameplay/world-sync.js';
export type { WorldEventSource, WorldSyncOptions } from './gameplay/world-sync.js';

export { createHud } from './hud/hud.js';
export type { Hud, HudState } from './hud/hud.js';

// ---------------------------------------------------------------------------
// Phase 0 — the performance spine
// ---------------------------------------------------------------------------

export {
  approachAlpha,
  clamp,
  damp,
  inverseLerpClamped,
  lerp,
  moveToward,
  signum,
  wrapAngle,
} from './core/math.js';

export { PHASE0_WORLD_SEED, createRng } from './core/rng.js';
export type { Rng } from './core/rng.js';

export { GEOMETRY_CATEGORIES, SceneBudget, triangleCount } from './render/scene-budget.js';
export type {
  CategorisedElement,
  CategoryTotals,
  GeometryCategory,
  SceneAuditFinding,
  SceneBudgetTotals,
} from './render/scene-budget.js';

export {
  MATERIAL_KEYS,
  MAX_UNIQUE_MATERIALS,
  PALETTE,
  createMaterialRegistry,
} from './render/materials.js';
export type { MaterialKey, MaterialRegistry } from './render/materials.js';

export { createManagedRenderer } from './render/renderer.js';
export type { ManagedRenderer, RendererOptions, RendererResolution } from './render/renderer.js';

export { createSky } from './render/sun.js';
export type { Sky, SkyOptions } from './render/sun.js';

// The drawn sky. `createSky` builds all three itself once it is given a material registry;
// they are exported for the bench, which measures them one at a time.
export { sunDirection } from './render/sky-state.js';
export type { SkyState } from './render/sky-state.js';
export { createSkyDome } from './render/sky-dome.js';
export type { SkyDome, SkyDomeOptions } from './render/sky-dome.js';
export { createCelestial } from './render/celestial.js';
export type { Celestial, CelestialOptions } from './render/celestial.js';
export { createClouds } from './render/clouds.js';
export type { Clouds, CloudsOptions } from './render/clouds.js';

export {
  equationOfTimeMinutes,
  hourAngleRad,
  isNight,
  solarDeclinationRad,
  solarPosition,
} from './render/solar.js';
export type { SolarPosition } from './render/solar.js';

export { createOrbitCamera } from './camera/orbit-camera.js';
export type { OrbitCamera, OrbitCameraOptions } from './camera/orbit-camera.js';

export { createChaseCamera } from './camera/chase-camera.js';
export type { ChaseCamera, ChaseCameraOptions, ChaseTarget } from './camera/chase-camera.js';

export { TERRAIN_ROAD_PERIOD, cellCentreM, createTerrain, isRoadCell } from './world/terrain.js';
export type { Terrain, TerrainOptions } from './world/terrain.js';

export { createBuildings } from './world/buildings.js';
export type { Buildings, BuildingsOptions } from './world/buildings.js';

export { createProps, createStreetLampGeometry } from './world/props.js';
export type { Props, PropsOptions } from './world/props.js';

export { createLandmarks } from './world/landmarks.js';
export type { Landmarks, LandmarksOptions } from './world/landmarks.js';

export {
  DEFAULT_VEHICLE_TUNING,
  NEUTRAL_INPUT,
  PARKED_INPUT,
  bodyTilt,
  createVehicleState,
  integrateSpeed,
  longitudinalForceN,
  resolveDriveInput,
  speedKph,
  steerLimitAtSpeed,
  stepVehicle,
  updateSteerAngle,
  yawRateRadPerS,
} from './vehicle/vehicle-math.js';
export type {
  BodyTilt,
  VehicleInput,
  VehicleState,
  VehicleTuning,
} from './vehicle/vehicle-math.js';

export { createCarMesh } from './vehicle/car-mesh.js';
export type { CarMesh } from './vehicle/car-mesh.js';

export { createDriveInput, driveInputFromAxes } from './vehicle/drive-input.js';
export type { DriveInput } from './vehicle/drive-input.js';

export { DRIVER_SEAT_OFFSET, PASSENGER_SEAT_OFFSET, createVehicle } from './vehicle/vehicle.js';
export type { Vehicle, VehicleOptions } from './vehicle/vehicle.js';

export {
  fpsFromMs,
  formatBytes,
  maxOf,
  meanOf,
  median,
  minOf,
  percentile,
  summariseFrames,
} from './bench/metrics.js';
export type { FrameSample, FrameSummary, HeapSummary, RangeSummary } from './bench/metrics.js';

export {
  BENCHMARK_ROUTE,
  BENCHMARK_ROUTE_DURATION_S,
  routeAxesAt,
  routeSegmentAt,
} from './bench/route.js';
export type { RouteSegment } from './bench/route.js';

export { buildReport, evaluateBudgets, formatReportText } from './bench/report.js';
export type { BenchmarkEnvironment, BenchmarkReport, BudgetVerdict } from './bench/report.js';

export { BENCH_GLOBAL_KEY, createBenchmark } from './bench/benchmark.js';
export type { Benchmark, BenchmarkOptions, BenchmarkPhase } from './bench/benchmark.js';

export {
  BENCHMARK_CSS_HEIGHT,
  BENCHMARK_CSS_WIDTH,
  BENCHMARK_PIXEL_RATIO,
  PHASE0_SPAWN,
  createPhase0Runtime,
} from './bench/phase0-runtime.js';
export type { Phase0Options, Phase0Runtime } from './bench/phase0-runtime.js';

export {
  RING_RADII_M,
  createTileResidency,
  ringForDistance,
  tileLoadPriority,
} from './stream/tile-residency.js';
export type {
  TilePriorityInput,
  TileResidency,
  TileResidencyCounts,
  TileResidencyEntry,
  TileResidencyState,
} from './stream/tile-residency.js';

export { TileSourceError, createHttpTileSource } from './stream/tile-source.js';
export type { HttpTileSourceOptions, TileSource } from './stream/tile-source.js';

export { TILE_BUCKETS, TileDecodeError, decodeTileGeometry } from './stream/tile-decode.js';
export type {
  TileBucket,
  TileColorAttribute,
  TileGeometryPayload,
  TileMeshPart,
} from './stream/tile-decode.js';

export { createTileDecoder } from './stream/tile-decoder.js';
export type { TileDecodeMode, TileDecoder, TileDecoderOptions } from './stream/tile-decoder.js';

export {
  INSTANCE_PLACEMENT_FLOATS,
  TileInstanceError,
  readInstancePlacements,
  relativeToOrigin,
} from './stream/tile-instances.js';

export { STREET_TREE_MODEL_ID, createTileModelLibrary } from './stream/tile-models.js';
export type { TileModelLibrary } from './stream/tile-models.js';
export { createContentModels } from './stream/content-models.js';
export type { ContentModels, ContentModelsOptions } from './stream/content-models.js';
export { createDeltaLayer, foldDeltas } from './stream/delta-layer.js';
export type { DeltaLayer, DeltaLayerOptions, PlacedFeature } from './stream/delta-layer.js';
export {
  createStreetProps,
  LOCKED_BIKE_MODEL_ID,
  TRASH_CAN_MODEL_ID,
} from './gameplay/street-props.js';
export type { StreetProps, StreetPunchOutcome } from './gameplay/street-props.js';
export { createDoorChime } from './gameplay/ambience.js';
export type { Chime } from './gameplay/ambience.js';
export { BIKE_TUNING, createBike } from './vehicle/bike.js';
export type { Bike } from './vehicle/bike.js';

export { buildTileMeshes } from './stream/tile-mesh.js';
export type { BuildTileMeshesOptions, TileMeshes, TilePropSet } from './stream/tile-mesh.js';

export { TileSceneError, buildTileScene, tileSceneOrigin } from './stream/tile-scene.js';
export type { BuildTileSceneOptions, TileScene, TileSceneCost } from './stream/tile-scene.js';

export { createTileLoader, pickLod } from './stream/tile-loader.js';
export type {
  ResidentTile,
  TileLoader,
  TileLoaderOptions,
  TileLoaderStats,
  TileViewpoint,
} from './stream/tile-loader.js';

export { GOD_INTENT_STILL, createGodCamera } from './camera/god-camera.js';
export type { GodCamera, GodCameraOptions, GodIntent } from './camera/god-camera.js';

export { builderCommand, createBuilderState, parseBuilderToggle } from './gameplay/builder.js';
export type { BuilderListener, BuilderState } from './gameplay/builder.js';

export {
  clockMinutesToUtcMs,
  createTimeOfDayState,
  formatClockMinutes,
  parseClockMinutes,
  timeCommand,
  utcMsToClockMinutes,
} from './gameplay/time-of-day.js';
export type {
  TimeCommandOptions,
  TimeOfDayListener,
  TimeOfDayState,
} from './gameplay/time-of-day.js';

export { helpCommand } from './gameplay/help.js';
export type { HelpCommandOptions } from './gameplay/help.js';

export { SUMMON_DISTANCE_M, summonCarCommand, summonSpot } from './gameplay/summon-car.js';
export type { SummonCarCommandOptions, SummonSpot } from './gameplay/summon-car.js';

export { createWallet } from './gameplay/wallet.js';
export { MODE_NAMES, showMainMenu } from './ui/main-menu.js';
export type {
  GameMode as SessionMode,
  CareerProgress,
  LoadProgress,
  MainMenu,
  MainMenuOptions,
  MenuChoice,
  MenuProgress,
  StoryProgress,
} from './ui/main-menu.js';
export { standardMenuSettings } from './ui/menu-view.js';
export { voiceMenuRows } from './ui/voice-menu.js';
export { chaseMenuRows } from './ui/chase-menu.js';
export { createVoiceSettings } from './audio/voice-settings.js';
export { voiceLineUrl } from './audio/voice-lines.js';
export { CUE_BANK } from './audio/cue-bank.js';
export { useOriginalCity } from './world/sf-preview.js';
export { useOwnChaseMusic } from './audio/chase-music.js';
export { warmSfPreview } from './world/sf-files.js';
export { pictureLook } from './ui/picture-look.js';
export type { PictureLook, PictureLookName } from './ui/picture-look.js';
export { pictureQuality } from './ui/picture-quality.js';
export type { PictureQuality, PictureQualityMode } from './ui/picture-quality.js';
export { createAdaptiveQuality } from './render/adaptive-quality.js';
export type { AdaptiveQuality } from './render/adaptive-quality.js';
export type { MenuSetting, MenuSettings } from './ui/menu-view.js';
export { createMenuHaptics } from './ui/menu-haptics.js';
export type { MenuHaptics } from './ui/menu-haptics.js';
export { createAccessibilityState } from './ui/accessibility.js';
export type { AccessibilityState } from './ui/accessibility.js';
export { chaptersFinished, defaultStoryStorage, loadStorySave } from './gameplay/story-save.js';
export type { StorySave } from './gameplay/story-save.js';
export { CHAPTERS } from './gameplay/story-script.js';
export { createTileSurfaceProbe } from './gameplay/trash-site.js';

export { createSettingsPanel } from './ui/settings.js';
export type { SettingsPanel, SettingsPanelOptions } from './ui/settings.js';

export { createCareerLayer } from './career/career-layer.js';
export type { CompassMark } from './hud/compass-strip.js';
export type { WorldLayerFactory } from './runtime/world-layer.js';
export { createHomeLayer } from './home/home-layer.js';
export { HOME_SPAWN } from './home/site.js';
export { deviceProfile } from './render/device-profile.js';
export type { Start } from './district/arrival.js';
export type { CareerLayerOptions } from './career/career-layer.js';
export type {
  CareerCard,
  CareerDirector,
  CareerDoor,
  CareerPage,
  CareerPerson,
  CareerTarget,
  CompaniesOptions,
  CourierDrop,
  CourierJob,
  DaySlot,
  OfficeState,
  PhoneAction,
  PhoneApp,
  PhonePage,
  PhoneRow,
  ActionLook,
  PageFact,
  PhoneRowLook,
  PhoneTalk,
  PhoneJob,
  JobStamp,
  ReviewCard,
  ReviewJob,
  StartupOffer,
  SupportJob,
  SupportTicket,
  WorkFeedback,
  WorkJob,
  WorkKind,
  WorkResult,
} from './career/contract.js';

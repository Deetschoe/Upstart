import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * **GrandEngine** — GrandFun's browser runtime layer, built on top of Three.js.
 *
 * GrandEngine is *not* a renderer. Three.js owns the WebGL context, the render loop
 * primitives, materials, geometry and the scene graph. GrandEngine is the layer above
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
 * ## Not built yet
 *
 * No city — `pipeline/` has no OSM ingest, so the ground is generated rather than baked.
 * `./stream/tile-source.js` defines the loading contract the pipeline will satisfy, but
 * nothing decodes glTF yet: no LOD switching, no imposters, no physics, no weather.
 * See docs/ARCHITECTURE.md § Deferred.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/engine',
  role: 'GrandEngine — the browser runtime layer over Three.js',
  contractVersion: CONTRACT_VERSION,
});

export { BUDGETS, FRAME_RATE_FLOOR_HZ, FRAME_TIME_BUDGET_MS } from './debug/budgets.js';
export { formatAgainstBudget, isOverBudget } from './debug/budgets.js';
export type { Budget } from './debug/budgets.js';

export { FrameTimer } from './debug/frame-timer.js';

export { createDebugOverlay } from './debug/overlay.js';
export type { DebugOverlay, DebugOverlayOptions, SceneDebugStats } from './debug/overlay.js';

export { createRuntime } from './runtime/runtime.js';
export type { PlayerMode, Runtime, RuntimeOptions } from './runtime/runtime.js';

export { createChat, parseChatLine, runChatLine } from './ui/chat.js';
export type { Chat, ChatCommand, ChatEntry, ChatOptions, ChatReply, ChatTone } from './ui/chat.js';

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

export { createKeyboard } from './input/keyboard.js';
export type { InputEdges, Keyboard, MoveIntent } from './input/keyboard.js';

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

export { PICKUP_RADIUS_M, PUNCH_REACH_M, createTrashField } from './gameplay/trash.js';
export type { PunchOutcome, TrashField, TrashFieldOptions } from './gameplay/trash.js';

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

export { createVehicle } from './vehicle/vehicle.js';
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

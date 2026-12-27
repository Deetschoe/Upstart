import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * The in-browser city editor.
 *
 * Editor mode is how 49 square miles get art-directed by one person, and later how the
 * community contributes. Its acceptance criterion is the re-bake test: edit twenty
 * buildings, regenerate the base from scratch, and confirm all twenty edits re-apply.
 * That is only possible because edits are stored as `EditDelta`s against stable
 * `SourceFeatureId`s — see `@grandfun/shared/delta`.
 *
 * ## The one rule
 *
 * Nothing here may touch the scene directly. Every editing feature — the gizmo, the model
 * palette, the material inspector, script binding — is expressed as a {@link Command} and
 * executed through {@link createCommandStack}. Retrofitting undo onto direct mutation is
 * the known way this package fails, so the stack was the first thing written in it rather
 * than the last.
 *
 * The single deliberate exception is {@link createScriptRegistry}, which drives generated
 * object scripts against the render scene directly. A script that nudges a sign every frame
 * would otherwise push sixty undo entries a second, which is not an edit history — see
 * "Scripts" below.
 *
 * ## The parts
 *
 * - **Stack** — {@link Command} is the one shape an edit takes: `apply`/`revert` locally,
 *   `toDeltas` for the log, `inverse` for the append-only reversal. The three are not the
 *   same thing. {@link CommandStack.markPublished} is the boundary undo will not cross.
 * - **Session** — {@link createEditSession} stamps `deltaId`/`author`/`ts`/`baseBakeRevision`.
 * - **Scene** — {@link createEditorSceneModel} is the scene port plus a headless
 *   implementation that is the reference semantics the render layer has to match.
 * - **Picking and selection** — {@link createEditorPicker} resolves a click on a merged
 *   mesh, an `InstancedMesh` or a `BatchedMesh` down to a stable `SourceFeatureId`;
 *   {@link createEditorSelection} holds the set and {@link createSelectionHighlight} tints it.
 * - **Gizmo** — {@link createGizmoDrag} turns a pointer ray into a snapped transform and,
 *   on release, a {@link createMoveCommand}.
 * - **Models** — {@link createModelSource} lists the `content/models/` drop folder,
 *   {@link createModelImporter} loads GLB natively and lazily imports three's FBX and OBJ
 *   loaders, and {@link normaliseImportedModel} fixes up units and oversized textures.
 * - **Materials** — {@link createEditorMaterialRegistry} is a *separate* budget from the
 *   engine's twenty-key registry, because imported art must not be able to spend the
 *   city's materials. {@link createMaterialInspector} edits one slot's opacity and base map.
 * - **Scripts** — {@link createScriptSourceClient} posts a prompt to the dev-server proxy
 *   and gets JavaScript back; {@link createScriptRegistry} compiles and runs it.
 * - **Textures** — {@link createTextureSourceClient} posts a description, and an optional
 *   reference photograph, to the same kind of proxy and gets back the URL of an image the
 *   dev server wrote into `content/models/generated/`. Unlike a script, the *result* is a
 *   file in the repository; what is local-only is the assignment, which rides on
 *   `createSetPropertyCommand` and therefore never becomes a delta.
 * - **Persistence** — {@link publishStackDeltas} groups the stack's deltas by tile and
 *   appends them to `content/deltas/<tileId>.json` through the dev server.
 *
 * ## What is never written
 *
 * Generated script source is **local-only**: it lives in `localStorage` and is never
 * serialised into an `EditDelta`. That constraint is the entire basis on which executable
 * object scripts were allowed at all — see `docs/ARCHITECTURE.md § The authoring loop`.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/editor',
  role: 'City editor — command stack, picking, gizmo, model import, materials, scripts',
  contractVersion: CONTRACT_VERSION,
});

// ---------------------------------------------------------------------------
// The command stack — everything else routes through here
// ---------------------------------------------------------------------------

export type { Command, CommandKind } from './command.js';
export { COMMAND_KINDS } from './command.js';

export type {
  AddCommandOptions,
  DeleteCommandOptions,
  DeleteRestoreOptions,
  DuplicateCommandOptions,
  MoveCommandOptions,
  ReplaceCommandOptions,
  SetHeightCommandOptions,
  SetPropertyCommandOptions,
  SetSelectionCommandOptions,
} from './commands.js';
export {
  createAddCommand,
  createCompositeCommand,
  createDeleteCommand,
  createDuplicateCommand,
  createMoveCommand,
  createReplaceCommand,
  createSetHeightCommand,
  createSetPropertyCommand,
  createSetSelectionCommand,
} from './commands.js';

export type {
  EditablePropertyValue,
  EditorObjectState,
  EditorScene,
  EditorSceneModel,
} from './scene.js';
export { createEditorSceneModel } from './scene.js';

export type { EditSession, EditSessionOptions } from './session.js';
export { createEditSession, randomSessionId } from './session.js';

export type { CommandStack, CommandStackEntry, CommandStackOptions } from './stack.js';
export { MAX_UNDO_DEPTH, createCommandStack } from './stack.js';

export type { EditorKeyEvent, EditorShortcut, EditorShortcutHandler } from './keys.js';
export type { EditorShortcutOptions } from './keys.js';
export { EDITOR_SHORTCUT_LABELS, createEditorShortcuts, matchEditorShortcut } from './keys.js';

export {
  freezeVec3,
  normaliseOptionalTransform,
  normaliseQuaternion,
  normaliseTransform,
  transformsEqual,
} from './transform.js';

// ---------------------------------------------------------------------------
// Picking and selection
// ---------------------------------------------------------------------------

export type {
  EditorPick,
  EditorPickResolver,
  EditorPicker,
  EditorPickerOptions,
  PickRect,
  PickSource,
  PickedTile,
  PointerPosition,
  ViewportSize,
} from './picking.js';
export {
  BOX_SELECT_MIN_PX,
  NO_INSTANCE_INDEX,
  PICK_SOURCES,
  createEditorPicker,
  isBoxDrag,
  pickRectFromDrag,
} from './picking.js';

export type {
  DuplicateSource,
  EditorSelection,
  SelectionDeleteOptions,
  SelectionDuplicateOptions,
  SelectionEntry,
  SelectionMode,
  SelectionModifiers,
} from './selection.js';
export {
  DUPLICATE_OFFSET_M,
  SELECTION_MODES,
  boxSelectionMode,
  clickSelectionMode,
  createDeleteSelectionCommand,
  createDuplicateSelectionCommand,
  createEditorSelection,
} from './selection.js';

export type { SelectionHighlight, SelectionHighlightOptions, TintFactor } from './highlight.js';
export { SELECTION_TINT, createSelectionHighlight } from './highlight.js';

// ---------------------------------------------------------------------------
// The transform gizmo
// ---------------------------------------------------------------------------

export type {
  DragRay,
  GizmoAxis,
  GizmoDrag,
  GizmoDragOptions,
  GizmoDragResult,
  GizmoHandle,
  GizmoHandleKind,
  GizmoSnapOptions,
  GridSnapStepM,
  RotateHandle,
  TranslatePlaneHandle,
} from './gizmo.js';
export {
  DEFAULT_SCALE_STEP,
  DEFAULT_TRANSLATE_STEP_M,
  DEFAULT_YAW_STEP_DEG,
  GIZMO_AXES,
  GIZMO_HANDLE_KINDS,
  GRID_SNAP_STEPS_M,
  createGizmoDrag,
  intersectAxisPlane,
  isGizmoAxis,
  isGizmoHandle,
  nextGridSnapStepM,
  snapScalar,
  snapYawRad,
  yawFromQuaternion,
  yawQuaternion,
} from './gizmo.js';

/**
 * The *interactive* gizmo, as distinct from `./gizmo.js` above.
 *
 * The two are not rivals and neither is redundant. `./gizmo.js` is the arithmetic three
 * does not do for us — ray/plane intersection for dropping a model where the camera is
 * looking, snapping, yaw extraction. `./transform-controls.js` wraps three's
 * `TransformControls` addon: the visible, draggable handles, and the only path to *scale*.
 *
 * `createTransformGizmo` is async solely so the addon's `import()` stays lazy, which is
 * what lets it exist inside an 8 MB budget at all.
 */
export type {
  TransformCommit,
  TransformGizmo,
  TransformGizmoOptions,
  TransformMode,
  TransformSnapOptions,
} from './transform-controls.js';
export {
  MIN_SCALE,
  TRANSFORM_MODES,
  createTransformGizmo,
  isTransformMode,
  readObjectTransform,
  withUsableScale,
  writeObjectTransform,
  yawStepRad,
} from './transform-controls.js';

// ---------------------------------------------------------------------------
// The model drop folder, and importing from it
// ---------------------------------------------------------------------------

export type {
  DropFolderListing,
  DropFolderModel,
  ModelCatalogue,
  ModelCatalogueEntry,
  ModelCatalogueFolder,
  ModelFormat,
  ModelSource,
  ModelSourceFetch,
  ModelSourceOptions,
  ModelSourceResponse,
  TextureReferenceResolution,
} from './model-source.js';
export {
  MODEL_DROP_ROUTES,
  MODEL_FORMATS,
  basenameOf,
  buildModelCatalogue,
  createModelSource,
  dropFolderModelId,
  findCatalogueEntry,
  folderOf,
  isDropFolderListing,
  isDropFolderModel,
  isModelFormat,
  modelFileUrl,
  resolveDropFolderReference,
  resolveTextureReferences,
  truncationNotice,
  unresolvedTextureReferences,
} from './model-source.js';

export type {
  BudgetBreach,
  ImportCost,
  ImportedMaterialLedger,
  ImportedModel,
  ModelBounds,
  ModelImporter,
  ModelLoadRequest,
  ModelLoaderPort,
  NormaliseOptions,
  NormaliseResult,
  TextureResizer,
} from './model-import.js';
export {
  EDITOR_IMPORT_BUDGET,
  EMPTY_IMPORT_COST,
  MODEL_LOADER_MODULES,
  PLAUSIBLE_MODEL_SIZE_M,
  createCanvasTextureResizer,
  createImportedMaterialLedger,
  createLazyModelLoaderPort,
  createModelImporter,
  declaredUnitScale,
  describeImportCost,
  disposeModel,
  importBudgetBreaches,
  measureBounds,
  measureImportCost,
  normaliseImportedModel,
} from './model-import.js';

// ---------------------------------------------------------------------------
// Materials — a budget of their own, outside the engine's twenty keys
// ---------------------------------------------------------------------------

export type {
  MaterialApplyResult,
  MaterialPropertyKind,
  MaterialPropertyRef,
  MaterialSlot,
  MaterialSlotId,
  MaterialSlotMap,
  ParsedMaterialSlotId,
  ResolvedMaterialSlot,
} from './material-slots.js';
export {
  MATERIAL_MAP_KEY_PREFIX,
  MATERIAL_OPACITY_KEY_PREFIX,
  OPACITY_EPSILON,
  applyMapToMaterial,
  applyOpacityToMaterial,
  assignSlotMaterial,
  baseColorMapOf,
  clampOpacity,
  diffMaterialSlots,
  enumerateMaterialSlots,
  materialMapKey,
  materialOpacityKey,
  materialSlotId,
  materialSlotsEqual,
  parseMaterialPropertyKey,
  parseMaterialSlotId,
  rememberAuthoredBlendState,
  resolveMaterialSlot,
  syncMeshShadowForTransparency,
  textureSizePx,
} from './material-slots.js';

export type {
  ApplySlotSpecResult,
  EditorMaterialRegistry,
  EditorMaterialRegistryOptions,
  EditorMaterialSpec,
  EditorMaterialStats,
  EditorTextureLoader,
  MaterialOverride,
  RestoreOverridesResult,
} from './editor-materials.js';
export {
  MAX_EDITOR_MATERIALS,
  MAX_EDITOR_TEXTURES,
  MAX_EDITOR_TEXTURE_BYTES,
  MAX_EDITOR_TEXTURE_SIZE_PX,
  EditorMaterialBudgetError,
  EditorTextureRejectedError,
  applySlotSpec,
  collectMaterialOverrides,
  createEditorMaterialRegistry,
  restoreMaterialOverrides,
} from './editor-materials.js';

// ---------------------------------------------------------------------------
// Prompt-generated object scripts — local-only, never serialised into a delta
// ---------------------------------------------------------------------------

export type {
  GeneratedScript,
  ScriptFetch,
  ScriptGenerationErrorKind,
  ScriptGenerationRequest,
  ScriptSourceClient,
  ScriptSourceClientOptions,
} from './script-source.js';
export {
  SCRIPT_ENDPOINT,
  SCRIPT_GENERATION_ERROR_KINDS,
  SCRIPT_SYSTEM_PROMPT,
  ScriptGenerationError,
  createScriptSourceClient,
  extractMessageText,
  stripCodeFence,
} from './script-source.js';

// ---------------------------------------------------------------------------
// Prompt-generated textures — the image lands in the drop folder, not in a delta
// ---------------------------------------------------------------------------

export type {
  GeneratedTexture,
  ReferenceBlob,
  TextureFetch,
  TextureGenerationErrorKind,
  TextureGenerationRequest,
  TextureSourceClient,
  TextureSourceClientOptions,
} from './texture-source.js';
export {
  MAX_TEXTURE_REFERENCE_BYTES,
  TEXTURE_ENDPOINT,
  TEXTURE_GENERATION_ERROR_KINDS,
  TEXTURE_REFERENCE_INSTRUCTION,
  TEXTURE_REFERENCE_TYPES,
  TEXTURE_STYLE_PREAMBLE,
  TextureGenerationError,
  base64FromBytes,
  buildTexturePrompt,
  createTextureSourceClient,
  describeReferenceProblem,
  isSupportedReferenceType,
  parseGeneratedTexture,
  referenceDataUrl,
  textureErrorForStatus,
} from './texture-source.js';

// Local-only material memory — the skin survives a reload, the delta log never sees it.
export type {
  MaterialOverrideStore,
  MaterialOverrideStoreOptions,
  MaterialStorage,
  PersistedMaterials,
} from './material-storage.js';
export {
  MATERIAL_STORAGE_KEY,
  createMaterialOverrideStore,
  isMaterialOverride,
  isPersistedMaterials,
  loadPersistedMaterials,
  savePersistedMaterials,
} from './material-storage.js';

export type {
  CompiledScript,
  PersistedScript,
  RecordedScriptLine,
  RecordingScriptHost,
  ScriptApi,
  ScriptBinding,
  ScriptChangeListener,
  ScriptHost,
  ScriptRegistry,
  ScriptRegistryOptions,
  ScriptStatus,
  ScriptStorage,
  ScriptTickReport,
} from './script-binding.js';
export {
  MAX_CONSECUTIVE_BUDGET_OVERRUNS,
  MAX_CONSECUTIVE_SCRIPT_ERRORS,
  MAX_SCRIPT_DELTA_SECONDS,
  MAX_SCRIPT_SOURCE_CHARS,
  SCRIPT_API_REFERENCE,
  SCRIPT_FRAME_BUDGET_MS,
  SCRIPT_PROMPT_PROPERTY_KEY,
  SCRIPT_STATUSES,
  SCRIPT_STORAGE_KEY,
  SHADOWED_GLOBALS,
  compileScript,
  createRecordingScriptHost,
  createScriptRegistry,
  isPersistedScript,
  loadPersistedScripts,
  restoreScripts,
  savePersistedScripts,
} from './script-binding.js';

// ---------------------------------------------------------------------------
// Persistence — append-only deltas written into the repo by the dev server
// ---------------------------------------------------------------------------

export type {
  AppliedTileDeltas,
  ApplyTileDeltasOptions,
  DeltaPersistenceErrorOptions,
  DeltaTransportOptions,
  FeatureTileLookup,
  GroupDeltasOptions,
  LoadedTileDeltas,
  PublishStackOptions,
  SaveTileDeltasOptions,
  SavedTileDeltas,
} from './persist.js';
export {
  DELTA_API_ROUTE,
  DeltaPersistenceError,
  DeltaTileResolutionError,
  applyDeltaLog,
  deltasAgainstStaleBake,
  groupDeltasByTile,
  loadAndApplyTileDeltas,
  loadTileDeltas,
  publishStackDeltas,
  saveTileDeltas,
} from './persist.js';

// ---------------------------------------------------------------------------
// The live scene, and the overlay that drives it
// ---------------------------------------------------------------------------

export type { RenderEditorScene, RenderEditorSceneOptions } from './render-scene.js';
export { createRenderEditorScene } from './render-scene.js';

export type { BuilderOverlay, BuilderOverlayOptions } from './overlay.js';
export { createBuilderOverlay } from './overlay.js';

// ---------------------------------------------------------------------------
// The builder overlay's panels
// ---------------------------------------------------------------------------

export type {
  ModelPalette,
  ModelPaletteOptions,
  PaletteFilter,
  PaletteGroup,
  PaletteRow,
} from './ui/palette.js';
export {
  buildPaletteGroups,
  createModelPalette,
  describePaletteRow,
  formatBytes,
  paletteStatusLines,
} from './ui/palette.js';

export type {
  InspectorTarget,
  MaterialInspector,
  MaterialInspectorHandlers,
  MaterialInspectorOptions,
  MaterialSlotRow,
  TextureGenerationIntent,
  TextureTargetOption,
} from './ui/inspector.js';
export {
  ALL_SLOTS_TARGET,
  OPACITY_SLIDER_MAX,
  createMaterialInspector,
  defaultTextureName,
  diffMaterialSlotRows,
  formatOpacityPercent,
  formatTransformReadout,
  materialSlotRowsEqual,
  opacityFromSlider,
  sliderFromOpacity,
  textureOptionLabel,
  textureTargetOptions,
  toMaterialSlotRow,
  toMaterialSlotRows,
  yawDegreesOf,
} from './ui/inspector.js';

export type {
  ScriptPanel,
  ScriptPanelBinding,
  ScriptPanelCallbacks,
  ScriptPanelOptions,
  ScriptPanelState,
  ScriptPanelTone,
  ScriptPanelView,
} from './ui/script-panel.js';
export { SCRIPT_PANEL_TONES, createScriptPanel, scriptPanelView } from './ui/script-panel.js';

/**
 * "What is this thing I just clicked on, and who says so."
 *
 * Read-only, and pure up to the DOM: {@link inspectSelection} is a function from selection
 * entries to records, which is why a future assistant integration has a surface to read
 * rather than strings assembled inside a callback.
 */
export type {
  DatasetRecord,
  FeatureFactSource,
  FeatureFacts,
  FeatureInsightSource,
  FeatureInspectionDeps,
  FeatureInspector,
  FeatureInspectorOptions,
  FeatureRecord,
  HeightSource,
  InspectorRow,
  TileProvenanceSource,
} from './ui/feature-inspector.js';
export {
  HEIGHT_SOURCES,
  HEIGHT_SOURCE_LABELS,
  UNKNOWN_VALUE,
  createFeatureInspector,
  formatFeatureRecord,
  inspectFeature,
  inspectSelection,
  isHeightSource,
  summariseSelection,
} from './ui/feature-inspector.js';

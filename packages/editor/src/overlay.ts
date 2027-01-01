/**
 * The builder overlay: the one object `/build` turns on.
 *
 * Everything else in this package is a part with no opinion about when it runs. This file
 * is where they meet: the picker turns a click into a `SourceFeatureId`, the selection
 * holds the set, the gizmo turns a drag into a pose, the panels turn a pose into an edit,
 * and every one of those edits goes through the command stack. It exists so that the
 * client shell's wiring is four lines — construct, `setActive`, `update`, `dispose` — and
 * so that the knowledge of *which part talks to which* lives in the package that owns the
 * parts rather than in the shell that owns neither.
 *
 * ## Why the shell cannot do this itself
 *
 * ESLint allows `import 'three'` in `packages/engine` and `packages/editor` and nowhere
 * else. The glue below reads `Object3D` parents and constructs a `PerspectiveCamera`-shaped
 * picker, so it has to live on this side of that line. What the shell keeps is the part
 * that needs neither: a lazy `import('@upstart/editor')` on the first `/build`, which is
 * also what keeps the editor out of the download of a player who never types it.
 *
 * ## The resolver is composed, not borrowed
 *
 * `TileLoader` resolves a click on baked city geometry. It knows nothing about the objects
 * the editor itself placed, and a picker built on it alone would let you drop a model and
 * then never select it again. So the resolver here answers from the authored index first
 * and delegates to the city second — see {@link BuilderOverlayOptions.resolver}.
 *
 * ## What bypasses the stack, and why
 *
 * Two things, both of them previews: a gizmo drag writes the pose straight into the scene
 * on every pointer move, and an opacity slider writes the material on every step. Both
 * push exactly one command when the gesture *ends*, carrying the value the gesture
 * started at. Pushing per-frame would make one drag sixty undo entries deep, which is not
 * an edit history. The third is {@link ScriptRegistry.update}, for the same reason at
 * frame rate — a script that nudges a sign is not editing the city.
 */

import { Object3D, type PerspectiveCamera } from 'three';
import type {
  AuthorId,
  LocalTransform,
  ModelId,
  SourceFeatureId,
  TileId,
  Vec3,
} from '@upstart/shared';
import { TILE_SIZE_M, tileCoordFromLocal, tileIdFromCoord } from '@upstart/shared';

import type { Command } from './command.js';
import {
  createAddCommand,
  createCompositeCommand,
  createMoveCommand,
  createSetPropertyCommand,
} from './commands.js';
import { createEditSession, randomSessionId } from './session.js';
import { type CommandStack, createCommandStack } from './stack.js';
import { createEditorShortcuts } from './keys.js';
import {
  type EditorPick,
  type EditorPickResolver,
  type EditorPicker,
  type PickedTile,
  type PointerPosition,
  type ViewportSize,
  NO_INSTANCE_INDEX,
  createEditorPicker,
  isBoxDrag,
  pickRectFromDrag,
} from './picking.js';
import {
  type EditorSelection,
  type SelectionEntry,
  boxSelectionMode,
  clickSelectionMode,
  createDeleteSelectionCommand,
  createDuplicateSelectionCommand,
  createEditorSelection,
} from './selection.js';
import { type SelectionHighlight, createSelectionHighlight } from './highlight.js';
import {
  type DragRay,
  type GizmoDrag,
  type GizmoHandle,
  createGizmoDrag,
  intersectAxisPlane,
} from './gizmo.js';
import {
  type ModelCatalogue,
  type ModelCatalogueEntry,
  type ModelSource,
  createModelSource,
  modelFileUrl,
} from './model-source.js';
import {
  type ModelImporter,
  createLazyModelLoaderPort,
  createModelImporter,
  disposeModel,
} from './model-import.js';
import {
  type EditorMaterialRegistry,
  applySlotSpec,
  collectMaterialOverrides,
  createEditorMaterialRegistry,
} from './editor-materials.js';
import { type MaterialOverrideStore, createMaterialOverrideStore } from './material-storage.js';
import {
  type MaterialSlot,
  type MaterialSlotId,
  baseColorMapOf,
  enumerateMaterialSlots,
  materialMapKey,
  materialOpacityKey,
  resolveMaterialSlot,
} from './material-slots.js';
import { type ScriptSourceClient, createScriptSourceClient } from './script-source.js';
import {
  type TextureSourceClient,
  createTextureSourceClient,
  referenceDataUrl,
} from './texture-source.js';
import {
  type ScriptRegistry,
  type ScriptStorage,
  SCRIPT_PROMPT_PROPERTY_KEY,
  createScriptRegistry,
  restoreScripts,
} from './script-binding.js';
import { publishStackDeltas } from './persist.js';
import {
  TRANSFORM_MODES,
  type TransformGizmo,
  type TransformMode,
  createTransformGizmo,
} from './transform-controls.js';
import { type RenderEditorScene, createRenderEditorScene } from './render-scene.js';
import { createModelPalette, type ModelPalette } from './ui/palette.js';
import {
  createMaterialInspector,
  defaultTextureName,
  type MaterialInspector,
  type TextureGenerationIntent,
} from './ui/inspector.js';
import { createScriptPanel, type ScriptPanel } from './ui/script-panel.js';
import {
  createFeatureInspector,
  inspectSelection,
  type FeatureInspectionDeps,
  type FeatureInspector,
  type TileProvenanceSource,
} from './ui/feature-inspector.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** The pose a freshly placed model gets before anything has been dragged. */
const UNROTATED: LocalTransform['rotation'] = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });
const UNSCALED: Vec3 = Object.freeze({ x: 1, y: 1, z: 1 });
const GROUND_ANCHOR: Vec3 = Object.freeze({ x: 0, y: 0, z: 0 });

/**
 * How far in front of the camera a model lands when the view centre hits nothing.
 *
 * 12 m is a little past the overhead camera's closest zoom: on screen at any tilt, and not
 * inside the camera at any of them.
 */
const FALLBACK_PLACEMENT_DISTANCE_M = 12;

/**
 * Beyond this the ground-plane hit is discarded in favour of the fallback.
 *
 * A camera aimed a degree above the horizon meets `y = 0` a kilometre away, which is off
 * the block being built and usually outside the resident ring — the model would be placed
 * somewhere the user cannot see and did not mean. 200 m is one SF block, which is the
 * area this editor was built to work on.
 */
const MAX_PLACEMENT_DISTANCE_M = 200;

/** Held to drag the selection across the ground plane. Blender's key, for the same gesture. */
const TRANSLATE_MODIFIER_CODE = 'KeyG';
/** Held to yaw the selection about its own origin. */
const ROTATE_MODIFIER_CODE = 'KeyR';
/** Toggles grid snapping, mid-drag included. */
const SNAP_TOGGLE_CODE = 'KeyX';
/**
 * Cycles the handle gizmo through move → yaw → scale.
 *
 * Not `S`, which Blender uses and which everyone reaches for first: builder mode pans the
 * camera on WASD, so `S` is already "back". `G` and `R` are likewise spoken for as the
 * hold-to-drag modifiers below, and `T`, `E`, `F` and `Q` all mean something to the character
 * runtime. `C` is free — it was the flight descend key until the overhead camera took flight
 * away — and "cycle" is what the key actually does.
 *
 * `R` and `X` above are also the runtime's turn-and-remove pair for placed buildings, and the
 * overlap is safe rather than lucky: builder mode feeds the character a still intent, so no
 * gameplay edge fires while this overlay has the camera. They are the same two verbs either
 * way, which is the reason not to move them apart.
 */
const GIZMO_MODE_CODE = 'KeyC';

/** What the status line calls each mode. "Yaw", not "rotate": there is only the one axis. */
const TRANSFORM_MODE_LABELS: Readonly<Record<TransformMode, string>> = Object.freeze({
  translate: 'move',
  rotate: 'yaw',
  scale: 'scale',
});

/** Wraps, and restarts at `translate` for a mode the list does not contain. */
function nextTransformMode(mode: TransformMode): TransformMode {
  const index = TRANSFORM_MODES.indexOf(mode);
  return TRANSFORM_MODES[(index + 1) % TRANSFORM_MODES.length] ?? TRANSFORM_MODES[0];
}

const TRANSLATE_HANDLE: GizmoHandle = Object.freeze({ kind: 'translate-plane', normal: 'y' });
const ROTATE_HANDLE: GizmoHandle = Object.freeze({ kind: 'rotate' });

/**
 * One hint bar, because builder mode has one state.
 *
 * There were two, for as long as the camera took pointer lock to look with: the mouse
 * belonged either to the camera or to the editor, and a single list that named both sets of
 * keys read as a contradiction — `Shift` documented as add-to-selection on the same line as
 * `Shift` descends. The overhead camera never takes the lock, so the cursor is the editor's
 * for the whole of builder mode and every line here is true whenever it is read.
 *
 * The camera's own three gestures are on the HUD's prompt line rather than here, so this bar
 * is only ever the tools.
 */
const HINT_LINES: readonly string[] = Object.freeze([
  'click select · shift add · alt remove · drag a box',
  'drag the handles · C: move/yaw/scale · X: grid snap',
  'hold G drag: move · hold R drag: yaw',
  'Del: delete · Ctrl/Cmd+D: duplicate · Ctrl/Cmd+Z: undo',
]);

const DOCK_CLASS = 'gf-builder';

/**
 * The panels each position themselves in the top-right corner, because each was written
 * without knowing the others exist. The dock overrides that with `position: static` and
 * stacks them in one column instead; everything else they style — background, border,
 * type — is theirs and survives.
 */
const DOCK_CSS = `
.${DOCK_CLASS}, .${DOCK_CLASS}__hints {
  /* Every gesture here is a drag — sliders, the palette, a handle — and a drag that begins
     on selectable text selects it, so the panel fills with browser blue behind the control
     being used. Inputs opt back in below. The prefix is for Safari. */
  -webkit-user-select: none; user-select: none;
}
.${DOCK_CLASS} input[type="text"], .${DOCK_CLASS} input[type="search"], .${DOCK_CLASS} textarea {
  -webkit-user-select: text; user-select: text;
}
.${DOCK_CLASS} {
  position: fixed; top: 8px; right: 8px; bottom: 8px; width: 312px; z-index: 2147483646;
  display: flex; flex-direction: column; gap: 8px; overflow-y: auto;
  font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
}
.${DOCK_CLASS}[hidden] { display: none; }
.${DOCK_CLASS} > * { position: static !important; top: auto !important; right: auto !important;
  left: auto !important; bottom: auto !important; width: 100% !important;
  max-height: 42vh !important; box-sizing: border-box; flex: 0 0 auto; }
.${DOCK_CLASS}__hints {
  position: fixed; left: 8px; bottom: 8px; z-index: 2147483646; padding: 6px 8px;
  background: rgba(10, 14, 20, 0.82); color: #7d8899; border-radius: 4px;
  border: 1px solid rgba(143, 188, 187, 0.25); white-space: pre-line;
  font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; pointer-events: none;
}
.${DOCK_CLASS}__hints[hidden] { display: none; }
/* A phone has no keys to be told of, and its thumb needs a side of the glass. */
[data-touch] .${DOCK_CLASS} { width: min(312px, 46vw); }
[data-touch] .${DOCK_CLASS}__hints { display: none; }
.${DOCK_CLASS}__status { color: #a3be8c; }
.${DOCK_CLASS}__status[data-tone="error"] { color: #d9707a; }
`;

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface BuilderOverlayOptions {
  /** Pointer events are read from here, and its CSS size is the picker's viewport. */
  readonly canvas: HTMLCanvasElement;
  readonly camera: PerspectiveCamera;
  /** Raycast root, and the parent editor-authored objects are added to. The scene. */
  readonly root: Object3D;
  /**
   * The city's feature resolver — `TileLoader` satisfies it structurally.
   *
   * `null` is legitimate: with no tiles streaming there is nothing baked to pick, and the
   * overlay still edits everything it placed itself.
   */
  readonly resolver: EditorPickResolver | null;
  readonly author: AuthorId;
  /**
   * The bake revision every delta this session writes is authored against.
   *
   * Defaults to `1`. The real number belongs to the tile manifest, and the day the
   * manifest carries one this is where the shell passes it in: a delta stamped against the
   * wrong revision is what `deltasAgainstStaleBake` exists to catch, and it cannot catch
   * anything if every session claims the same number.
   */
  readonly baseBakeRevision?: number;
  /** Defaults to `document.body`. */
  readonly mount?: HTMLElement;
  /** Injected so a host with its own document can supply one. Defaults to `mount`'s. */
  readonly document?: Document;
  /**
   * Where generated scripts survive a reload. Defaults to `localStorage` when there is
   * one. Script source is local-only and never reaches a delta — see the package doc.
   */
  /**
   * Where the "who says so" panel gets its licence records.
   *
   * Separate from {@link BuilderOverlayOptions.resolver} because they are different
   * questions asked of the same object: the resolver answers *which feature is this*, and
   * this answers *what dataset did the tile it lives in come from, under what licence*.
   * `TileLoader` happens to answer both, but the overlay should not have to know that, and
   * a host with no city can supply one and not the other.
   */
  readonly provenance?: TileProvenanceSource | null;
  readonly storage?: ScriptStorage | null;
  /** Where a script's `say`, and the overlay's own notices, go. Defaults to the hint bar. */
  readonly say?: (line: string) => void;
}

export interface BuilderOverlay {
  /** The docked panel column. Already mounted; exposed for tests and for teardown. */
  readonly element: HTMLElement;
  readonly stack: CommandStack;
  readonly scene: RenderEditorScene;
  readonly scripts: ScriptRegistry;
  readonly materials: EditorMaterialRegistry;
  readonly selection: EditorSelection;
  readonly active: boolean;
  /** Show the panels and start listening. Idempotent. */
  setActive(active: boolean): void;
  /** Once per frame, from the runtime's frame loop, in seconds. */
  update(deltaSeconds: number): void;
  /** Write every applied delta into `content/deltas/`. Resolves with a line to show. */
  save(): Promise<string>;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function normalisedDirection(direction: Vec3): Vec3 | null {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (!Number.isFinite(length) || length === 0) {
    return null;
  }
  return { x: direction.x / length, y: direction.y / length, z: direction.z / length };
}

function alongRay(ray: DragRay, distanceM: number): Vec3 {
  const unit = normalisedDirection(ray.direction);
  if (unit === null) {
    return ray.origin;
  }
  return {
    x: ray.origin.x + unit.x * distanceM,
    y: ray.origin.y + unit.y * distanceM,
    z: ray.origin.z + unit.z * distanceM,
  };
}

function distanceBetween(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** For the generator's status line. Whole KB: the file size, not a measurement. */
function formatKilobytes(bytes: number): string {
  return `${String(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

function tileAt(position: Vec3): TileId {
  return tileIdFromCoord(tileCoordFromLocal(position, TILE_SIZE_M));
}

/** A keystroke aimed at a text field is not a shortcut, whatever it spells. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (target === null || !(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true
  );
}

// ---------------------------------------------------------------------------
// The overlay
// ---------------------------------------------------------------------------

export function createBuilderOverlay(options: BuilderOverlayOptions): BuilderOverlay {
  const { canvas, camera, root, author } = options;
  const mount = options.mount ?? document.body;
  const doc = options.document ?? mount.ownerDocument;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;

  // -------------------------------------------------------------------------
  // Chrome
  // -------------------------------------------------------------------------

  const style = doc.createElement('style');
  style.textContent = DOCK_CSS;
  const dock = doc.createElement('div');
  dock.className = DOCK_CLASS;
  dock.hidden = true;
  const hints = doc.createElement('div');
  hints.className = `${DOCK_CLASS}__hints`;
  hints.hidden = true;
  const hintText = doc.createElement('div');
  hintText.textContent = HINT_LINES.join('\n');
  const statusLine = doc.createElement('div');
  statusLine.className = `${DOCK_CLASS}__status`;
  hints.append(hintText, statusLine);
  mount.append(style, dock, hints);

  function report(line: string, tone: 'ok' | 'error' = 'ok'): void {
    statusLine.textContent = line;
    statusLine.dataset['tone'] = tone;
    options.say?.(line);
  }

  // -------------------------------------------------------------------------
  // State the parts share
  // -------------------------------------------------------------------------

  /** Every model the palette has loaded, cloned per placement. */
  const prototypes = new Map<ModelId, Object3D>();
  /** What the editor itself placed, and what a delete or a duplicate needs to know. */
  const authored = new Map<SourceFeatureId, ModelId>();
  /** `Object3D` → authored feature, rebuilt whenever the stack changes. */
  const authoredObjects = new Map<Object3D, SourceFeatureId>();
  /** Which document each feature's deltas belong in. Filled by picks and placements. */
  const tileByFeature = new Map<SourceFeatureId, TileId>();
  /**
   * Every texture the inspector's pickers offer.
   *
   * The drop folder's listing, plus anything generated since the palette last loaded. Held
   * here rather than re-fetched because a generated texture has to be reusable on the next
   * building immediately, and a catalogue reload is a round trip over a folder with ninety
   * files in it.
   */
  let textureUrls: readonly string[] = [];

  const materials = createEditorMaterialRegistry();
  /**
   * Which skin belongs to which feature, across a reload.
   *
   * Local-only, and not a delta: see `material-storage.ts` for why the schema has no
   * `setMaterial` op and what that costs. Shares the `localStorage` the scripts use.
   */
  const materialMemory: MaterialOverrideStore = createMaterialOverrideStore({
    storage,
    onDiagnostic: (message) => {
      report(message, 'error');
    },
  });
  /**
   * How far each feature has got through its stored skin.
   *
   * `restoring` exists to stop a race that would eat the skin: a pick starts the replay and
   * then, in the same tick, `afterSelectionChange` re-collects the feature's materials to
   * keep the store honest about undo. Collecting mid-replay reads back an empty set and
   * writes it, forgetting exactly what was about to be restored — so a feature is only
   * collected once it is `ready`.
   */
  const materialState = new Map<SourceFeatureId, 'restoring' | 'ready'>();
  const session = createEditSession({
    sessionId: randomSessionId(),
    author,
    baseBakeRevision: options.baseBakeRevision ?? 1,
  });

  const scene = createRenderEditorScene({
    root,
    materials,
    instantiate: (modelId) => prototypes.get(modelId)?.clone(true) ?? null,
    say: (featureId, line) => {
      report(`${featureId}: ${line}`);
    },
    onDiagnostic: (message) => {
      report(message, 'error');
    },
  });

  const stack = createCommandStack({
    scene,
    session,
    onChange: () => {
      reindexAuthored();
      refreshInspector();
    },
  });

  const selection = createEditorSelection();
  const highlight: SelectionHighlight = createSelectionHighlight();

  /**
   * Where three's `TransformControls` puts its arrows.
   *
   * A child of `root` because the helper has to be in the rendered graph to be drawn, and
   * `root` is the graph. That does put it in front of the picker's raycast — but
   * `EditorPicker.pickAt` walks the hit list until something *resolves* to a feature, and an
   * arrow resolves to nothing, so a click through a handle still finds the building behind
   * it. Named so it is identifiable in the three inspector rather than an anonymous node.
   */
  const gizmoRoot = new Object3D();
  gizmoRoot.name = 'upstart-editor-gizmo';
  root.add(gizmoRoot);

  let handles: TransformGizmo | null = null;
  /** In flight while the addon downloads; see {@link createTransformGizmo}. */
  let handlesPending: Promise<TransformGizmo> | null = null;
  /**
   * Which feature the handles are currently posing.
   *
   * Latched rather than re-read from `selection.primary` on commit: a drag can outlive the
   * selection that started it — a script, an eviction, an undo — and committing the pose to
   * whatever happens to be selected *now* would move the wrong building.
   */
  let handleTarget: SourceFeatureId | null = null;

  /**
   * The authored index in front, the city behind.
   *
   * Walking parents rather than matching the hit object directly, because a pick on an
   * imported model lands on one of its meshes and the feature is the root above it.
   */
  const resolver: EditorPickResolver = {
    featureAt(object: Object3D, batchId: number): SourceFeatureId | null {
      let node: Object3D | null = object;
      while (node !== null) {
        const featureId = authoredObjects.get(node);
        if (featureId !== undefined) {
          return featureId;
        }
        node = node.parent;
      }
      return options.resolver?.featureAt(object, batchId) ?? null;
    },
    tileOf(object: Object3D): PickedTile | null {
      let node: Object3D | null = object;
      while (node !== null) {
        const featureId = authoredObjects.get(node);
        if (featureId !== undefined) {
          const tileId = tileByFeature.get(featureId);
          return tileId === undefined ? null : { tileId };
        }
        node = node.parent;
      }
      return options.resolver?.tileOf(object) ?? null;
    },
  };

  const picker: EditorPicker = createEditorPicker({ camera, root, resolver });

  function reindexAuthored(): void {
    authoredObjects.clear();
    for (const featureId of authored.keys()) {
      const object = scene.objectOf(featureId);
      if (object !== null) {
        authoredObjects.set(object, featureId);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Selection plumbing
  // -------------------------------------------------------------------------

  function subtreeOfPrimary(): Object3D | null {
    const primary = selection.primary;
    return primary === null ? null : scene.subtreeOf(primary.featureId);
  }

  /**
   * Write the feature's current material state into the local memory.
   *
   * Called after every edit that can change a material, including an undo — the store holds
   * whole slot states rather than a diff, so re-collecting is the entire update.
   */
  function syncMaterialMemory(featureId: SourceFeatureId): void {
    if (materialState.get(featureId) === 'restoring') {
      return;
    }
    const subtree = scene.subtreeOf(featureId);
    if (subtree === null) {
      return;
    }
    materialState.set(featureId, 'ready');
    materialMemory.remember(featureId, collectMaterialOverrides(subtree, materials));
  }

  /**
   * Put a feature's stored skin back on, once, the moment the scene can resolve it.
   *
   * A baked building only becomes addressable when it is picked — that is when
   * `scene.register` learns its (mesh, instance) address — so this is the earliest a
   * reloaded skin can go back on, and it is why a generated facade returns on selection
   * rather than on load.
   */
  async function ensureMaterialsRestored(featureId: SourceFeatureId): Promise<void> {
    if (materialState.has(featureId)) {
      return;
    }
    const subtree = scene.subtreeOf(featureId);
    if (subtree === null) {
      return;
    }
    materialState.set(featureId, 'restoring');
    try {
      const result = await materialMemory.restore(featureId, subtree, materials);
      if (result !== null && result.applied > 0 && selection.primary?.featureId === featureId) {
        refreshInspector();
      }
    } finally {
      materialState.set(featureId, 'ready');
    }
  }

  function slotsOfPrimary(): readonly MaterialSlot[] {
    const subtree = subtreeOfPrimary();
    return subtree === null ? [] : enumerateMaterialSlots(subtree);
  }

  function refreshInspector(): void {
    const primary = selection.primary;
    if (primary === null) {
      inspector.setTarget(null);
      return;
    }
    inspector.setTarget({
      label: primary.featureId,
      transform: scene.getTransform(primary.featureId),
      slots: slotsOfPrimary(),
    });
  }

  function refreshScriptPanel(): void {
    const primary = selection.primary;
    const featureId = primary === null ? null : primary.featureId;
    scriptPanel.setSelection(featureId);
    if (featureId === null) {
      scriptPanel.setBinding(null);
      return;
    }
    const binding = scripts.get(featureId);
    scriptPanel.setBinding(
      binding === null
        ? null
        : { status: binding.status, error: binding.error, lastFrameMs: binding.lastFrameMs },
    );
    if (binding !== null) {
      scriptPanel.setPrompt(binding.prompt ?? '');
      scriptPanel.setSource(binding.source);
    }
  }

  function applySelection(
    picks: readonly EditorPick[],
    mode: 'click' | 'box',
    event: MouseEvent,
  ): void {
    const entries: SelectionEntry[] = picks.map((pick) => {
      tileByFeature.set(pick.featureId, pick.tileId);
      const entry: SelectionEntry = {
        featureId: pick.featureId,
        tileId: pick.tileId,
        object: pick.object,
        source: pick.source,
        index: pick.index,
      };
      // Registering on pick is what lets an edit reach a baked instance at all: the
      // address is (mesh, instance id), and this is the only moment it is in hand.
      scene.register(entry);
      void ensureMaterialsRestored(pick.featureId);
      return entry;
    });

    const modifiers = { shift: event.shiftKey, alt: event.altKey };
    const selectionMode =
      mode === 'click' ? clickSelectionMode(modifiers) : boxSelectionMode(modifiers);
    if (!selection.apply(entries, selectionMode)) {
      return;
    }
    afterSelectionChange();
  }

  function afterSelectionChange(): void {
    // An undo is a keystroke, not a call site: re-collecting here is what keeps the local
    // memory from outliving an edit that has been taken back.
    for (const featureId of selection.featureIds) {
      if (materialState.get(featureId) === 'ready') {
        syncMaterialMemory(featureId);
      }
    }
    highlight.set(selection.entries);
    scene.setSelection(selection.featureIds);
    refreshInspector();
    refreshScriptPanel();
    // Pure, and cheap: a function from entries to records. Recomputed rather than cached
    // because a tile can evict and reload under a live selection, which changes the answer.
    features.setRecords(inspectSelection(selection.entries, inspectionDeps));
    syncHandles();
    if (highlight.unsupported > 0) {
      report(`${String(highlight.unsupported)} selected feature(s) cannot be tinted (merged mesh)`);
    }
  }

  // -------------------------------------------------------------------------
  // The handle gizmo
  // -------------------------------------------------------------------------

  /**
   * Draw the handles on the primary selection, or take them away.
   *
   * Multi-select poses the primary only, which is the same thing the hold-G drag does. A
   * gizmo that moved a whole set would need a shared pivot and a policy for what rotating
   * about it does to the others, and that is a bigger decision than "the editor should have
   * a scale handle" — which is the gap this closes.
   */
  function syncHandles(): void {
    if (handles === null) {
      return;
    }
    // `active` is re-read rather than assumed: the addon can land after builder mode has
    // already been closed again, and the arrows must not appear over the game.
    const primary = active ? selection.primary : null;
    if (primary === null) {
      handleTarget = null;
      handles.detach();
      return;
    }
    handleTarget = primary.featureId;
    handles.attach(scene.getTransform(primary.featureId));
  }

  async function loadHandles(): Promise<TransformGizmo> {
    const gizmo = await createTransformGizmo({
      camera,
      domElement: canvas,
      overlay: gizmoRoot,
      snap: { enabled: snapEnabled },
      // Straight into the scene, no command — the same rule the hold-G drag follows, and for
      // the same reason: one gesture is one undo entry.
      onPreview: (transform) => {
        if (handleTarget !== null) {
          scene.setTransform(handleTarget, transform);
        }
      },
      onCommit: (result) => {
        const target = handleTarget;
        if (target === null || !result.changed) {
          return;
        }
        // The pose is already where `to` says; executing the command is what puts `from` on
        // the undo stack. `MoveDelta.transform` is a whole `LocalTransform`, so a scale made
        // here survives `/save` without any change to the delta schema.
        stack.execute(createMoveCommand({ target, from: result.from, to: result.to }));
        refreshInspector();
      },
    });
    handles = gizmo;
    syncHandles();
    return gizmo;
  }

  // -------------------------------------------------------------------------
  // Panels
  // -------------------------------------------------------------------------

  const source: ModelSource = createModelSource({ fetch: (url) => globalThis.fetch(url) });
  const importer: ModelImporter = createModelImporter(createLazyModelLoaderPort());

  const palette: ModelPalette = createModelPalette({
    source,
    onPick: (entry) => {
      void place(entry);
    },
  });

  const inspector: MaterialInspector = createMaterialInspector({
    document: doc,
    mount: dock,
    handlers: {
      onOpacityPreview: (slotId, opacity) => {
        const subtree = subtreeOfPrimary();
        if (subtree !== null) {
          applySlotSpec(subtree, slotId, { opacity }, materials);
        }
      },
      onOpacityCommit: (slotId, from, to) => {
        const primary = selection.primary;
        if (primary === null) {
          return;
        }
        stack.execute(
          createSetPropertyCommand({
            target: primary.featureId,
            key: materialOpacityKey(slotId),
            from,
            to,
          }),
        );
        syncMaterialMemory(primary.featureId);
      },
      onTextureSelected: (slotId, url) => {
        void assignTexture(slotId, url);
      },
      onGenerateTexture: (intent) => {
        void generateTexture(intent);
      },
    },
  });

  const textureClient: TextureSourceClient = createTextureSourceClient({
    fetch: (url, init) => globalThis.fetch(url, init),
  });

  const scriptClient: ScriptSourceClient = createScriptSourceClient({
    fetch: (url, init) => globalThis.fetch(url, init),
  });

  const scripts: ScriptRegistry = createScriptRegistry({
    host: scene,
    ...(storage === null ? {} : { storage }),
    onDiagnostic: (message) => {
      report(message, 'error');
    },
  });
  scripts.onChange((featureId) => {
    if (selection.primary?.featureId === featureId) {
      refreshScriptPanel();
    }
  });

  const scriptPanel: ScriptPanel = createScriptPanel({
    document: doc,
    onGenerate: (prompt) => {
      scriptPanel.setBusy(true);
      scriptClient
        .generate({ prompt })
        .then((generated) => {
          scriptPanel.setSource(generated.source);
        })
        .catch((error: unknown) => {
          scriptPanel.setError(error instanceof Error ? error.message : String(error));
        })
        .finally(() => {
          scriptPanel.setBusy(false);
        });
    },
    onAttach: (scriptSource, prompt, featureId) => {
      const binding = scripts.attach(
        featureId,
        scriptSource,
        prompt.length === 0 ? undefined : prompt,
      );
      // The prompt is the inert, shareable half and goes on the record; the code does not,
      // and this is the only place that distinction is enforced at the call site.
      if (prompt.length > 0) {
        stack.execute(
          createSetPropertyCommand({
            target: featureId,
            key: SCRIPT_PROMPT_PROPERTY_KEY,
            from: null,
            to: prompt,
          }),
        );
      }
      scriptPanel.setBinding({
        status: binding.status,
        error: binding.error,
        lastFrameMs: binding.lastFrameMs,
      });
    },
    onDetach: (featureId) => {
      scripts.detach(featureId);
      scriptPanel.setBinding(null);
    },
  });

  const inspectionDeps: FeatureInspectionDeps =
    options.provenance == null ? {} : { provenance: options.provenance };

  const features: FeatureInspector = createFeatureInspector({ mount: dock });

  // Order is deliberate: what you are about to place, what you have selected, what it is
  // made of, and what it can do. The read-only panel sits between the two editable ones
  // because it is the one you consult mid-gesture.
  dock.append(palette.element, features.element, inspector.element, scriptPanel.element);

  // -------------------------------------------------------------------------
  // Placing a model
  // -------------------------------------------------------------------------

  function viewport(): ViewportSize {
    const rect = canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }

  function pointerOf(event: MouseEvent): PointerPosition {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  /** Where the centre of the view meets the world: a surface, the ground, or 12 m out. */
  function placementPoint(): Vec3 {
    const size = viewport();
    const centre: PointerPosition = { x: size.width / 2, y: size.height / 2 };
    const hit = picker.pickAt(centre, size);
    if (hit !== null) {
      return hit.point;
    }
    const ray = picker.rayAt(centre, size);
    if (ray === null) {
      return GROUND_ANCHOR;
    }
    const ground = intersectAxisPlane(ray, GROUND_ANCHOR, 'y');
    if (ground !== null && distanceBetween(ground, ray.origin) <= MAX_PLACEMENT_DISTANCE_M) {
      return ground;
    }
    return alongRay(ray, FALLBACK_PLACEMENT_DISTANCE_M);
  }

  async function place(entry: ModelCatalogueEntry): Promise<void> {
    try {
      if (!prototypes.has(entry.modelId)) {
        const model = await importer.load({
          format: entry.format,
          url: entry.url,
          materialLibraryUrl: entry.materialLibraryUrl,
        });
        if (model.overBudget) {
          const over = model.breaches
            .map((breach) => `${breach.measure} ${String(breach.value)}/${String(breach.limit)}`)
            .join('; ');
          report(`${entry.model.name} is over the import budget: ${over}`, 'error');
        }
        for (const warning of model.warnings) {
          report(`${entry.model.name}: ${warning}`);
        }
        prototypes.set(entry.modelId, model.object);
      }

      const position = placementPoint();
      const featureId = session.nextFeatureId();
      const transform: LocalTransform = {
        position,
        rotation: UNROTATED,
        scale: UNSCALED,
      };
      authored.set(featureId, entry.modelId);
      tileByFeature.set(featureId, tileAt(position));
      stack.execute(createAddCommand({ featureId, modelId: entry.modelId, transform }));

      const object = scene.objectOf(featureId);
      if (object !== null) {
        selection.apply(
          [
            {
              featureId,
              tileId: tileAt(position),
              object,
              source: 'object',
              index: NO_INSTANCE_INDEX,
            },
          ],
          'replace',
        );
        afterSelectionChange();
      }
      report(`Placed ${entry.model.name}`);
    } catch (error) {
      report(error instanceof Error ? error.message : String(error), 'error');
    }
  }

  async function assignTexture(slotId: MaterialSlotId, url: string | null): Promise<void> {
    const primary = selection.primary;
    const subtree = subtreeOfPrimary();
    if (primary === null || subtree === null) {
      return;
    }
    const slot = resolveMaterialSlot(subtree, slotId);
    const currentMap = slot === null ? null : baseColorMapOf(slot.material);
    // `null` for a texture the registry did not load — a baked map has no URL to undo to,
    // and the honest previous value for "it came out of the bake" is "no override".
    const previousUrl = currentMap === null ? null : materials.textureUrl(currentMap);
    try {
      // Pre-loaded here rather than inside the command, so that a 404 fails the gesture
      // instead of landing an undoable edit that renders untextured.
      if (url !== null) {
        await materials.loadTexture(url);
      }
      stack.execute(
        createSetPropertyCommand({
          target: primary.featureId,
          key: materialMapKey(slotId),
          from: previousUrl,
          to: url,
        }),
      );
      syncMaterialMemory(primary.featureId);
      refreshInspector();
    } catch (error) {
      report(error instanceof Error ? error.message : String(error), 'error');
    }
  }

  /**
   * Draw a texture for the selection and put it on, as one undoable edit.
   *
   * The composite is the point. A facade model exported from Blender arrives with anywhere
   * between one and a dozen material slots, and "generate a brick texture for this building"
   * means all of them; without the composite, undoing that would be a dozen presses of
   * Ctrl+Z, one per slot, in an order nobody can predict.
   *
   * Everything before {@link CommandStack.execute} can fail — a missing key, a refused
   * prompt, an image that will not decode — and none of it has touched the scene when it
   * does. That ordering is deliberate and is the same one {@link assignTexture} uses: the
   * texture is loaded into the registry *before* the command is built, so a failure leaves
   * no undo entry that renders untextured.
   */
  function rememberTextureUrl(url: string): void {
    if (textureUrls.includes(url)) {
      return;
    }
    // Newest first: the texture you just made is the one you are about to reuse.
    textureUrls = Object.freeze([url, ...textureUrls]);
    inspector.setTextureUrls(textureUrls);
  }

  async function generateTexture(intent: TextureGenerationIntent): Promise<void> {
    const primary = selection.primary;
    const subtree = subtreeOfPrimary();
    if (primary === null || subtree === null) {
      inspector.setGenerationStatus('Select a building first.', 'error');
      return;
    }

    const targets =
      intent.slotId === null
        ? enumerateMaterialSlots(subtree).map((slot) => slot.id)
        : [intent.slotId];
    if (targets.length === 0) {
      inspector.setGenerationStatus('That object has no material to texture.', 'error');
      return;
    }

    inspector.setGenerationBusy(true);
    inspector.setGenerationStatus(
      intent.reference === null ? 'Drawing…' : 'Drawing from your reference…',
    );
    try {
      const reference = intent.reference === null ? null : await referenceDataUrl(intent.reference);
      const generated = await textureClient.generate({
        description: intent.description,
        reference,
        name: defaultTextureName(intent.description),
      });
      await materials.loadTexture(generated.url);

      const commands: Command[] = [];
      for (const slotId of targets) {
        const slot = resolveMaterialSlot(subtree, slotId);
        if (slot === null) {
          continue;
        }
        const currentMap = baseColorMapOf(slot.material);
        commands.push(
          createSetPropertyCommand({
            target: primary.featureId,
            key: materialMapKey(slotId),
            from: currentMap === null ? null : materials.textureUrl(currentMap),
            to: generated.url,
          }),
        );
      }
      if (commands.length === 0) {
        inspector.setGenerationStatus('Nothing to apply it to — the slots moved.', 'error');
        return;
      }
      stack.execute(createCompositeCommand(`Generate ${generated.path}`, commands));
      syncMaterialMemory(primary.featureId);

      // Straight into every other building's picker, without waiting for a palette reload:
      // the point of writing the file into the drop folder is that the next facade can wear
      // the same brick.
      rememberTextureUrl(generated.url);
      refreshInspector();
      inspector.setGenerationStatus(
        `${generated.path} · ${formatKilobytes(generated.bytes)} · on ${String(commands.length)} slot${commands.length === 1 ? '' : 's'}`,
      );
      report(`Generated ${generated.path}`);
    } catch (error) {
      inspector.setGenerationStatus(
        error instanceof Error ? error.message : String(error),
        'error',
      );
    } finally {
      inspector.setGenerationBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // Pointer
  // -------------------------------------------------------------------------

  let active = false;
  let snapEnabled = true;
  let translateHeld = false;
  let rotateHeld = false;
  let drag: GizmoDrag | null = null;
  let dragTarget: SourceFeatureId | null = null;
  let pointerDownAt: PointerPosition | null = null;
  let catalogueLoaded = false;

  function heldHandle(): GizmoHandle | null {
    if (rotateHeld) return ROTATE_HANDLE;
    if (translateHeld) return TRANSLATE_HANDLE;
    return null;
  }

  function onPointerDown(event: PointerEvent): void {
    // A press that landed on a handle belongs to `TransformControls`. Letting it through
    // would start a second, competing drag on the same object. `hovering` rather than
    // `dragging` because this side is asked first — see {@link TransformGizmo.hovering}.
    if (!active || event.button !== 0 || handles?.hovering === true) {
      return;
    }
    const pointer = pointerOf(event);
    pointerDownAt = pointer;

    const handle = heldHandle();
    const primary = selection.primary;
    if (handle === null || primary === null) {
      return;
    }
    const ray = picker.rayAt(pointer, viewport());
    if (ray === null) {
      return;
    }
    drag = createGizmoDrag({
      handle,
      transform: scene.getTransform(primary.featureId),
      ray,
      snap: { enabled: snapEnabled },
    });
    dragTarget = primary.featureId;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent): void {
    if (!active || drag === null || dragTarget === null) {
      return;
    }
    const ray = picker.rayAt(pointerOf(event), viewport());
    if (ray === null) {
      return;
    }
    // Straight into the scene, no command. See the header: one gesture, one undo entry.
    scene.setTransform(dragTarget, drag.update(ray));
  }

  function onPointerUp(event: PointerEvent): void {
    if (!active || event.button !== 0) {
      return;
    }
    const start = pointerDownAt;
    pointerDownAt = null;

    // Releasing a handle is not a click. Without this, every gizmo drag would end by
    // re-picking whatever is under the pointer and throwing the selection away.
    if (handles?.dragging === true) {
      return;
    }

    if (drag !== null && dragTarget !== null) {
      const result = drag.commit();
      const target = dragTarget;
      drag = null;
      dragTarget = null;
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      if (result.changed) {
        // The pose is already where `to` says; the command exists for the undo, and
        // executing it is what puts `from` on the stack.
        stack.execute(createMoveCommand({ target, from: result.from, to: result.to }));
      }
      refreshInspector();
      return;
    }

    if (start === null) {
      return;
    }
    const pointer = pointerOf(event);
    const size = viewport();
    if (isBoxDrag(start, pointer)) {
      applySelection(picker.pickInRect(pickRectFromDrag(start, pointer), size), 'box', event);
      return;
    }
    const hit = picker.pickAt(pointer, size);
    applySelection(hit === null ? [] : [hit], 'click', event);
  }

  /** A second finger came down: what the first had begun was not meant for the scene. */
  function onPointerCancel(event: PointerEvent): void {
    if (drag === null) pointerDownAt = null;
    else onPointerUp(event);
  }

  function onDoubleClick(event: MouseEvent): void {
    if (!active) {
      return;
    }
    const hit = picker.pickAt(pointerOf(event), viewport());
    if (hit !== null) {
      scripts.interact(hit.featureId);
    }
  }

  // -------------------------------------------------------------------------
  // Keyboard
  // -------------------------------------------------------------------------

  const shortcuts = createEditorShortcuts({ stack, isActive: () => active });

  function executeIfAny(command: Command | null): void {
    if (command !== null) {
      stack.execute(command);
    }
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!active || isTypingTarget(event.target)) {
      return;
    }
    if (shortcuts.handleKeyDown(event)) {
      event.preventDefault();
      afterSelectionChange();
      return;
    }
    // These used to be gated on whether the camera had the mouse, because `C` also meant
    // descend and `G`/`X` sat next to flight keys. The overhead camera moves on WASD, turns on
    // the right button and zooms on the wheel, so it claims no key the editor wants and the
    // gate is gone with it — a keystroke here means the same thing for the whole of builder
    // mode, which is the overlap this pass exists to remove.
    switch (event.code) {
      case TRANSLATE_MODIFIER_CODE:
        translateHeld = true;
        return;
      case ROTATE_MODIFIER_CODE:
        rotateHeld = true;
        return;
      case SNAP_TOGGLE_CODE:
        snapEnabled = !snapEnabled;
        drag?.setSnapEnabled(snapEnabled);
        handles?.setSnapEnabled(snapEnabled);
        report(`Grid snap ${snapEnabled ? 'on' : 'off'}`);
        return;
      case GIZMO_MODE_CODE: {
        if (handles === null) {
          return;
        }
        const mode = nextTransformMode(handles.mode);
        handles.setMode(mode);
        report(`Handles: ${TRANSFORM_MODE_LABELS[mode]}`);
        return;
      }
      case 'Delete':
      case 'Backspace': {
        event.preventDefault();
        executeIfAny(
          createDeleteSelectionCommand({
            featureIds: selection.featureIds,
            restoreOf: (featureId) => {
              const modelId = authored.get(featureId);
              return modelId === undefined
                ? null
                : { modelId, transform: scene.getTransform(featureId) };
            },
          }),
        );
        selection.clear();
        afterSelectionChange();
        return;
      }
      case 'KeyD': {
        if (!event.ctrlKey && !event.metaKey) {
          return;
        }
        event.preventDefault();
        // `createDuplicateSelectionCommand` mints an id immediately after each `sourceOf`
        // that answers, so this pairs the copy with its original exactly. Reading it back
        // from the command would mean reaching into a `Command`'s deltas, which is the
        // stack's business and not this file's.
        let pendingModelId: ModelId | null = null;
        executeIfAny(
          createDuplicateSelectionCommand({
            featureIds: selection.featureIds,
            sourceOf: (featureId) => {
              const modelId = authored.get(featureId);
              pendingModelId = modelId ?? null;
              return modelId === undefined
                ? null
                : { modelId, transform: scene.getTransform(featureId) };
            },
            nextFeatureId: () => {
              const featureId = session.nextFeatureId();
              if (pendingModelId !== null) {
                authored.set(featureId, pendingModelId);
              }
              return featureId;
            },
          }),
        );
        for (const featureId of authored.keys()) {
          if (!tileByFeature.has(featureId)) {
            tileByFeature.set(featureId, tileAt(scene.getTransform(featureId).position));
          }
        }
        reindexAuthored();
        return;
      }
      default:
        return;
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.code === TRANSLATE_MODIFIER_CODE) {
      translateHeld = false;
    } else if (event.code === ROTATE_MODIFIER_CODE) {
      rotateHeld = false;
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('dblclick', onDoubleClick);
  doc.addEventListener('keydown', onKeyDown);
  doc.addEventListener('keyup', onKeyUp);

  if (storage !== null) {
    const restored = restoreScripts(scripts, storage);
    if (restored > 0) {
      report(`Restored ${String(restored)} object script(s)`);
    }
  }

  // -------------------------------------------------------------------------
  // The public face
  // -------------------------------------------------------------------------

  async function loadCatalogue(): Promise<void> {
    try {
      const catalogue: ModelCatalogue = await source.load();
      palette.setCatalogue(catalogue);
      // Union, not replacement: a texture generated a moment ago is on disk but may predate
      // this listing, and dropping it out of the pickers would look like it had been lost.
      const listed = catalogue.textures.map((path) => modelFileUrl(path));
      textureUrls = Object.freeze([...new Set([...listed, ...textureUrls])]);
      inspector.setTextureUrls(textureUrls);
      catalogueLoaded = true;
    } catch (error) {
      report(error instanceof Error ? error.message : String(error), 'error');
    }
  }

  return {
    element: dock,
    stack,
    scene,
    scripts,
    materials,
    selection,

    get active(): boolean {
      return active;
    },

    setActive(next: boolean): void {
      if (next === active) {
        return;
      }
      active = next;
      dock.hidden = !next;
      hints.hidden = !next;
      if (next) {
        if (!catalogueLoaded) {
          void loadCatalogue();
        }
        // Deferred to the first activation rather than construction: `createTransformGizmo`
        // downloads three's `TransformControls` addon, and the overlay itself is already
        // behind a lazy import. `??=` so opening and closing builder mode repeatedly during
        // that download builds one gizmo.
        handlesPending ??= loadHandles();
        void handlesPending.catch((error: unknown) => {
          handlesPending = null;
          report(error instanceof Error ? error.message : String(error), 'error');
        });
        return;
      }
      // Leaving builder mode drops the modifiers, because their key-up lands wherever the
      // player's focus went and this side would never hear it.
      translateHeld = false;
      rotateHeld = false;
      drag = null;
      dragTarget = null;
      // Detached, not merely hidden: the arrows are scene geometry, and a player who typed
      // `/build` once should not be driving around a set of them.
      handleTarget = null;
      handles?.detach();
    },

    update(deltaSeconds: number): void {
      if (!active) {
        return;
      }
      const tick = scripts.update(deltaSeconds);
      if (tick.disabled.length > 0) {
        refreshScriptPanel();
      }
    },

    async save(): Promise<string> {
      const saves = await publishStackDeltas({
        stack,
        tileOfFeature: (featureId) => tileByFeature.get(featureId) ?? null,
      });
      const written = saves.filter((saved) => saved.wrote);
      const appended = saves.reduce((total, saved) => total + saved.appended.length, 0);
      const line =
        written.length === 0
          ? 'Nothing new to save.'
          : `Saved ${String(appended)} delta(s) across ${String(written.length)} tile(s): ` +
            written.map((saved) => saved.tileId).join(', ');
      report(line);
      return line;
    },

    dispose(): void {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('dblclick', onDoubleClick);
      doc.removeEventListener('keydown', onKeyDown);
      doc.removeEventListener('keyup', onKeyUp);

      scripts.dispose();
      handles?.dispose();
      root.remove(gizmoRoot);
      highlight.clear();
      palette.dispose();
      inspector.dispose();
      features.dispose();
      scriptPanel.dispose();
      scene.dispose();
      for (const prototype of prototypes.values()) {
        disposeModel(prototype);
      }
      prototypes.clear();
      materials.dispose();

      dock.remove();
      hints.remove();
      style.remove();
    },
  };
}

/**
 * `localStorage` throws on access in a sandboxed frame rather than returning `null`, so it
 * is probed rather than tested. A host with no storage simply loses scripts on reload.
 */
function defaultStorage(): ScriptStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

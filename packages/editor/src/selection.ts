/**
 * What is selected, what a click does to it, and what an edit over several of them costs.
 *
 * Selection is keyed by {@link SourceFeatureId} and by nothing else. The object and the
 * instance index that came back from the pick are kept alongside — the highlight needs a
 * handle to tint and a `BatchedMesh` instance id is the only way to address one building
 * inside one draw call — but they are *cached*, not identity. A tile that unloads and
 * reloads mints a new `BatchedMesh` with the same features in it, and a selection keyed on
 * the mesh would silently empty itself. Re-picking the same feature replaces the cached
 * handle in place, which is what keeps a selection alive across a stream eviction.
 *
 * ## Why the commands live here and not in `commands.ts`
 *
 * `commands.ts` owns what one edit means. This file owns what an edit over *n* of them
 * means, which is a different question with one real answer: a `createCompositeCommand`,
 * so that one Ctrl+Z undoes the whole gesture. Deleting eight buildings and pressing undo
 * eight times is not undo, it is punishment.
 *
 * Both builders return `null` on an empty selection rather than an empty composite. A
 * no-op command that still occupies an undo slot is worse than no command: the user
 * presses Ctrl+Z, something is consumed, and nothing visibly happens.
 */

import type { LocalTransform, ModelId, SourceFeatureId, TileId, Vec3 } from '@grandfun/shared';
import type { Object3D } from 'three';
import type { Command } from './command.js';
import {
  createCompositeCommand,
  createDeleteCommand,
  createDuplicateCommand,
  type DeleteRestoreOptions,
} from './commands.js';
import type { PickSource } from './picking.js';
import { freezeVec3, normaliseTransform } from './transform.js';

/**
 * One selected feature and the handle that draws it.
 *
 * Structurally a subset of `EditorPick`, so a pick can be handed straight to
 * {@link EditorSelection.apply} without being repackaged. The fields a pick adds — the hit
 * point and its distance — are facts about one click rather than about the selection, and
 * holding them would mean the highlight and the inspector disagreed with each other after
 * the second click on the same building.
 */
export interface SelectionEntry {
  readonly featureId: SourceFeatureId;
  readonly tileId: TileId;
  readonly object: Object3D;
  readonly source: PickSource;
  /** The `BatchedMesh` batch id, the `InstancedMesh` instance id, or `NO_INSTANCE_INDEX`. */
  readonly index: number;
}

export const SELECTION_MODES = Object.freeze(['replace', 'toggle', 'add', 'remove'] as const);

export type SelectionMode = (typeof SELECTION_MODES)[number];

/** The subset of a `PointerEvent`'s modifier state that changes what a click selects. */
export interface SelectionModifiers {
  readonly shift?: boolean;
  readonly alt?: boolean;
}

/**
 * Shift toggles, Alt removes, a bare click replaces.
 *
 * Shift-click toggling rather than only adding is what every editor with a selection does,
 * and it is why deselecting one building out of twelve does not require starting over.
 * Alt wins over Shift because "remove this" is unambiguous and "toggle this, but also
 * remove it" is not.
 */
export function clickSelectionMode(modifiers: SelectionModifiers): SelectionMode {
  if (modifiers.alt === true) {
    return 'remove';
  }
  return modifiers.shift === true ? 'toggle' : 'replace';
}

/**
 * A drag box adds rather than toggles.
 *
 * Toggling a rectangle over a partly-selected row inverts it, which reads as the editor
 * losing selections the user can see are inside the box they just drew.
 */
export function boxSelectionMode(modifiers: SelectionModifiers): SelectionMode {
  if (modifiers.alt === true) {
    return 'remove';
  }
  return modifiers.shift === true ? 'add' : 'replace';
}

export interface EditorSelection {
  readonly size: number;
  /** Insertion-ordered, and a stable reference between changes. */
  readonly entries: readonly SelectionEntry[];
  readonly featureIds: readonly SourceFeatureId[];
  /**
   * The most recently added entry, or `null`.
   *
   * The gizmo pivots on this one: a transform over a multi-selection has to happen about
   * *something*, and the thing the user touched last is the thing they are looking at.
   */
  readonly primary: SelectionEntry | null;
  has(featureId: SourceFeatureId): boolean;
  /** Returns whether the selection actually changed, so the caller can skip a redraw. */
  apply(entries: readonly SelectionEntry[], mode: SelectionMode): boolean;
  clear(): boolean;
}

function sameEntry(a: SelectionEntry, b: SelectionEntry): boolean {
  return (
    a.featureId === b.featureId &&
    a.tileId === b.tileId &&
    a.object === b.object &&
    a.source === b.source &&
    a.index === b.index
  );
}

export function createEditorSelection(): EditorSelection {
  // Insertion-ordered by specification, which is what makes `primary` and `entries` agree
  // with the order the user clicked in without a second array to keep in step.
  const selected = new Map<SourceFeatureId, SelectionEntry>();

  let entriesCache: readonly SelectionEntry[] | null = null;
  let featureIdsCache: readonly SourceFeatureId[] | null = null;

  const invalidate = (): void => {
    entriesCache = null;
    featureIdsCache = null;
  };

  /** Refreshes a cached handle without counting as a selection change. */
  const store = (entry: SelectionEntry): boolean => {
    const existing = selected.get(entry.featureId);
    selected.set(entry.featureId, entry);
    if (existing === undefined) {
      invalidate();
      return true;
    }
    if (!sameEntry(existing, entry)) {
      // The feature is still selected; only the mesh behind it moved. The highlight has to
      // be redrawn against the new handle, so this counts as a change to redraw but not to
      // the set itself — and there is no separate signal for that, so it reports true.
      invalidate();
      return true;
    }
    return false;
  };

  const drop = (featureId: SourceFeatureId): boolean => {
    if (!selected.delete(featureId)) {
      return false;
    }
    invalidate();
    return true;
  };

  return {
    get size(): number {
      return selected.size;
    },

    get entries(): readonly SelectionEntry[] {
      entriesCache ??= Object.freeze([...selected.values()]);
      return entriesCache;
    },

    get featureIds(): readonly SourceFeatureId[] {
      featureIdsCache ??= Object.freeze([...selected.keys()]);
      return featureIdsCache;
    },

    get primary(): SelectionEntry | null {
      let last: SelectionEntry | null = null;
      for (const entry of selected.values()) {
        last = entry;
      }
      return last;
    },

    has(featureId: SourceFeatureId): boolean {
      return selected.has(featureId);
    },

    apply(entries: readonly SelectionEntry[], mode: SelectionMode): boolean {
      if (mode === 'replace') {
        // Compared before clearing: clicking the same building twice must not report a
        // change, or every click repaints the highlight and re-runs the inspector.
        const unchanged =
          entries.length === selected.size &&
          entries.every((entry) => {
            const existing = selected.get(entry.featureId);
            return existing !== undefined && sameEntry(existing, entry);
          });
        if (unchanged) {
          return false;
        }
        selected.clear();
        for (const entry of entries) {
          selected.set(entry.featureId, entry);
        }
        invalidate();
        return true;
      }

      let changed = false;
      for (const entry of entries) {
        if (mode === 'remove') {
          changed = drop(entry.featureId) || changed;
        } else if (mode === 'toggle' && selected.has(entry.featureId)) {
          changed = drop(entry.featureId) || changed;
        } else {
          changed = store(entry) || changed;
        }
      }
      return changed;
    },

    clear(): boolean {
      if (selected.size === 0) {
        return false;
      }
      selected.clear();
      invalidate();
      return true;
    },
  };
}

// ---------------------------------------------------------------------------
// Edits over a selection
// ---------------------------------------------------------------------------

export interface SelectionDeleteOptions {
  readonly featureIds: readonly SourceFeatureId[];
  /**
   * The restore record for an object the editor itself created, or `null` for a generated
   * feature. See `createDeleteCommand`: a generated feature is hidden rather than erased
   * and has no `inverse()`, and passing it a fabricated restore would resurrect it as a
   * different object on undo.
   */
  readonly restoreOf?: (featureId: SourceFeatureId) => DeleteRestoreOptions | null;
}

export function createDeleteSelectionCommand(options: SelectionDeleteOptions): Command | null {
  const { featureIds } = options;
  if (featureIds.length === 0) {
    return null;
  }

  const commands = featureIds.map((featureId) => {
    const restore = options.restoreOf?.(featureId) ?? null;
    return restore === null
      ? createDeleteCommand({ target: featureId })
      : createDeleteCommand({ target: featureId, restore });
  });

  const first = commands[0];
  if (commands.length === 1 && first !== undefined) {
    return first;
  }
  return createCompositeCommand(`Delete ${String(commands.length)} objects`, commands);
}

/** What a copy needs that the original's id alone does not supply. */
export interface DuplicateSource {
  readonly modelId: ModelId;
  readonly transform: LocalTransform;
}

/**
 * One metre east.
 *
 * Two steps of the default 0.5 m grid, so the copy lands on the same grid the original is
 * on and is still visibly beside it rather than z-fighting inside it. East rather than up
 * because a duplicate that floats has to be dragged down before it can be dragged anywhere
 * else.
 */
export const DUPLICATE_OFFSET_M: Vec3 = Object.freeze({ x: 1, y: 0, z: 0 });

export interface SelectionDuplicateOptions {
  readonly featureIds: readonly SourceFeatureId[];
  /**
   * `null` for anything that cannot be copied — a generated building is a baked extrusion
   * with no `ModelId` behind it, and there is nothing to `add`.
   */
  readonly sourceOf: (featureId: SourceFeatureId) => DuplicateSource | null;
  /** `EditSession.nextFeatureId`. The copy is a new object with its own stable id. */
  readonly nextFeatureId: () => SourceFeatureId;
  readonly offsetM?: Vec3;
}

/**
 * `null` when nothing in the selection can be copied, which is the common case over
 * generated geometry and is not an error.
 */
export function createDuplicateSelectionCommand(
  options: SelectionDuplicateOptions,
): Command | null {
  const offset = options.offsetM ?? DUPLICATE_OFFSET_M;

  const commands: Command[] = [];
  for (const featureId of options.featureIds) {
    const source = options.sourceOf(featureId);
    if (source === null) {
      continue;
    }
    const transform = normaliseTransform(source.transform);
    commands.push(
      createDuplicateCommand({
        source: featureId,
        featureId: options.nextFeatureId(),
        modelId: source.modelId,
        transform: {
          position: freezeVec3({
            x: transform.position.x + offset.x,
            y: transform.position.y + offset.y,
            z: transform.position.z + offset.z,
          }),
          rotation: transform.rotation,
          scale: transform.scale,
        },
      }),
    );
  }

  const first = commands[0];
  if (first === undefined) {
    return null;
  }
  if (commands.length === 1) {
    return first;
  }
  return createCompositeCommand(`Duplicate ${String(commands.length)} objects`, commands);
}

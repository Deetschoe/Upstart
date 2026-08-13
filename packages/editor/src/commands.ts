/**
 * The concrete commands.
 *
 * Between them these cover every editing gesture the roadmap has planned: the palette
 * places with `add`, the gizmo drags with `move` and duplicates with `duplicate`, `Delete`
 * hides with `delete`, the palette swaps a generated box for a real model with `replace`,
 * the height field corrects an extrusion with `setHeight`, and the material inspector and
 * script binder both go through the generic `setProperty`. Multi-select is `composite`.
 *
 * Each factory takes the value it is replacing as well as the value it is setting. That
 * is not redundancy — it is the entire reason undo works without reading the scene back.
 * See `scene.ts` for why that matters.
 */

import type {
  AddDelta,
  DeleteDelta,
  EditDelta,
  EditDeltaBase,
  LocalTransform,
  ModelId,
  MoveDelta,
  ReplaceDelta,
  SetHeightDelta,
  SourceFeatureId,
} from '@grandfun/shared';
import { isModelId, isSourceFeatureId } from '@grandfun/shared';
import type { Command } from './command.js';
import type { EditablePropertyValue, EditorScene } from './scene.js';
import type { EditSession } from './session.js';
import { normaliseOptionalTransform, normaliseTransform } from './transform.js';

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function requireFeatureId(value: SourceFeatureId, role: string): SourceFeatureId {
  if (!isSourceFeatureId(value)) {
    throw new RangeError(`Malformed ${role} feature id: "${value}"`);
  }
  return value;
}

function requireModelId(value: ModelId, role: string): ModelId {
  if (!isModelId(value)) {
    throw new RangeError(`Malformed ${role} model id: "${value}"`);
  }
  return value;
}

type DeltaStamp = Omit<EditDeltaBase, 'op'>;

/** The four fields that describe the session rather than the operation. */
function stamp(session: EditSession): DeltaStamp {
  return {
    deltaId: session.nextDeltaId(),
    author: session.author,
    ts: session.now(),
    baseBakeRevision: session.baseBakeRevision,
  };
}

/**
 * A delta is frozen the moment it is minted. The projection hands the same object to the
 * persistence layer, to the composer and to every later projection, and none of them may
 * be able to reach back and change an edit somebody has already saved.
 */
function one(delta: EditDelta): readonly EditDelta[] {
  return Object.freeze([Object.freeze(delta)]);
}

const NO_DELTAS: readonly EditDelta[] = Object.freeze([]);

// ---------------------------------------------------------------------------
// add
// ---------------------------------------------------------------------------

export interface AddCommandOptions {
  /** Mint it with `EditSession.nextFeatureId()`. It must exist before the command does. */
  readonly featureId: SourceFeatureId;
  readonly modelId: ModelId;
  readonly transform: LocalTransform;
  readonly label?: string;
}

export function createAddCommand(options: AddCommandOptions): Command {
  const featureId = requireFeatureId(options.featureId, 'added');
  const modelId = requireModelId(options.modelId, 'added');
  const transform = normaliseTransform(options.transform);
  const label = options.label ?? `Place ${modelId}`;

  return {
    kind: 'add',
    label,
    targets: Object.freeze([featureId]),
    persists: true,

    apply(scene: EditorScene): void {
      scene.insert(featureId, modelId, transform);
    },

    revert(scene: EditorScene): void {
      scene.erase(featureId);
    },

    toDeltas(session: EditSession): readonly EditDelta[] {
      const delta: AddDelta = { ...stamp(session), op: 'add', featureId, modelId, transform };
      return one(delta);
    },

    inverse(): Command {
      // The delete knows how to put the object back, which is what makes an add/delete
      // pair round-trip through `inverse()` in either direction.
      return createDeleteCommand({
        target: featureId,
        restore: { modelId, transform },
        label: `Undo ${label.toLowerCase()}`,
      });
    },
  };
}

export interface DuplicateCommandOptions {
  /** The object being copied. Recorded in the label; it has no delta representation. */
  readonly source: SourceFeatureId;
  /** The id of the copy. Mint it with `EditSession.nextFeatureId()`. */
  readonly featureId: SourceFeatureId;
  readonly modelId: ModelId;
  readonly transform: LocalTransform;
}

/**
 * A duplicate is an `add` that happens to know where its geometry came from.
 *
 * There is no `duplicate` op and there should not be one: the copy is a new object with
 * its own stable id from the moment it exists, and a re-bake has no way to re-derive it
 * from the original anyway.
 */
export function createDuplicateCommand(options: DuplicateCommandOptions): Command {
  requireFeatureId(options.source, 'duplicated');
  return createAddCommand({
    featureId: options.featureId,
    modelId: options.modelId,
    transform: options.transform,
    label: `Duplicate ${options.source}`,
  });
}

// ---------------------------------------------------------------------------
// move
// ---------------------------------------------------------------------------

export interface MoveCommandOptions {
  readonly target: SourceFeatureId;
  /** Where the feature was before the drag. The gizmo latches this on pointer-down. */
  readonly from: LocalTransform;
  readonly to: LocalTransform;
  readonly label?: string;
}

export function createMoveCommand(options: MoveCommandOptions): Command {
  const target = requireFeatureId(options.target, 'moved');
  const from = normaliseTransform(options.from);
  const to = normaliseTransform(options.to);
  const label = options.label ?? 'Move';

  return {
    kind: 'move',
    label,
    targets: Object.freeze([target]),
    persists: true,

    apply(scene: EditorScene): void {
      scene.setTransform(target, to);
    },

    revert(scene: EditorScene): void {
      scene.setTransform(target, from);
    },

    toDeltas(session: EditSession): readonly EditDelta[] {
      // Absolute placement, not an offset — `MoveDelta` is defined that way so a re-bake
      // that shifts the base geometry cannot drag the edit along with it.
      const delta: MoveDelta = { ...stamp(session), op: 'move', target, transform: to };
      return one(delta);
    },

    inverse(): Command {
      return createMoveCommand({
        target,
        from: to,
        to: from,
        label: `Undo ${label.toLowerCase()}`,
      });
    },
  };
}

// ---------------------------------------------------------------------------
// delete
// ---------------------------------------------------------------------------

export interface DeleteRestoreOptions {
  readonly modelId: ModelId;
  readonly transform: LocalTransform;
}

export interface DeleteCommandOptions {
  readonly target: SourceFeatureId;
  /**
   * Present only for objects the editor created. Supplying it is what lets `inverse()`
   * return an `add` — a generated feature has no such thing, and there is no op that
   * un-hides one, so its `inverse()` is `null`.
   */
  readonly restore?: DeleteRestoreOptions;
  readonly label?: string;
}

export function createDeleteCommand(options: DeleteCommandOptions): Command {
  const target = requireFeatureId(options.target, 'deleted');
  const restore = options.restore;
  const label = options.label ?? 'Delete';

  return {
    kind: 'delete',
    label,
    targets: Object.freeze([target]),
    persists: true,

    apply(scene: EditorScene): void {
      if (restore === undefined) {
        scene.setHidden(target, true);
      } else {
        // An editor-authored object genuinely goes away: nothing in the bake will bring
        // it back, so leaving a hidden husk behind would leak one per delete.
        scene.erase(target);
      }
    },

    revert(scene: EditorScene): void {
      if (restore === undefined) {
        scene.setHidden(target, false);
      } else {
        scene.insert(target, restore.modelId, restore.transform);
      }
    },

    toDeltas(session: EditSession): readonly EditDelta[] {
      const delta: DeleteDelta = { ...stamp(session), op: 'delete', target };
      return one(delta);
    },

    inverse(): Command | null {
      if (restore === undefined) {
        // No op in the schema restores a deleted generated feature. Reported rather than
        // faked: a `replace` back to some model would be a different building.
        return null;
      }
      return createAddCommand({
        featureId: target,
        modelId: restore.modelId,
        transform: restore.transform,
        label: `Undo ${label.toLowerCase()}`,
      });
    },
  };
}

// ---------------------------------------------------------------------------
// replace
// ---------------------------------------------------------------------------

export interface ReplaceCommandOptions {
  readonly target: SourceFeatureId;
  readonly modelId: ModelId;
  /** `null` keeps the feature's generated placement, which is the common case. */
  readonly transform: LocalTransform | null;
  /** `null` when the feature is still showing its generated mesh. */
  readonly previousModelId: ModelId | null;
  readonly previousTransform: LocalTransform | null;
  readonly label?: string;
}

export function createReplaceCommand(options: ReplaceCommandOptions): Command {
  const target = requireFeatureId(options.target, 'replaced');
  const modelId = requireModelId(options.modelId, 'replacement');
  const transform = normaliseOptionalTransform(options.transform);
  const previousModelId = options.previousModelId;
  const previousTransform = normaliseOptionalTransform(options.previousTransform);
  const label = options.label ?? `Replace with ${modelId}`;

  return {
    kind: 'replace',
    label,
    targets: Object.freeze([target]),
    persists: true,

    apply(scene: EditorScene): void {
      scene.setModel(target, modelId);
      if (transform !== null) {
        scene.setTransform(target, transform);
      }
    },

    revert(scene: EditorScene): void {
      scene.setModel(target, previousModelId);
      // Only restore a pose this command actually changed. With `transform: null` the
      // replacement kept the generated placement, so there is nothing to put back.
      if (transform !== null && previousTransform !== null) {
        scene.setTransform(target, previousTransform);
      }
    },

    toDeltas(session: EditSession): readonly EditDelta[] {
      const delta: ReplaceDelta = { ...stamp(session), op: 'replace', target, modelId, transform };
      return one(delta);
    },

    inverse(): Command | null {
      if (previousModelId === null) {
        // `ReplaceDelta.modelId` is required, so there is no way to say "go back to the
        // generated mesh". Locally `revert` still does it; the log cannot.
        return null;
      }
      return createReplaceCommand({
        target,
        modelId: previousModelId,
        transform: previousTransform,
        previousModelId: modelId,
        previousTransform: transform,
        label: `Undo ${label.toLowerCase()}`,
      });
    },
  };
}

// ---------------------------------------------------------------------------
// setHeight
// ---------------------------------------------------------------------------

export interface SetHeightCommandOptions {
  readonly target: SourceFeatureId;
  /** `null` when no override exists yet, i.e. the feature is at its baked height. */
  readonly from: number | null;
  readonly to: number;
  readonly label?: string;
}

export function createSetHeightCommand(options: SetHeightCommandOptions): Command {
  const target = requireFeatureId(options.target, 'height-edited');
  const { from, to } = options;
  // `isEditDelta` rejects a non-positive `heightM`, and a delta that fails its own
  // validator is only discovered when the tile is loaded back — long after the editor
  // that produced it has closed.
  if (!Number.isFinite(to) || to <= 0) {
    throw new RangeError(`Height must be a positive number of metres, received ${to}`);
  }
  if (from !== null && (!Number.isFinite(from) || from <= 0)) {
    throw new RangeError(`Previous height must be positive or null, received ${from}`);
  }
  const label = options.label ?? `Set height ${to} m`;

  return {
    kind: 'setHeight',
    label,
    targets: Object.freeze([target]),
    persists: true,

    apply(scene: EditorScene): void {
      scene.setHeight(target, to);
    },

    revert(scene: EditorScene): void {
      scene.setHeight(target, from);
    },

    toDeltas(session: EditSession): readonly EditDelta[] {
      const delta: SetHeightDelta = { ...stamp(session), op: 'setHeight', target, heightM: to };
      return one(delta);
    },

    inverse(): Command | null {
      if (from === null) {
        // There is no op for "drop the override and use the baked height again".
        return null;
      }
      return createSetHeightCommand({
        target,
        from: to,
        to: from,
        label: `Undo ${label.toLowerCase()}`,
      });
    },
  };
}

// ---------------------------------------------------------------------------
// setProperty — the local-only escape hatch
// ---------------------------------------------------------------------------

export interface SetPropertyCommandOptions {
  readonly target: SourceFeatureId;
  /** `opacity`, `texture`, `script`, whatever the inspector grows next. */
  readonly key: string;
  readonly from: EditablePropertyValue;
  readonly to: EditablePropertyValue;
  readonly label?: string;
}

/**
 * **Non-persisting.** Opacity, texture reassignment and script bindings have no operation
 * in the five-op delta schema, so they undo perfectly inside a session and survive a
 * reload not at all. That is a real limitation, stated here rather than papered over by
 * smuggling them into a `replace`.
 */
export function createSetPropertyCommand(options: SetPropertyCommandOptions): Command {
  const target = requireFeatureId(options.target, 'property-edited');
  const { key, from, to } = options;
  if (key.length === 0) {
    throw new RangeError('Property key must not be empty');
  }
  const label = options.label ?? `Set ${key}`;

  return {
    kind: 'setProperty',
    label,
    targets: Object.freeze([target]),
    persists: false,

    apply(scene: EditorScene): void {
      scene.setProperty(target, key, to);
    },

    revert(scene: EditorScene): void {
      scene.setProperty(target, key, from);
    },

    toDeltas(): readonly EditDelta[] {
      return NO_DELTAS;
    },

    inverse(): Command {
      return createSetPropertyCommand({
        target,
        key,
        from: to,
        to: from,
        label: `Undo ${label.toLowerCase()}`,
      });
    },
  };
}

// ---------------------------------------------------------------------------
// select — non-persisting
// ---------------------------------------------------------------------------

export interface SetSelectionCommandOptions {
  readonly from: readonly SourceFeatureId[];
  readonly to: readonly SourceFeatureId[];
}

/**
 * **Non-persisting**, and the runtime is not obliged to push it.
 *
 * It exists so that a gesture which changes selection *and* geometry — click-to-select
 * then drag — can be one composite entry, and undo puts the selection back where the user
 * left it rather than reverting geometry under an unrelated highlight.
 */
export function createSetSelectionCommand(options: SetSelectionCommandOptions): Command {
  const from = Object.freeze([...options.from]);
  const to = Object.freeze([...options.to]);

  return {
    kind: 'select',
    label: to.length === 1 ? 'Select' : `Select ${to.length}`,
    targets: Object.freeze([]),
    persists: false,

    apply(scene: EditorScene): void {
      scene.setSelection(to);
    },

    revert(scene: EditorScene): void {
      scene.setSelection(from);
    },

    toDeltas(): readonly EditDelta[] {
      return NO_DELTAS;
    },

    inverse(): Command {
      return createSetSelectionCommand({ from: to, to: from });
    },
  };
}

// ---------------------------------------------------------------------------
// composite
// ---------------------------------------------------------------------------

/**
 * One undo step made of several commands.
 *
 * Multi-select is the reason: dragging eight lamp posts is one gesture and has to be one
 * `Ctrl+Z`, but it is eight `MoveDelta`s, because the log addresses features individually.
 * Children apply in order and revert in reverse, which is what makes overlapping edits to
 * the same feature compose correctly.
 */
export function createCompositeCommand(label: string, commands: readonly Command[]): Command {
  const children = Object.freeze([...commands]);
  const targets = Object.freeze([...new Set(children.flatMap((child) => child.targets))]);
  const persists = children.some((child) => child.persists);

  return {
    kind: 'composite',
    label,
    targets,
    persists,

    apply(scene: EditorScene): void {
      for (const child of children) {
        child.apply(scene);
      }
    },

    revert(scene: EditorScene): void {
      for (let index = children.length - 1; index >= 0; index -= 1) {
        children[index]?.revert(scene);
      }
    },

    toDeltas(session: EditSession): readonly EditDelta[] {
      return Object.freeze(children.flatMap((child) => [...child.toDeltas(session)]));
    },

    inverse(): Command | null {
      const inverted: Command[] = [];
      for (let index = children.length - 1; index >= 0; index -= 1) {
        const child = children[index];
        if (child === undefined) {
          continue;
        }
        const childInverse = child.inverse();
        if (childInverse === null) {
          // Partially reversing a composite would leave the scene in a state the user
          // never authored, which is worse than refusing.
          return null;
        }
        inverted.push(childInverse);
      }
      return createCompositeCommand(`Undo ${label.toLowerCase()}`, inverted);
    },
  };
}

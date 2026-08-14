/**
 * The port every command writes through, and an in-memory implementation of it.
 *
 * ## Why commands never read the scene
 *
 * Every method here is a sink: nothing returns state. A command captures the value it is
 * replacing at *construction* time, from whatever already knows it — the gizmo knows the
 * pose it started the drag from, the inspector knows the opacity it is about to change.
 * That makes `apply`/`revert` pure functions of data the command already holds, so a redo
 * three minutes and forty edits later reproduces the same result as the original do. A
 * command that re-read the scene during `revert` would restore whatever happened to be
 * there instead, which is the classic way undo stacks go subtly wrong.
 *
 * It also means the stack has no dependency on Three.js. The real implementation lives
 * behind this interface in the render layer; {@link createEditorSceneModel} is the
 * reference semantics it has to match, and is what the tests run against.
 *
 * ## Deletion is hiding
 *
 * A `delete` does not destroy base geometry — `DeleteDelta` only means composition drops
 * the feature. So the port has `setHidden`, not a destructor, and `erase` exists solely
 * for objects the editor itself created and can therefore genuinely remove.
 */

import type { LocalTransform, ModelId, SourceFeatureId } from '@grandfun/shared';

/**
 * Deliberately narrow. Anything richer would have to be serialised to survive a reload,
 * and the only place editor state is allowed to be serialised is an `EditDelta`.
 */
export type EditablePropertyValue = string | number | boolean | null;

export interface EditorScene {
  /** Bring an editor-authored object into the world. */
  insert(featureId: SourceFeatureId, modelId: ModelId, transform: LocalTransform): void;
  /** Remove an editor-authored object. Never called on a generated feature. */
  erase(featureId: SourceFeatureId): void;
  /** A `delete` edit and its undo. The base geometry is untouched either way. */
  setHidden(featureId: SourceFeatureId, hidden: boolean): void;
  setTransform(featureId: SourceFeatureId, transform: LocalTransform): void;
  /** `null` restores the generated mesh — the undo of a `replace` on a generated feature. */
  setModel(featureId: SourceFeatureId, modelId: ModelId | null): void;
  /** `null` clears the override and falls back to the baked extrusion height. */
  setHeight(featureId: SourceFeatureId, heightM: number | null): void;
  /** `null` clears the override. Local-only state: opacity, texture slot, script binding. */
  setProperty(featureId: SourceFeatureId, key: string, value: EditablePropertyValue): void;
  setSelection(featureIds: readonly SourceFeatureId[]): void;
}

/** One feature's editor-visible state. `null` on a field means "whatever the bake said". */
export interface EditorObjectState {
  readonly featureId: SourceFeatureId;
  readonly modelId: ModelId | null;
  readonly transform: LocalTransform | null;
  readonly hidden: boolean;
  readonly heightM: number | null;
  readonly properties: Readonly<Record<string, EditablePropertyValue>>;
}

export interface EditorSceneModel extends EditorScene {
  readonly selection: readonly SourceFeatureId[];
  /** Sorted by feature id, so two snapshots can be compared for equality. */
  snapshot(): readonly EditorObjectState[];
}

interface MutableObjectState {
  modelId: ModelId | null;
  transform: LocalTransform | null;
  hidden: boolean;
  heightM: number | null;
  readonly properties: Map<string, EditablePropertyValue>;
}

function blankState(): MutableObjectState {
  return {
    modelId: null,
    transform: null,
    hidden: false,
    heightM: null,
    properties: new Map(),
  };
}

/**
 * A scene with no renderer behind it.
 *
 * Exported rather than kept in the test file because it is the definition of what the
 * commands mean, and because the persistence layer needs a way to replay a delta log and
 * compare the result without standing up a WebGL context.
 */
export function createEditorSceneModel(): EditorSceneModel {
  const objects = new Map<SourceFeatureId, MutableObjectState>();
  let selection: readonly SourceFeatureId[] = Object.freeze([]);

  const stateOf = (featureId: SourceFeatureId): MutableObjectState => {
    const existing = objects.get(featureId);
    if (existing !== undefined) {
      return existing;
    }
    const created = blankState();
    objects.set(featureId, created);
    return created;
  };

  return {
    get selection(): readonly SourceFeatureId[] {
      return selection;
    },

    insert(featureId, modelId, transform): void {
      const state = stateOf(featureId);
      state.modelId = modelId;
      state.transform = transform;
      state.hidden = false;
    },

    erase(featureId): void {
      objects.delete(featureId);
    },

    setHidden(featureId, hidden): void {
      stateOf(featureId).hidden = hidden;
    },

    setTransform(featureId, transform): void {
      stateOf(featureId).transform = transform;
    },

    setModel(featureId, modelId): void {
      stateOf(featureId).modelId = modelId;
    },

    setHeight(featureId, heightM): void {
      stateOf(featureId).heightM = heightM;
    },

    setProperty(featureId, key, value): void {
      const properties = stateOf(featureId).properties;
      if (value === null) {
        // `null` is "no override", not "override with null". Storing it would leave a key
        // behind after an undo, and a snapshot that no longer matches where it started.
        properties.delete(key);
      } else {
        properties.set(key, value);
      }
    },

    setSelection(featureIds): void {
      selection = Object.freeze([...featureIds]);
    },

    snapshot(): readonly EditorObjectState[] {
      const ids = [...objects.keys()].sort();
      return ids.map((featureId) => {
        const state = objects.get(featureId) ?? blankState();
        const properties: Record<string, EditablePropertyValue> = {};
        for (const key of [...state.properties.keys()].sort()) {
          const value = state.properties.get(key);
          if (value !== undefined) {
            properties[key] = value;
          }
        }
        return Object.freeze({
          featureId,
          modelId: state.modelId,
          transform: state.transform,
          hidden: state.hidden,
          heightM: state.heightM,
          properties: Object.freeze(properties),
        });
      });
    },
  };
}

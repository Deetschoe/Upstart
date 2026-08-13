import { Box3, Matrix4, Quaternion as ThreeQuaternion, Vector3 } from 'three';
import type { Object3D } from 'three';

import { IDENTITY_TRANSFORM } from '@grandfun/shared';
import type { LocalTransform, ModelId, SourceFeatureId } from '@grandfun/shared';

import type { EditorMaterialRegistry } from './editor-materials.js';
import { applySlotSpec } from './editor-materials.js';
import { parseMaterialPropertyKey, resolveMaterialSlot } from './material-slots.js';
import type { EditablePropertyValue, EditorScene } from './scene.js';
import type { ScriptHost } from './script-binding.js';
import type { SelectionEntry } from './selection.js';
import { freezeVec3, normaliseQuaternion } from './transform.js';

/**
 * The `EditorScene` port, implemented against the live Three.js scene.
 *
 * `scene.ts` holds the headless model that defines what every command *means*. This is the
 * same semantics written to the screen, and the two are meant to agree — which is the whole
 * reason the headless one is exported rather than kept in a test file.
 *
 * ## Reaching a baked building
 *
 * A generated building is one instance inside a `BatchedMesh`, and a street tree is one
 * inside an `InstancedMesh`. Neither is an `Object3D`, so there is nothing to hand a
 * command: the address is the pair (mesh, instance id), which is exactly what a pick
 * already produces. {@link RenderEditorScene.register} is where that pair is remembered, so
 * an edit can reach anything the user has clicked and nothing they have not. That is not a
 * limitation in practice — you cannot edit what you have not selected — and it keeps this
 * file from holding a second index of the whole city.
 *
 * ## Why nothing here is `instanceof`
 *
 * pnpm resolves `three` per package, so the `BatchedMesh` the engine constructed and the
 * class this file imports are not guaranteed to be the same constructor, and `instanceof`
 * between them is silently `false`. Every capability below is detected structurally, for
 * the same reason and in the same shape as `picking.ts`.
 */
export interface RenderEditorScene extends EditorScene, ScriptHost {
  /**
   * Remember how to reach a feature the user just picked.
   *
   * Idempotent, and cheap enough to call on every click. Re-registering a feature whose
   * tile streamed out and back in is how an edit survives the camera leaving the block.
   */
  register(entry: SelectionEntry): void;
  /** The `Object3D` for an editor-authored feature, or `null` for a baked one. */
  objectOf(featureId: SourceFeatureId): Object3D | null;
  /** Whatever is reachable for this feature: an authored object, or a picked mesh. */
  subtreeOf(featureId: SourceFeatureId): Object3D | null;
  /** What the last {@link EditorScene.setSelection} was given. */
  readonly selection: readonly SourceFeatureId[];
  /** How many editor-authored objects are currently in the scene. */
  readonly authoredCount: number;
  /** Removes every authored object and forgets every registration. */
  dispose(): void;
}

export interface RenderEditorSceneOptions {
  /** Editor-authored objects are parented here. Supplied by the overlay, not created. */
  readonly root: Object3D;
  /**
   * A fresh, disposable `Object3D` for a model id, or `null` if it is not loaded.
   *
   * Fresh rather than shared: `insert` is also the undo of a delete, and two features
   * sharing one `Object3D` would move together.
   */
  readonly instantiate: (modelId: ModelId) => Object3D | null;
  /** Needed for `material.opacity:` and `material.map:` property edits. */
  readonly materials: EditorMaterialRegistry;
  /** Where a script's `say` goes. A line is dropped if this is absent. */
  readonly say?: (featureId: SourceFeatureId, line: string) => void;
  /** Where "that edit could not be applied" goes. Defaults to `console.warn`. */
  readonly onDiagnostic?: (message: string) => void;
}

/**
 * `Partial`, but readable under `exactOptionalPropertyTypes`: an absent member has to be
 * typed as `undefined` rather than merely optional before it can be tested for.
 */
type Probe<T> = { [K in keyof T]?: T[K] | undefined };

/** The `BatchedMesh` surface an edit uses. Return types are `unknown` — none is read. */
interface BatchApi {
  getMatrixAt(id: number, target: Matrix4): unknown;
  setMatrixAt(id: number, matrix: Matrix4): unknown;
  getVisibleAt(id: number): boolean;
  setVisibleAt(id: number, visible: boolean): unknown;
  getGeometryIdAt(id: number): number;
  getBoundingBoxAt(geometryId: number, target: Box3): Box3 | null;
}

/** The `InstancedMesh` surface. `instanceMatrix.needsUpdate` is the upload trigger. */
interface InstancedApi {
  readonly count: number;
  getMatrixAt(index: number, target: Matrix4): unknown;
  setMatrixAt(index: number, matrix: Matrix4): unknown;
  readonly instanceMatrix: { needsUpdate: boolean };
}

function asBatch(object: Object3D): BatchApi | null {
  const probe = object as Object3D & Probe<BatchApi>;
  return typeof probe.getGeometryIdAt === 'function' &&
    typeof probe.setVisibleAt === 'function' &&
    typeof probe.setMatrixAt === 'function' &&
    typeof probe.getMatrixAt === 'function' &&
    typeof probe.getVisibleAt === 'function' &&
    typeof probe.getBoundingBoxAt === 'function'
    ? (probe as Object3D & BatchApi)
    : null;
}

function asInstanced(object: Object3D): InstancedApi | null {
  const probe = object as Object3D & Probe<InstancedApi>;
  return typeof probe.setMatrixAt === 'function' &&
    typeof probe.getMatrixAt === 'function' &&
    typeof probe.count === 'number' &&
    probe.instanceMatrix !== undefined
    ? (probe as Object3D & InstancedApi)
    : null;
}

/**
 * Where an edit lands, for a feature that is not an editor-authored object.
 *
 * `object` is the mesh the instance lives in; `index` is the batch or instance id. For a
 * plain merged `Mesh` the index means nothing and the object is the whole thing — the
 * cheapest correct answer, since a merged mesh carries no per-feature identity anyway.
 */
interface BakedHandle {
  readonly object: Object3D;
  readonly index: number;
  readonly source: SelectionEntry['source'];
  /**
   * The instance's placement the first time it was seen, in its mesh's own frame.
   *
   * Kept because hiding an `InstancedMesh` instance means collapsing it to zero scale —
   * three has no per-instance visibility flag — and restoring it means knowing what it was.
   */
  readonly restoreLocal: Matrix4 | null;
}

/** Scale zero, translation zero. Culled by the bounding sphere; never rasterises a pixel. */
const COLLAPSED = new Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);

export function createRenderEditorScene(options: RenderEditorSceneOptions): RenderEditorScene {
  const { root, instantiate, materials } = options;
  const diagnose = options.onDiagnostic ?? ((message: string): void => console.warn(message));

  /** Objects this editor created. Real `Object3D`s, and the easy case throughout. */
  const authored = new Map<SourceFeatureId, Object3D>();
  /** Everything else, learned from picks. */
  const baked = new Map<SourceFeatureId, BakedHandle>();
  /** Non-material properties, so `setProperty(key, null)` can restore rather than guess. */
  const properties = new Map<SourceFeatureId, Map<string, EditablePropertyValue>>();
  let selection: readonly SourceFeatureId[] = Object.freeze([]);

  // One of each for the life of the scene. `setTransform` runs on every frame of a gizmo
  // drag and every frame of a script that moves something, against a ~0 MB/min budget.
  const scratchWorld = new Matrix4();
  const scratchLocal = new Matrix4();
  const scratchParent = new Matrix4();
  const scratchPos = new Vector3();
  const scratchRot = new ThreeQuaternion();
  const scratchScale = new Vector3();
  const scratchBox = new Box3();

  function composeWorld(transform: LocalTransform): Matrix4 {
    scratchPos.set(transform.position.x, transform.position.y, transform.position.z);
    scratchRot.set(
      transform.rotation.x,
      transform.rotation.y,
      transform.rotation.z,
      transform.rotation.w,
    );
    scratchScale.set(transform.scale.x, transform.scale.y, transform.scale.z);
    return scratchWorld.compose(scratchPos, scratchRot, scratchScale);
  }

  function decomposeToTransform(matrix: Matrix4): LocalTransform {
    matrix.decompose(scratchPos, scratchRot, scratchScale);
    return Object.freeze({
      position: freezeVec3({ x: scratchPos.x, y: scratchPos.y, z: scratchPos.z }),
      rotation: normaliseQuaternion({
        x: scratchRot.x,
        y: scratchRot.y,
        z: scratchRot.z,
        w: scratchRot.w,
      }),
      scale: freezeVec3({ x: scratchScale.x, y: scratchScale.y, z: scratchScale.z }),
    });
  }

  function poseOf(object: Object3D): LocalTransform {
    object.updateMatrix();
    return decomposeToTransform(scratchLocal.copy(object.matrix));
  }

  function writePose(object: Object3D, transform: LocalTransform): void {
    object.position.set(transform.position.x, transform.position.y, transform.position.z);
    object.quaternion.set(
      transform.rotation.x,
      transform.rotation.y,
      transform.rotation.z,
      transform.rotation.w,
    );
    object.scale.set(transform.scale.x, transform.scale.y, transform.scale.z);
  }

  /** The instance's current placement in world space, or `null` if it cannot be read. */
  function readWorld(handle: BakedHandle): Matrix4 | null {
    handle.object.updateWorldMatrix(true, false);
    if (handle.source === 'object') {
      return scratchLocal.copy(handle.object.matrixWorld);
    }
    const api = handle.source === 'batch' ? asBatch(handle.object) : asInstanced(handle.object);
    if (api === null) {
      return null;
    }
    api.getMatrixAt(handle.index, scratchLocal);
    return scratchLocal.premultiply(handle.object.matrixWorld);
  }

  /** Writes a world-space placement back through whatever addressing the handle uses. */
  function writeWorld(handle: BakedHandle, world: Matrix4): boolean {
    handle.object.updateWorldMatrix(true, false);
    if (handle.source === 'object') {
      const parent = handle.object.parent;
      if (parent === null) {
        scratchParent.identity();
      } else {
        scratchParent.copy(parent.matrixWorld).invert();
      }
      scratchParent.multiply(world);
      scratchParent.decompose(
        handle.object.position,
        handle.object.quaternion,
        handle.object.scale,
      );
      return true;
    }
    // The mesh is parented at its tile's origin, so an edit expressed in the local ENU
    // frame has to be pulled back into the mesh's own space before it is stored.
    scratchParent.copy(handle.object.matrixWorld).invert().multiply(world);
    if (handle.source === 'batch') {
      const api = asBatch(handle.object);
      if (api === null) {
        return false;
      }
      api.setMatrixAt(handle.index, scratchParent);
      return true;
    }
    const api = asInstanced(handle.object);
    if (api === null) {
      return false;
    }
    api.setMatrixAt(handle.index, scratchParent);
    api.instanceMatrix.needsUpdate = true;
    return true;
  }

  function setBakedVisible(handle: BakedHandle, visible: boolean): boolean {
    if (handle.source === 'object') {
      handle.object.visible = visible;
      return true;
    }
    if (handle.source === 'batch') {
      const api = asBatch(handle.object);
      if (api === null) {
        return false;
      }
      api.setVisibleAt(handle.index, visible);
      return true;
    }
    // `InstancedMesh` has no per-instance visibility flag, so hiding means collapsing the
    // instance and restoring means putting back the matrix captured when it was picked.
    const api = asInstanced(handle.object);
    if (api === null || handle.restoreLocal === null) {
      return false;
    }
    api.setMatrixAt(handle.index, visible ? handle.restoreLocal : COLLAPSED);
    api.instanceMatrix.needsUpdate = true;
    return true;
  }

  function isBakedVisible(handle: BakedHandle): boolean {
    if (handle.source === 'object') {
      return handle.object.visible;
    }
    if (handle.source === 'batch') {
      return asBatch(handle.object)?.getVisibleAt(handle.index) ?? true;
    }
    const api = asInstanced(handle.object);
    if (api === null) {
      return true;
    }
    api.getMatrixAt(handle.index, scratchLocal);
    // A collapsed instance is the only singular matrix this file ever writes.
    return scratchLocal.determinant() !== 0;
  }

  /**
   * The height of a batch instance's geometry, before its instance scale.
   *
   * `setHeight` on a generated building has to be a ratio rather than an absolute, because
   * the extrusion's height is baked into its vertices. `null` when the mesh will not say.
   */
  function batchGeometryHeightM(handle: BakedHandle): number | null {
    const api = asBatch(handle.object);
    if (api === null) {
      return null;
    }
    const box = api.getBoundingBoxAt(api.getGeometryIdAt(handle.index), scratchBox);
    if (box === null) {
      return null;
    }
    const height = box.max.y - box.min.y;
    return Number.isFinite(height) && height > 0 ? height : null;
  }

  /** An authored object's own height in metres, with its current scale divided out. */
  function authoredGeometryHeightM(object: Object3D): number | null {
    scratchBox.setFromObject(object);
    if (scratchBox.isEmpty()) {
      return null;
    }
    const scaled = scratchBox.max.y - scratchBox.min.y;
    const height = object.scale.y === 0 ? scaled : scaled / object.scale.y;
    return Number.isFinite(height) && height > 0 ? height : null;
  }

  function propertiesOf(featureId: SourceFeatureId): Map<string, EditablePropertyValue> {
    const existing = properties.get(featureId);
    if (existing !== undefined) {
      return existing;
    }
    const created = new Map<string, EditablePropertyValue>();
    properties.set(featureId, created);
    return created;
  }

  function subtreeOf(featureId: SourceFeatureId): Object3D | null {
    return authored.get(featureId) ?? baked.get(featureId)?.object ?? null;
  }

  /**
   * `material.opacity:` and `material.map:` go through the editor material registry.
   *
   * Returns whether the key was a material key at all, so the caller knows whether it still
   * has to store the value itself.
   */
  function applyMaterialProperty(
    featureId: SourceFeatureId,
    key: string,
    value: EditablePropertyValue,
  ): boolean {
    const ref = parseMaterialPropertyKey(key);
    if (ref === null) {
      return false;
    }
    const subtree = subtreeOf(featureId);
    if (subtree === null) {
      diagnose(`[grandfun] no scene object for ${featureId}; ${key} was not applied`);
      return true;
    }
    const slot = resolveMaterialSlot(subtree, ref.slotId);
    if (slot === null) {
      diagnose(`[grandfun] ${ref.slotId} names nothing under ${featureId}`);
      return true;
    }

    if (ref.kind === 'opacity') {
      applySlotSpec(
        subtree,
        ref.slotId,
        { opacity: typeof value === 'number' ? value : 1 },
        materials,
      );
      return true;
    }

    const opacity = slot.material.opacity;
    if (value === null) {
      applySlotSpec(subtree, ref.slotId, { opacity, map: null }, materials);
      return true;
    }
    if (typeof value !== 'string') {
      return true;
    }
    // Asynchronous, but never a network round trip in practice: the texture picker loads
    // the URL through the registry *before* it pushes the command, so by the time a command
    // exists the registry has it cached and this resolves on the microtask queue. A cold
    // replay of a delta log is the case that genuinely waits, and one frame of the old
    // texture is the right cost there.
    void materials
      .loadTexture(value)
      .then((texture) => {
        applySlotSpec(subtree, ref.slotId, { opacity, map: texture }, materials);
      })
      .catch((error: unknown) => {
        diagnose(`[grandfun] texture ${value} would not load: ${String(error)}`);
      });
    return true;
  }

  function insert(featureId: SourceFeatureId, modelId: ModelId, transform: LocalTransform): void {
    const existing = authored.get(featureId);
    if (existing !== undefined) {
      root.remove(existing);
    }
    const object = instantiate(modelId);
    if (object === null) {
      diagnose(`[grandfun] ${modelId} is not loaded; ${featureId} was not inserted`);
      return;
    }
    object.name = featureId;
    writePose(object, transform);
    authored.set(featureId, object);
    root.add(object);
  }

  function setHidden(featureId: SourceFeatureId, hidden: boolean): void {
    const object = authored.get(featureId);
    if (object !== undefined) {
      object.visible = !hidden;
      return;
    }
    const handle = baked.get(featureId);
    if (handle === undefined || !setBakedVisible(handle, !hidden)) {
      diagnose(`[grandfun] ${featureId} cannot be hidden from here`);
    }
  }

  return {
    get selection(): readonly SourceFeatureId[] {
      return selection;
    },

    get authoredCount(): number {
      return authored.size;
    },

    register(entry: SelectionEntry): void {
      if (authored.has(entry.featureId) || baked.has(entry.featureId)) {
        return;
      }
      let restoreLocal: Matrix4 | null = null;
      if (entry.source === 'instance') {
        const api = asInstanced(entry.object);
        if (api !== null) {
          restoreLocal = new Matrix4();
          api.getMatrixAt(entry.index, restoreLocal);
        }
      }
      baked.set(entry.featureId, {
        object: entry.object,
        index: entry.index,
        source: entry.source,
        restoreLocal,
      });
    },

    objectOf(featureId: SourceFeatureId): Object3D | null {
      return authored.get(featureId) ?? null;
    },

    subtreeOf,
    insert,
    setHidden,

    erase(featureId: SourceFeatureId): void {
      const object = authored.get(featureId);
      if (object === undefined) {
        return;
      }
      root.remove(object);
      authored.delete(featureId);
    },

    setTransform(featureId: SourceFeatureId, transform: LocalTransform): void {
      const object = authored.get(featureId);
      if (object !== undefined) {
        writePose(object, transform);
        return;
      }
      const handle = baked.get(featureId);
      if (handle === undefined || !writeWorld(handle, composeWorld(transform))) {
        diagnose(`[grandfun] ${featureId} cannot be moved from here`);
      }
    },

    setModel(featureId: SourceFeatureId, modelId: ModelId | null): void {
      const handle = baked.get(featureId);
      const object = authored.get(featureId);

      if (modelId === null) {
        // The undo of a `replace`: the authored stand-in goes, and whatever the bake drew
        // comes back. A generated feature that was never replaced has nothing to restore.
        if (object !== undefined) {
          root.remove(object);
          authored.delete(featureId);
        }
        if (handle !== undefined) {
          setBakedVisible(handle, true);
        }
        return;
      }

      const world = handle === undefined ? null : readWorld(handle);
      const pose =
        object !== undefined
          ? poseOf(object)
          : world === null
            ? IDENTITY_TRANSFORM
            : decomposeToTransform(world);
      if (handle !== undefined) {
        // Replacing a generated building means the extrusion stops drawing and the model
        // draws in its place. Erasing the instance is not an option: the bake owns it.
        setBakedVisible(handle, false);
      }
      insert(featureId, modelId, pose);
    },

    setHeight(featureId: SourceFeatureId, heightM: number | null): void {
      const object = authored.get(featureId);
      if (object !== undefined) {
        const authoredHeight = authoredGeometryHeightM(object);
        if (authoredHeight === null) {
          diagnose(`[grandfun] ${featureId} has no measurable height`);
          return;
        }
        object.scale.setY(heightM === null ? 1 : heightM / authoredHeight);
        return;
      }

      const handle = baked.get(featureId);
      const world = handle === undefined ? null : readWorld(handle);
      if (handle === undefined || world === null) {
        diagnose(`[grandfun] ${featureId} has no height this editor can set`);
        return;
      }
      const geometryHeight = batchGeometryHeightM(handle);
      if (geometryHeight === null) {
        diagnose(`[grandfun] ${featureId} did not report a height to scale against`);
        return;
      }
      const current = decomposeToTransform(world);
      writeWorld(
        handle,
        composeWorld({
          position: current.position,
          rotation: current.rotation,
          scale: {
            x: current.scale.x,
            y: heightM === null ? 1 : heightM / geometryHeight,
            z: current.scale.z,
          },
        }),
      );
    },

    setProperty(featureId: SourceFeatureId, key: string, value: EditablePropertyValue): void {
      if (applyMaterialProperty(featureId, key, value)) {
        return;
      }
      const bag = propertiesOf(featureId);
      if (value === null) {
        bag.delete(key);
        return;
      }
      bag.set(key, value);
    },

    setSelection(featureIds: readonly SourceFeatureId[]): void {
      selection = Object.freeze([...featureIds]);
    },

    // --- ScriptHost -------------------------------------------------------

    getTransform(featureId: SourceFeatureId): LocalTransform {
      const object = authored.get(featureId);
      if (object !== undefined) {
        return poseOf(object);
      }
      const handle = baked.get(featureId);
      const world = handle === undefined ? null : readWorld(handle);
      // Total by contract: a generated script must never have to null-check, because that
      // is the check it will forget.
      return world === null ? IDENTITY_TRANSFORM : decomposeToTransform(world);
    },

    isVisible(featureId: SourceFeatureId): boolean {
      const object = authored.get(featureId);
      if (object !== undefined) {
        return object.visible;
      }
      const handle = baked.get(featureId);
      return handle === undefined ? false : isBakedVisible(handle);
    },

    setVisible(featureId: SourceFeatureId, visible: boolean): void {
      setHidden(featureId, !visible);
    },

    say(featureId: SourceFeatureId, line: string): void {
      options.say?.(featureId, line);
    },

    dispose(): void {
      for (const object of authored.values()) {
        root.remove(object);
      }
      authored.clear();
      baked.clear();
      properties.clear();
      selection = Object.freeze([]);
    },
  };
}

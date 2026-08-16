/**
 * Three.js's `TransformControls`, wired to the command stack and to the ENU grid.
 *
 * ENGINE.md sanctions the addon for the move/rotate/scale gizmo, and it is imported
 * *lazily* — `createTransformGizmo` is async and the `import()` inside it is the only
 * reference to it in the package. A player who never types `/build` never downloads it,
 * which is the whole reason it is allowed to exist inside an 8 MB budget.
 *
 * ## The proxy
 *
 * `TransformControls` transforms an `Object3D`. A selected building is not one: it is
 * instance 41 of a `BatchedMesh` that draws four hundred buildings in one call, and it has
 * no node of its own to hand over. So the gizmo drags an empty proxy object, and the pose
 * of that proxy is the edit. Multi-select works the same way — the proxy starts at the
 * primary selection's pose and {@link TransformGizmoOptions.onPreview} reports where it is
 * now, leaving the caller to apply the same delta to the rest.
 *
 * ## Why it never touches the stack
 *
 * `scene.ts` explains that a command captures the pose it is replacing at construction
 * time. This file latches that pose on pointer-down and hands both ends to
 * {@link TransformGizmoOptions.onCommit}; the caller builds the `createMoveCommand` and
 * executes it. A gizmo that pushed its own command would be a second place that knows how
 * an edit is recorded.
 *
 * ## World space, always
 *
 * `setSpace('world')` is not a preference. Translation snapping quantises along the axes of
 * the space the drag happens in, and in local space those are the *building's* axes — so a
 * building sitting at 37° to the street would snap to a grid at 37° to the city. The grid
 * exists to line edits up with the tiles, and the tiles are laid out in ENU metres.
 */

import type { LocalTransform } from '@grandfun/shared';
import { Object3D, type Camera } from 'three';
import {
  DEFAULT_SCALE_STEP,
  DEFAULT_TRANSLATE_STEP_M,
  DEFAULT_YAW_STEP_DEG,
  nextGridSnapStepM,
} from './gizmo.js';
import { normaliseTransform, transformsEqual } from './transform.js';

export const TRANSFORM_MODES = Object.freeze(['translate', 'rotate', 'scale'] as const);

export type TransformMode = (typeof TRANSFORM_MODES)[number];

/** Guards the mode arriving from a keybinding table or a chat command, both of them text. */
export function isTransformMode(value: unknown): value is TransformMode {
  return value === 'translate' || value === 'rotate' || value === 'scale';
}

const DEG_TO_RAD = Math.PI / 180;

export function yawStepRad(stepDeg: number): number {
  return stepDeg * DEG_TO_RAD;
}

/**
 * The smallest scale an object may be committed at.
 *
 * A drag that crosses the pivot takes the scale through zero and out the other side, and a
 * negative scale mirrors the geometry: face winding inverts, back-face culling eats the
 * front of the building and every lit surface goes black. That is never an edit anyone
 * meant to make, so the magnitude is clamped and the sign is dropped. 1e-3 is a millimetre
 * on a metre-scale prop — invisible, but still a number the validator and the renderer can
 * both work with, where zero is not.
 */
export const MIN_SCALE = 1e-3;

export function readObjectTransform(object: Object3D): LocalTransform {
  return normaliseTransform({
    position: { x: object.position.x, y: object.position.y, z: object.position.z },
    rotation: {
      x: object.quaternion.x,
      y: object.quaternion.y,
      z: object.quaternion.z,
      w: object.quaternion.w,
    },
    scale: { x: object.scale.x, y: object.scale.y, z: object.scale.z },
  });
}

export function writeObjectTransform(object: Object3D, transform: LocalTransform): void {
  object.position.set(transform.position.x, transform.position.y, transform.position.z);
  object.quaternion.set(
    transform.rotation.x,
    transform.rotation.y,
    transform.rotation.z,
    transform.rotation.w,
  );
  object.scale.set(transform.scale.x, transform.scale.y, transform.scale.z);
  object.updateMatrixWorld();
}

/** See {@link MIN_SCALE}. Returns the same reference when nothing needed clamping. */
export function withUsableScale(transform: LocalTransform): LocalTransform {
  const { x, y, z } = transform.scale;
  const clampedX = Math.max(Math.abs(x), MIN_SCALE);
  const clampedY = Math.max(Math.abs(y), MIN_SCALE);
  const clampedZ = Math.max(Math.abs(z), MIN_SCALE);
  if (clampedX === x && clampedY === y && clampedZ === z) {
    return transform;
  }
  return normaliseTransform({
    position: transform.position,
    rotation: transform.rotation,
    scale: { x: clampedX, y: clampedY, z: clampedZ },
  });
}

export interface TransformSnapOptions {
  /** Default `true`. Placement wants the grid; the artist turns it off for the exceptions. */
  readonly enabled?: boolean;
  readonly translateStepM?: number;
  readonly yawStepDeg?: number;
  readonly scaleStep?: number;
}

/** Shaped for `createMoveCommand({ target, from, to })`. */
export interface TransformCommit {
  readonly from: LocalTransform;
  readonly to: LocalTransform;
  /** False for a drag that ended where it began. The caller drops those. */
  readonly changed: boolean;
}

export interface TransformGizmoOptions {
  readonly camera: Camera;
  readonly domElement: HTMLElement;
  /**
   * Where the gizmo's helper and its proxy are parented.
   *
   * Not the tile root. `EditorPicker` raycasts whatever it is given, and a gizmo arrow that
   * resolves to no feature would swallow the click that was meant for the building behind
   * it on every single drag.
   */
  readonly overlay: Object3D;
  readonly snap?: TransformSnapOptions;
  /** One call per finished drag. Build and execute the command here. */
  readonly onCommit: (result: TransformCommit) => void;
  /** Every frame of a drag. For drawing the preview; the scene write is the caller's. */
  readonly onPreview?: (transform: LocalTransform) => void;
  /** True while a handle is held, so a caller can stand its own pointer handling down. */
  readonly onDraggingChanged?: (dragging: boolean) => void;
}

export interface TransformGizmo {
  readonly mode: TransformMode;
  readonly snapEnabled: boolean;
  readonly translateStepM: number;
  readonly dragging: boolean;
  /**
   * True while the pointer is over a handle, before any button has gone down.
   *
   * `dragging` cannot answer this at pointer-*down* time. Listener order decides it: the
   * overlay registers its canvas handlers when it is built and `TransformControls` registers
   * its own only once the addon has downloaded, so on the way down the overlay is asked
   * first and the drag has not started yet. The hover state is already correct by then,
   * which is what lets the overlay tell "clicked a handle" from "clicked the world".
   */
  readonly hovering: boolean;
  /** Show the handles at this pose. Called on every selection change. */
  attach(transform: LocalTransform): void;
  detach(): void;
  setMode(mode: TransformMode): void;
  setSnapEnabled(enabled: boolean): void;
  /** 0.5 → 1 → 5 → 0.5, returning the step now in force. */
  cycleGridStep(): number;
  dispose(): void;
}

/**
 * Resolves once the addon has downloaded. Await it when builder mode opens, not at startup.
 */
export async function createTransformGizmo(
  options: TransformGizmoOptions,
): Promise<TransformGizmo> {
  const { TransformControls } = await import('three/examples/jsm/controls/TransformControls.js');

  const controls = new TransformControls(options.camera, options.domElement);
  controls.setSpace('world');

  // `TransformControls` documents that the object it transforms must be in the scene graph,
  // so the proxy is parented rather than kept loose. It draws nothing: an empty `Object3D`
  // costs no draw call and cannot be raycast.
  const proxy = new Object3D();
  proxy.name = 'grandfun-transform-proxy';
  const helper = controls.getHelper();
  options.overlay.add(proxy);
  options.overlay.add(helper);

  let snapEnabled = options.snap?.enabled ?? true;
  let translateStepM = options.snap?.translateStepM ?? DEFAULT_TRANSLATE_STEP_M;
  const yawStepDeg = options.snap?.yawStepDeg ?? DEFAULT_YAW_STEP_DEG;
  const scaleStep = options.snap?.scaleStep ?? DEFAULT_SCALE_STEP;

  let dragging = false;
  let dragFrom: LocalTransform | null = null;

  function applySnap(): void {
    controls.translationSnap = snapEnabled ? translateStepM : null;
    controls.rotationSnap = snapEnabled ? yawStepRad(yawStepDeg) : null;
    controls.scaleSnap = snapEnabled ? scaleStep : null;
  }
  applySnap();

  const onMouseDown = (): void => {
    dragFrom = readObjectTransform(proxy);
  };

  const onObjectChange = (): void => {
    if (dragFrom === null) {
      return;
    }
    options.onPreview?.(withUsableScale(readObjectTransform(proxy)));
  };

  const onMouseUp = (): void => {
    const from = dragFrom;
    dragFrom = null;
    if (from === null) {
      return;
    }
    const to = withUsableScale(readObjectTransform(proxy));
    // Written back so the proxy and the committed pose cannot disagree — a scale that was
    // clamped would otherwise leave the handles drawn at the pose that was refused.
    writeObjectTransform(proxy, to);
    options.onCommit({ from, to, changed: !transformsEqual(from, to) });
  };

  const onDraggingChanged = (event: { readonly value: unknown }): void => {
    dragging = event.value === true;
    options.onDraggingChanged?.(dragging);
  };

  controls.addEventListener('mouseDown', onMouseDown);
  controls.addEventListener('objectChange', onObjectChange);
  controls.addEventListener('mouseUp', onMouseUp);
  controls.addEventListener('dragging-changed', onDraggingChanged);

  return {
    get mode(): TransformMode {
      return controls.mode;
    },

    get snapEnabled(): boolean {
      return snapEnabled;
    },

    get translateStepM(): number {
      return translateStepM;
    },

    get dragging(): boolean {
      return dragging;
    },

    get hovering(): boolean {
      return controls.axis !== null;
    },

    attach(transform: LocalTransform): void {
      writeObjectTransform(proxy, transform);
      controls.attach(proxy);
    },

    detach(): void {
      controls.detach();
      dragFrom = null;
    },

    setMode(mode: TransformMode): void {
      controls.setMode(mode);
    },

    setSnapEnabled(enabled: boolean): void {
      snapEnabled = enabled;
      applySnap();
    },

    cycleGridStep(): number {
      translateStepM = nextGridSnapStepM(translateStepM);
      applySnap();
      return translateStepM;
    },

    dispose(): void {
      controls.removeEventListener('mouseDown', onMouseDown);
      controls.removeEventListener('objectChange', onObjectChange);
      controls.removeEventListener('mouseUp', onMouseUp);
      controls.removeEventListener('dragging-changed', onDraggingChanged);
      controls.detach();
      options.overlay.remove(helper);
      options.overlay.remove(proxy);
      helper.dispose();
      controls.dispose();
    },
  };
}

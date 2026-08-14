/**
 * Where a drag puts the thing being dragged.
 *
 * This file is arithmetic. It owns no handles, listens to no pointer event, holds no
 * Three.js object and never touches the scene. The *interactive* move/rotate/scale handles
 * are `TransformControls`, wired up in `transform-controls.ts`; CLAUDE.md forbids a second
 * abstraction over what three already does, and a hand-rolled arrow would have been one.
 *
 * What is left here is the arithmetic three does not do for us: the ground-plane ray hit a
 * palette drop needs before any handle exists to grab, the ENU grid and yaw quantisers, and
 * the drag session that turns a start pose plus a ray into a `createMoveCommand`. That last
 * split is not tidiness. `scene.ts` explains that a command has to capture the pose it is
 * replacing at *construction* time, and the only code that still knows that pose is the
 * session, which latched it on pointer-down. A gizmo that executed its own command would
 * have to read the pose back out of the scene on undo, and a redo forty edits later would
 * restore whatever happened to be there.
 *
 * ## Yaw only
 *
 * Buildings and props stand up, and a bay window rotated about x is a bug rather than an
 * edit. `MoveDelta` stores a full quaternion, so free rotation stays expressible in the
 * schema — this file simply does not charge the user for a degree of freedom the city does
 * not use. A start pose that does carry tilt keeps it: yaw is composed on top rather than
 * replacing the rotation.
 *
 * ## Snap is absolute, never incremental
 *
 * Every `update` recomputes the final placement from the pose the drag *started* in plus
 * the current ray, and quantises that. Quantising a per-frame increment throws away the
 * remainder on every frame, and a drag across three blocks lands tens of centimetres off
 * the grid it was supposedly snapped to.
 */

import type { LocalTransform, Quaternion, Vec3 } from '@grandfun/shared';
import { freezeVec3, normaliseTransform, transformsEqual } from './transform.js';

// ---------------------------------------------------------------------------
// Handles
// ---------------------------------------------------------------------------

export const GIZMO_AXES = Object.freeze(['x', 'y', 'z'] as const);

export type GizmoAxis = (typeof GIZMO_AXES)[number];

export const GIZMO_HANDLE_KINDS = Object.freeze(['translate-plane', 'rotate'] as const);

export type GizmoHandleKind = (typeof GIZMO_HANDLE_KINDS)[number];

/**
 * A drag across a world-axis-aligned plane, named by the axis it faces.
 *
 * `normal: 'y'` is the ground plane and the one that gets used, because "move this building
 * along the block" is a two-axis gesture at a fixed altitude — and because it is the same
 * hit a palette drop needs to put a ghost on the pavement.
 *
 * There is no axis-constrained sibling. `TransformControls` owns the single-axis arrows,
 * and the closest-approach maths that used to back them here went with it.
 */
export interface TranslatePlaneHandle {
  readonly kind: 'translate-plane';
  readonly normal: GizmoAxis;
}

/** The yaw ring. There is one, about `+y`; see the header. */
export interface RotateHandle {
  readonly kind: 'rotate';
}

export type GizmoHandle = TranslatePlaneHandle | RotateHandle;

export function isGizmoAxis(value: unknown): value is GizmoAxis {
  return value === 'x' || value === 'y' || value === 'z';
}

/**
 * Guards the boundary the handle actually crosses: the render layer stores which handle a
 * mesh represents in `Object3D.userData`, which is typed `Record<string, unknown>`, so the
 * value coming back from a raycast is genuinely unknown rather than merely untyped.
 */
export function isGizmoHandle(value: unknown): value is GizmoHandle {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record: Record<string, unknown> = value as Record<string, unknown>;
  const kind = record['kind'];
  if (kind === 'translate-plane') {
    return isGizmoAxis(record['normal']);
  }
  return kind === 'rotate';
}

// ---------------------------------------------------------------------------
// Rays and axes
// ---------------------------------------------------------------------------

/**
 * The pointer ray in local ENU metres.
 *
 * Structurally satisfied by three's `Ray`, so the picker can hand its own scratch ray
 * straight over without copying it into a second shape.
 */
export interface DragRay {
  readonly origin: Vec3;
  readonly direction: Vec3;
}

const AXIS_VECTORS: Readonly<Record<GizmoAxis, Vec3>> = Object.freeze({
  x: Object.freeze({ x: 1, y: 0, z: 0 }),
  y: Object.freeze({ x: 0, y: 1, z: 0 }),
  z: Object.freeze({ x: 0, y: 0, z: 1 }),
});

/**
 * `|cos|` between a plane's normal and the drag ray. `1e-3` is ~0.06° from edge-on.
 *
 * A plane tolerates a far shallower angle than a line does: the ground handle is genuinely
 * useful from a low camera, and the hit stays stable until the ray is nearly in the plane.
 */
const PLANE_PARALLEL_EPSILON = 1e-3;

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** `null` for a zero-length direction, which is a caller bug rather than a geometry case. */
function unitDirection(direction: Vec3): Vec3 | null {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length < 1e-12) {
    return null;
  }
  return { x: direction.x / length, y: direction.y / length, z: direction.z / length };
}

/**
 * Where `ray` meets the axis-aligned plane through `anchor`.
 *
 * `null` when the ray is within {@link PLANE_PARALLEL_EPSILON} of lying in the plane, and
 * also when the plane is behind the pointer — a hit at negative ray distance is the mirror
 * of the gesture the user is making, not the gesture.
 */
export function intersectAxisPlane(ray: DragRay, anchor: Vec3, normal: GizmoAxis): Vec3 | null {
  const direction = unitDirection(ray.direction);
  if (direction === null) {
    return null;
  }
  const normalVector = AXIS_VECTORS[normal];

  const facing = dot(direction, normalVector);
  if (Math.abs(facing) < PLANE_PARALLEL_EPSILON) {
    return null;
  }

  const distance =
    (normalVector.x * (anchor.x - ray.origin.x) +
      normalVector.y * (anchor.y - ray.origin.y) +
      normalVector.z * (anchor.z - ray.origin.z)) /
    facing;
  if (distance < 0) {
    return null;
  }

  return freezeVec3({
    x: ray.origin.x + direction.x * distance,
    y: ray.origin.y + direction.y * distance,
    z: ray.origin.z + direction.z * distance,
  });
}

// ---------------------------------------------------------------------------
// Yaw
// ---------------------------------------------------------------------------

/**
 * Yaw about `+y`, in radians, from a quaternion that may also carry pitch and roll.
 *
 * The engine's one heading convention: yaw θ sends the forward axis `+z` to
 * `(sin θ, 0, cos θ)`, which is what `tile-mesh.ts` places props with and what the vehicle
 * steers by. Everything here agrees with it, so an angle read out of a delta and an angle
 * measured off the pointer mean the same thing.
 */
export function yawFromQuaternion(rotation: Quaternion): number {
  return Math.atan2(
    2 * (rotation.w * rotation.y + rotation.x * rotation.z),
    1 - 2 * (rotation.y * rotation.y + rotation.z * rotation.z),
  );
}

export function yawQuaternion(yawRad: number): Quaternion {
  const half = yawRad / 2;
  return Object.freeze({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
}

/** `a * b` — `a` applied after `b`, so a world-space yaw laid over an existing pose. */
function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

// ---------------------------------------------------------------------------
// Snapping
// ---------------------------------------------------------------------------

/**
 * Half a metre.
 *
 * Street scale: a doorway is ~1 m and a parking space ~2.5 m, so half a metre is fine
 * enough that nothing has to be nudged off the grid to look right, and coarse enough that
 * a row of shopfronts visibly lines up instead of merely nearly lining up.
 */
export const DEFAULT_TRANSLATE_STEP_M = 0.5;

/**
 * 15°.
 *
 * Divides 90° six ways, so the four cardinal facings a building on a street grid actually
 * wants are all on the grid, with useful diagonals between them.
 */
export const DEFAULT_YAW_STEP_DEG = 15;

const DEG_TO_RAD = Math.PI / 180;

/** A non-positive or non-finite step means "no grid", which is what the toggle turns on. */
export function snapScalar(value: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) {
    return value;
  }
  return Math.round(value / step) * step;
}

export function snapYawRad(yawRad: number, stepDeg: number): number {
  return snapScalar(yawRad, stepDeg * DEG_TO_RAD);
}

/**
 * The three grid steps the toggle cycles through, from ENGINE.md's editor requirements.
 *
 * 0.5 m places a bench against a wall, 1 m lines a row of shopfronts up, 5 m is the scale
 * at which whole buildings are shuffled along a block. Three is the most a single key can
 * cycle before the user has to look at the screen to find out where they are.
 */
export const GRID_SNAP_STEPS_M = Object.freeze([0.5, 1, 5] as const);

export type GridSnapStepM = (typeof GRID_SNAP_STEPS_M)[number];

/**
 * The next step in the cycle, wrapping. An unrecognised step restarts at the finest, which
 * is what a caller that has been running with snapping off should land on.
 */
export function nextGridSnapStepM(step: number): GridSnapStepM {
  const index = GRID_SNAP_STEPS_M.indexOf(step as GridSnapStepM);
  return GRID_SNAP_STEPS_M[(index + 1) % GRID_SNAP_STEPS_M.length] ?? GRID_SNAP_STEPS_M[0];
}

/**
 * 10% of the original size.
 *
 * Scale has no metre grid to snap to — a building scaled by 0.5 m means nothing — so the
 * step is proportional. A tenth is the coarsest step that still lets a prop be matched to
 * its neighbours by eye, and it keeps a scaled object's numbers legible in the inspector.
 */
export const DEFAULT_SCALE_STEP = 0.1;

export interface GizmoSnapOptions {
  /** Default `true`: placement wants the grid, and the artist holds a key to leave it. */
  readonly enabled?: boolean;
  readonly translateStepM?: number;
  readonly yawStepDeg?: number;
}

// ---------------------------------------------------------------------------
// The drag session
// ---------------------------------------------------------------------------

export interface GizmoDragOptions {
  readonly handle: GizmoHandle;
  /** The selection's pose at pointer-down. Captured and copied; never mutated. */
  readonly transform: LocalTransform;
  /** The pointer ray at pointer-down, in local ENU metres. */
  readonly ray: DragRay;
  readonly snap?: GizmoSnapOptions;
}

/** What a finished drag hands the caller, shaped for `createMoveCommand`. */
export interface GizmoDragResult {
  readonly from: LocalTransform;
  readonly to: LocalTransform;
  /**
   * False when the pose came back to where it started — a click that grazed a handle, or a
   * drag inside one snap step. The caller drops those rather than pushing a no-op edit
   * onto the undo stack.
   */
  readonly changed: boolean;
}

export interface GizmoDrag {
  readonly handle: GizmoHandle;
  /** The pose at pointer-down. This is the value `commit` reports as `from`. */
  readonly start: LocalTransform;
  /** The pose right now. Same reference between updates that did not move anything. */
  readonly current: LocalTransform;
  readonly changed: boolean;
  readonly snapEnabled: boolean;
  /** Pointer moved: returns the pose the selection should be drawn at. */
  update(ray: DragRay): LocalTransform;
  /**
   * Toggle the grid mid-drag. Safe precisely because snapping is applied to the final
   * placement — the pose after switching is the pose the drag would have had all along.
   */
  setSnapEnabled(enabled: boolean): void;
  commit(): GizmoDragResult;
}

/**
 * Below this radius from the pivot the pointer's angle about it is float noise, and a
 * millimetre of jitter swings the yaw through a full turn. A millimetre is also far below
 * anything the editor can resolve on screen, so nothing usable is refused.
 */
const MIN_ROTATE_RADIUS_M = 1e-3;

/** The plane a yaw drag is measured in: horizontal, through the pivot. */
const YAW_PLANE_NORMAL: GizmoAxis = 'y';

function planeAxes(normal: GizmoAxis): readonly [GizmoAxis, GizmoAxis] {
  if (normal === 'x') {
    return ['y', 'z'];
  }
  if (normal === 'y') {
    return ['x', 'z'];
  }
  return ['x', 'y'];
}

/**
 * Latch the grab on pointer-down and answer "where is it now" for the rest of the drag.
 *
 * The constraint — the drag plane, the yaw pivot — passes through the pose the drag
 * *started* in and stays there. Re-deriving it from the current pose each frame lets the
 * object drift along its own constraint under a stationary pointer.
 */
export function createGizmoDrag(options: GizmoDragOptions): GizmoDrag {
  const handle = options.handle;
  const start = normaliseTransform(options.transform);
  const translateStepM = options.snap?.translateStepM ?? DEFAULT_TRANSLATE_STEP_M;
  const yawStepDeg = options.snap?.yawStepDeg ?? DEFAULT_YAW_STEP_DEG;
  const startYawRad = yawFromQuaternion(start.rotation);
  /** The axes a translate handle is allowed to change, and therefore the ones to quantise. */
  const constrainedAxes: readonly GizmoAxis[] =
    handle.kind === 'translate-plane' ? planeAxes(handle.normal) : [];

  let snapEnabled = options.snap?.enabled ?? true;
  let current: LocalTransform = start;

  /**
   * Where the pointer sat on the constraint at pointer-down, relative to the origin.
   *
   * `null` until a ray actually meets the constraint. A drag that begins edge-on latches on
   * the first frame that resolves instead of giving up for its whole life, and that frame
   * moves nothing — which is what a user who started an impossible drag expects to see.
   */
  let grabOffset: Vec3 | null = null;
  let grabAngleRad: number | null = null;

  function constrainedPoint(ray: DragRay): Vec3 | null {
    const normal = handle.kind === 'translate-plane' ? handle.normal : YAW_PLANE_NORMAL;
    return intersectAxisPlane(ray, start.position, normal);
  }

  function translatedPosition(hit: Vec3, offset: Vec3): Vec3 {
    const moved: Record<GizmoAxis, number> = {
      x: hit.x + offset.x,
      y: hit.y + offset.y,
      z: hit.z + offset.z,
    };
    if (snapEnabled) {
      // Only the axes this handle actually moves are quantised. Snapping all three would
      // drag a building's height onto the grid because somebody nudged it east.
      for (const axis of constrainedAxes) {
        moved[axis] = snapScalar(moved[axis], translateStepM);
      }
    }
    return { x: moved.x, y: moved.y, z: moved.z };
  }

  /** The angle of a point about the pivot, or `null` when it is too close to have one. */
  function angleAt(point: Vec3): number | null {
    const offsetX = point.x - start.position.x;
    const offsetZ = point.z - start.position.z;
    if (Math.hypot(offsetX, offsetZ) < MIN_ROTATE_RADIUS_M) {
      return null;
    }
    return Math.atan2(offsetX, offsetZ);
  }

  /** How far the origin sits from the point under the pointer. Constant for the drag. */
  function offsetFrom(hit: Vec3): Vec3 {
    return freezeVec3({
      x: start.position.x - hit.x,
      y: start.position.y - hit.y,
      z: start.position.z - hit.z,
    });
  }

  function translateTo(ray: DragRay): LocalTransform {
    const hit = constrainedPoint(ray);
    if (hit === null) {
      return current;
    }
    const grab = grabOffset ?? offsetFrom(hit);
    grabOffset = grab;
    return {
      position: translatedPosition(hit, grab),
      rotation: start.rotation,
      scale: start.scale,
    };
  }

  function rotateTo(ray: DragRay): LocalTransform {
    const hit = constrainedPoint(ray);
    if (hit === null) {
      return current;
    }
    const angleRad = angleAt(hit);
    if (angleRad === null) {
      return current;
    }
    const grabAngle = grabAngleRad ?? angleRad;
    grabAngleRad = grabAngle;

    const targetYawRad = startYawRad + (angleRad - grabAngle);
    const snappedYawRad = snapEnabled ? snapYawRad(targetYawRad, yawStepDeg) : targetYawRad;
    // Composed rather than assigned, so a prop that was baked with a tilt keeps it. For the
    // upright case — every building — this is exactly `yawQuaternion(snappedYawRad)`.
    return {
      position: start.position,
      rotation: multiplyQuaternions(yawQuaternion(snappedYawRad - startYawRad), start.rotation),
      scale: start.scale,
    };
  }

  function settle(candidate: LocalTransform): LocalTransform {
    if (candidate === current) {
      return current;
    }
    const next = normaliseTransform(candidate);
    // Same reference out when nothing moved: a hover-speed stream of updates then costs the
    // render layer no scene write at all, and `changed` stays exact.
    current = transformsEqual(next, current) ? current : next;
    return current;
  }

  // Pointer-down. Where the ray meets the constraint *now* is the point the object stays
  // fixed to for the whole drag; without it, grabbing a building by its corner would snatch
  // it over to the pointer on the first frame of movement.
  const grabPoint = constrainedPoint(options.ray);
  if (grabPoint !== null) {
    if (handle.kind === 'rotate') {
      grabAngleRad = angleAt(grabPoint);
    } else {
      grabOffset = offsetFrom(grabPoint);
    }
  }

  return {
    handle,
    start,

    get current(): LocalTransform {
      return current;
    },

    get changed(): boolean {
      return !transformsEqual(start, current);
    },

    get snapEnabled(): boolean {
      return snapEnabled;
    },

    update(ray: DragRay): LocalTransform {
      return settle(handle.kind === 'rotate' ? rotateTo(ray) : translateTo(ray));
    },

    setSnapEnabled(enabled: boolean): void {
      snapEnabled = enabled;
    },

    commit(): GizmoDragResult {
      return Object.freeze({
        from: start,
        to: current,
        changed: !transformsEqual(start, current),
      });
    },
  };
}

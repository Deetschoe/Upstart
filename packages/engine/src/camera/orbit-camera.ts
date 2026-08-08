/**
 * A hand-rolled orbit camera for the editor and the benchmark fly-around.
 *
 * This deliberately does not import `three/examples/jsm/controls/OrbitControls.js`. The
 * addon is a few hundred lines of touch gestures, auto-rotate, damping modes and key
 * bindings we do not use, and the repo's rule is that nothing ships to the browser that
 * has not been budgeted. What we actually need is eighty lines of spherical arithmetic
 * around a target point, and that is what this is.
 *
 * The camera is *damped*: pointer input moves a desired yaw/pitch/distance, and the live
 * values chase it with an exponential approach. A control that maps mouse delta straight
 * onto the transform feels glued to the cursor and makes every screenshot jitter; a
 * damped one feels like it is moving a physical rig. Panning is deliberately undamped —
 * a drag-to-pan that lags behind the cursor reads as broken rather than weighted.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import { clamp, damp } from '../core/math.js';

const DEFAULT_DISTANCE_M = 60;

/**
 * Just inside straight up and straight down. At exactly ±PI/2 the look-at basis is
 * degenerate — the camera's forward axis becomes parallel to world up and roll is
 * undefined, which shows up as a violent spin at the pole.
 */
const PITCH_LIMIT_RAD = Math.PI / 2 - 0.02;

/**
 * 5 m is close enough to inspect a car's wheel arch without pushing the near plane
 * through it; 900 m frames the whole 1.2 km proving ground with room around it.
 */
const MIN_DISTANCE_M = 5;
const MAX_DISTANCE_M = 900;

/** Radians of orbit per pixel of drag. A full 180° sweep is about 630 px — one gesture. */
const ORBIT_SENSITIVITY_RAD_PER_PX = 0.005;

/**
 * Wheel dolly is multiplicative, not additive: a fixed metres-per-notch step crawls when
 * you are 900 m out and slams into the target when you are 5 m in. This is the exponent
 * applied per unit of `deltaY`, so one 100-unit notch changes distance by ~11%.
 */
const DOLLY_EXPONENT_PER_UNIT = 0.001;

/**
 * Seconds to close ~63% of the gap. Short enough that the camera is never perceptibly
 * behind the mouse, long enough to kill the single-pixel jitter of a trackpad.
 */
const ORBIT_SMOOTHING_S = 0.07;
const DOLLY_SMOOTHING_S = 0.1;

const PRIMARY_BUTTON = 0;
const SECONDARY_BUTTON = 2;

type DragMode = 'orbit' | 'pan';

export interface OrbitCameraOptions {
  readonly camera: PerspectiveCamera;
  /** Element that receives the pointer and wheel events. Normally the canvas. */
  readonly domElement: HTMLElement;
  readonly target?: { readonly x: number; readonly y: number; readonly z: number };
  readonly distanceM?: number;
}

export interface OrbitCamera {
  readonly camera: PerspectiveCamera;
  readonly enabled: boolean;
  /** Disabling releases any in-flight drag so this never fights the follow camera. */
  setEnabled(enabled: boolean): void;
  setTarget(x: number, y: number, z: number): void;
  update(deltaS: number): void;
  dispose(): void;
}

export function createOrbitCamera(options: OrbitCameraOptions): OrbitCamera {
  const { camera, domElement } = options;

  const target = new Vector3(
    options.target?.x ?? 0,
    options.target?.y ?? 0,
    options.target?.z ?? 0,
  );

  let desiredYaw = 0;
  let desiredPitch = 0.5;
  let desiredDistance = clamp(
    options.distanceM ?? DEFAULT_DISTANCE_M,
    MIN_DISTANCE_M,
    MAX_DISTANCE_M,
  );

  // Seeded to the desired values so the first frame is composed, not a swoop in from 0.
  let yaw = desiredYaw;
  let pitch = desiredPitch;
  let distance = desiredDistance;

  let enabled = true;
  let dragMode: DragMode | null = null;
  let dragPointerId: number | null = null;
  let lastClientX = 0;
  let lastClientY = 0;

  // Reused per pan event; a drag fires these at pointer rate and must not allocate.
  const rightAxis = new Vector3();
  const upAxis = new Vector3();
  const offset = new Vector3();

  function endDrag(): void {
    if (dragPointerId !== null && domElement.hasPointerCapture(dragPointerId)) {
      domElement.releasePointerCapture(dragPointerId);
    }
    dragPointerId = null;
    dragMode = null;
  }

  const onPointerDown = (event: PointerEvent): void => {
    if (!enabled || dragPointerId !== null) {
      return;
    }
    // Shift-drag is the trackpad path: a Mac trackpad has no comfortable right-drag.
    if (event.button === SECONDARY_BUTTON || (event.button === PRIMARY_BUTTON && event.shiftKey)) {
      dragMode = 'pan';
    } else if (event.button === PRIMARY_BUTTON) {
      dragMode = 'orbit';
    } else {
      return;
    }
    dragPointerId = event.pointerId;
    lastClientX = event.clientX;
    lastClientY = event.clientY;
    // Pointer capture keeps the drag alive when the cursor leaves the canvas, which is
    // routine when orbiting near the edge. Mouse events would need a document-level
    // listener to do the same thing, and would then also fight other listeners for it.
    domElement.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!enabled || dragMode === null || event.pointerId !== dragPointerId) {
      return;
    }
    const deltaX = event.clientX - lastClientX;
    const deltaY = event.clientY - lastClientY;
    lastClientX = event.clientX;
    lastClientY = event.clientY;

    if (dragMode === 'orbit') {
      desiredYaw -= deltaX * ORBIT_SENSITIVITY_RAD_PER_PX;
      desiredPitch = clamp(
        desiredPitch + deltaY * ORBIT_SENSITIVITY_RAD_PER_PX,
        -PITCH_LIMIT_RAD,
        PITCH_LIMIT_RAD,
      );
      return;
    }

    // Pan in metres, not pixels: the world under the cursor should stay under the cursor,
    // so the scale is the height of the view frustum at the target's depth divided by the
    // viewport height.
    const viewportHeightPx = domElement.clientHeight;
    if (viewportHeightPx <= 0) {
      return;
    }
    // 360 rather than 180 because this is the *half* angle: degrees to radians, halved.
    const halfFovRad = (camera.fov * Math.PI) / 360;
    const metresPerPixel = (2 * distance * Math.tan(halfFovRad)) / viewportHeightPx;

    // `lookAt` in `update` writes the quaternion directly, so the camera basis is current
    // here even though its world matrix has not been refreshed yet this frame.
    rightAxis.set(1, 0, 0).applyQuaternion(camera.quaternion);
    upAxis.set(0, 1, 0).applyQuaternion(camera.quaternion);

    // Dragging right pulls the world right, which moves the target left.
    target.addScaledVector(rightAxis, -deltaX * metresPerPixel);
    target.addScaledVector(upAxis, deltaY * metresPerPixel);
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== dragPointerId) {
      return;
    }
    endDrag();
  };

  const onWheel = (event: WheelEvent): void => {
    if (!enabled) {
      // Disabled means invisible: let the page scroll as it normally would.
      return;
    }
    event.preventDefault();
    desiredDistance = clamp(
      desiredDistance * Math.exp(event.deltaY * DOLLY_EXPONENT_PER_UNIT),
      MIN_DISTANCE_M,
      MAX_DISTANCE_M,
    );
  };

  const onContextMenu = (event: MouseEvent): void => {
    if (!enabled) {
      return;
    }
    // Right-drag is a pan gesture here, so the menu it would otherwise open is suppressed.
    event.preventDefault();
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  // `passive: false` is required or the browser ignores `preventDefault` on wheel.
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('contextmenu', onContextMenu);

  return {
    camera,

    get enabled(): boolean {
      return enabled;
    },

    setEnabled(next: boolean): void {
      if (next === enabled) {
        return;
      }
      enabled = next;
      if (!enabled) {
        endDrag();
      }
    },

    setTarget(x: number, y: number, z: number): void {
      target.set(x, y, z);
    },

    update(deltaS: number): void {
      yaw = damp(yaw, desiredYaw, ORBIT_SMOOTHING_S, deltaS);
      pitch = damp(pitch, desiredPitch, ORBIT_SMOOTHING_S, deltaS);
      distance = damp(distance, desiredDistance, DOLLY_SMOOTHING_S, deltaS);

      // Spherical offset from the target. Same convention as the follow camera: heading
      // theta looks along (sin theta, 0, cos theta), and a rising pitch lifts the camera
      // up and over rather than dropping it through the ground.
      const horizontal = Math.cos(pitch) * distance;
      offset.set(
        Math.sin(yaw) * horizontal,
        Math.sin(pitch) * distance,
        Math.cos(yaw) * horizontal,
      );

      camera.position.copy(target).add(offset);
      camera.lookAt(target);
    },

    dispose(): void {
      endDrag();
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
      domElement.removeEventListener('contextmenu', onContextMenu);
    },
  };
}

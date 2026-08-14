/**
 * Third-person follow camera.
 *
 * Yaw and pitch come from the mouse under pointer lock; position is a damped spring arm
 * behind the character. Damping is frame-rate independent — the naive `lerp(t, 0.1)`
 * gives a camera that feels different at 144 Hz than at 30, which is exactly the range
 * this has to run across.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import { NO_SWAY, type DizzySway } from './dizzy.js';

const DEFAULT_DISTANCE_M = 4.5;
const SHOULDER_HEIGHT_M = 1.55;

/** Stops just short of straight up and straight down, where yaw becomes meaningless. */
const MIN_PITCH_RAD = -0.6;
const MAX_PITCH_RAD = 1.15;

/** Radians of look per pixel of mouse movement, before the player's own multiplier. */
const MOUSE_SENSITIVITY = 0.0024;

/** Seconds for the arm to close ~63% of the gap. Small enough to feel attached. */
const POSITION_SMOOTHING_S = 0.08;

export interface FollowCamera {
  readonly camera: PerspectiveCamera;
  /** Ground-plane heading the controller resolves movement against. */
  readonly yawRad: number;
  /** True while the pointer is locked and mouse look is active. */
  readonly locked: boolean;
  /**
   * Hands the viewport to another camera, or takes it back.
   *
   * The canvas is shared and pointer lock is global, so two cameras that both claim it end
   * up fighting over one mouse. While disabled this camera neither requests a lock nor
   * consumes mouse movement, and releases any lock it is already holding — the builder's
   * fly camera does the same, and between them exactly one camera owns the mouse.
   */
  setEnabled(enabled: boolean): void;
  /**
   * Takes the mouse back, as a click on the canvas would.
   *
   * Pointer lock needs a user gesture, so this is only ever going to work when it is called
   * from inside one — closing the chat line with `Enter` or `Escape` is the case it exists
   * for. It no-ops when this camera is not the one driving, and a refused grant is not an
   * error: the player clicks, exactly as they did before.
   */
  requestLock(): void;
  /**
   * Tips the horizon without touching where the player is aiming.
   *
   * The roll lands on the view axis and the offset on the lens; neither the spring arm nor
   * {@link FollowCamera.yawRad} is touched, so the drunk camera never steers the character or
   * fights the mouse for the shot. A sway that fed back into either would be the game taking
   * the stick off the player, which the drunk gait and the speed scale already do enough of.
   */
  setSway(sway: DizzySway): void;
  /**
   * Scales mouse look. `1` is the tuned default; see `ui/accessibility.ts` for why it moves.
   *
   * A multiplier on the constant rather than a replacement for it, so the number the camera
   * was tuned with stays in this file and the setting stays a preference about it.
   */
  setLookSensitivity(scale: number): void;
  update(deltaS: number, target: Vector3): void;
  dispose(): void;
}

export interface FollowCameraOptions {
  readonly camera: PerspectiveCamera;
  /** Click target that requests pointer lock. */
  readonly domElement: HTMLElement;
  readonly distanceM?: number;
}

export function createFollowCamera(options: FollowCameraOptions): FollowCamera {
  const { camera, domElement } = options;
  const distance = options.distanceM ?? DEFAULT_DISTANCE_M;

  let yaw = 0;
  let pitch = 0.25;
  let locked = false;
  let enabled = true;
  let sway: DizzySway = NO_SWAY;
  let lookScale = 1;
  /**
   * The lens as the caller configured it, so the FOV wobble is an offset from *their* number
   * rather than from a constant this file invented. Read once: nothing else writes `fov`.
   */
  const baseFovDeg = camera.fov;

  const focus = new Vector3();
  const desired = new Vector3();
  const smoothed = new Vector3();
  let initialised = false;

  const onMouseMove = (event: MouseEvent): void => {
    if (!enabled || !locked) {
      return;
    }
    yaw -= event.movementX * MOUSE_SENSITIVITY * lookScale;
    pitch += event.movementY * MOUSE_SENSITIVITY * lookScale;
    pitch = Math.min(MAX_PITCH_RAD, Math.max(MIN_PITCH_RAD, pitch));
  };

  const onPointerLockChange = (): void => {
    locked = enabled && document.pointerLockElement === domElement;
  };

  const requestLock = (): void => {
    // In builder mode a click selects a feature, and the editor listens on the same canvas
    // without stopping propagation. Grabbing the pointer here would hide the cursor the
    // builder is aiming with and turn its picking coordinates into movement deltas.
    if (!enabled || locked) {
      return;
    }
    // Swallowed rather than reported. A browser refuses this for reasons that are not faults
    // — no user gesture behind it, or the lock was released too recently — and an unhandled
    // rejection in the console is worse than the player clicking once.
    void Promise.resolve(domElement.requestPointerLock()).catch(() => undefined);
  };

  domElement.addEventListener('click', requestLock);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', onPointerLockChange);

  return {
    camera,

    get yawRad(): number {
      return yaw;
    },

    get locked(): boolean {
      return locked;
    },

    requestLock,

    setSway(next: DizzySway): void {
      sway = next;
    },

    setLookSensitivity(scale: number): void {
      // Guarded rather than trusted: a zero or a NaN from a corrupt stored setting is a camera
      // that will not turn at all, which is indistinguishable from a dead mouse.
      lookScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    },

    setEnabled(next: boolean): void {
      enabled = next;
      if (enabled) {
        return;
      }
      // The camera object is shared with the builder's fly camera, so the lens has to be
      // handed back as it was found — a fly camera inheriting a drunk FOV is a bug that would
      // look exactly like a broken editor. The roll needs no undoing: the fly camera calls
      // `lookAt` too, which rebuilds the whole rotation on its first frame.
      sway = NO_SWAY;
      if (camera.fov !== baseFovDeg) {
        camera.fov = baseFovDeg;
        camera.updateProjectionMatrix();
      }
      // Cleared here rather than left to the `pointerlockchange` that `exitPointerLock`
      // will raise. That event is asynchronous, so until it lands this camera would still
      // report itself as holding a lock it has just given up — and waiting on an event to
      // correct your own state is the exact shape of the bug this guard exists to prevent.
      locked = false;
      if (document.pointerLockElement === domElement) {
        document.exitPointerLock();
      }
    },

    update(deltaS: number, target: Vector3): void {
      focus.set(target.x, target.y + SHOULDER_HEIGHT_M, target.z);

      // Spherical offset behind the focus point. `pitch` raises the camera as it
      // increases, so the arm swings up and over rather than sinking into the ground.
      //
      // The arm is deliberately free of the drunk sway: only the mouse decides where this
      // camera points. See the note in dizzy.ts on why the drift terms went away.
      const horizontal = Math.cos(pitch) * distance;
      desired.set(
        focus.x + Math.sin(yaw) * horizontal,
        focus.y + Math.sin(pitch) * distance,
        focus.z + Math.cos(yaw) * horizontal,
      );

      // Never let the camera go under the street. Measured from the target's feet rather than
      // from the frame origin: zero is the placeholder plane's height and nothing else's, and
      // a fixed floor stops meaning anything on a street that is eighty metres up.
      desired.y = Math.max(desired.y, target.y + 0.4);

      if (!initialised) {
        smoothed.copy(desired);
        initialised = true;
      } else {
        // 1 - e^(-dt/tau): the frame-rate-independent form of an exponential approach.
        const alpha = 1 - Math.exp(-deltaS / POSITION_SMOOTHING_S);
        smoothed.lerp(desired, alpha);
      }

      camera.position.copy(smoothed);
      camera.lookAt(focus);
      // Composed onto what `lookAt` produced, never assigned over it.
      //
      // `camera.rotation.z = roll` was the obvious way to write this and it was wrong, badly
      // enough to look like a broken game while stone cold sober. `lookAt` writes the whole
      // rotation, and expressing a yaw-then-pitch orientation in Three's default `XYZ` Euler
      // order puts a non-zero value in `z` whenever *both* are non-zero — that component is
      // not roll, it is part of how the camera is aimed. Overwriting it therefore tipped the
      // horizon by an amount that depended on where the player happened to be looking, and
      // clamping it to zero tipped it even when the sway was zero. `rotateZ` multiplies a
      // roll about the camera's own view axis onto that quaternion instead, which is the
      // thing the assignment was pretending to be. Safe to apply every frame because `lookAt`
      // has just rebuilt the rotation from scratch, so nothing accumulates.
      if (sway.rollRad !== 0) {
        camera.rotateZ(sway.rollRad);
      }

      const fov = baseFovDeg + sway.fovDeg;
      // Compared before writing: `updateProjectionMatrix` is not free, and while sober this
      // runs every frame with nothing to change.
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    },

    dispose(): void {
      domElement.removeEventListener('click', requestLock);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      if (document.pointerLockElement === domElement) {
        document.exitPointerLock();
      }
    },
  };
}

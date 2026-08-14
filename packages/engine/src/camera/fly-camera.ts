/**
 * The editor's free-look fly camera.
 *
 * ENGINE.md specifies this as the first thing editor mode needs: "Free-look, WASD + scroll
 * speed, no gravity." It is a camera detached from the character entirely — you leave your
 * body standing where it was and go look at the thing you are about to edit.
 *
 * ## Why this is not the orbit camera, and not the follow camera
 *
 * `orbit-camera.ts` rotates *around a target*, which is the right control for inspecting one
 * object and the wrong one for getting across a city block. `follow-camera.ts` is a spring
 * arm attached to a character that has gravity and a ground plane. Editing wants neither: it
 * wants to fly to a rooftop, look down, and stay there.
 *
 * ## Why the position is not damped
 *
 * The other two cameras damp their positions, and this one deliberately does not. They are
 * both chasing something that moves on its own — a character, a drag target — so a spring
 * reads as weight. Here the input *is* the position: every metre of movement was asked for
 * by a key that is held down right now, and smoothing it only makes the camera feel like it
 * is sliding on ice past the spot you were trying to stop at. Rotation is likewise raw, for
 * the same reason mouse look is raw everywhere else.
 *
 * ## Why look is on the right button, and not on click
 *
 * This camera exists to serve the editor, and the editor needs a cursor. Pointer lock hides
 * the cursor and freezes `clientX`/`clientY` at the position they had when the lock was
 * taken — `movementX`/`movementY` keep arriving, but the absolute coordinates do not move.
 * Every editor gesture is absolute: `EditorPicker.pickAt` casts a ray through the pointer,
 * a box select needs two corners, and a gizmo handle has to be grabbed where it is drawn.
 * Under a lock taken on left-click, all three of those read the same stale pixel forever.
 *
 * So look is held on the **right** button, which is what every editor viewport does and for
 * this exact reason: it leaves the left button entirely to the tool. WASD still flies with
 * no button held, because flying is how you get to the thing you are about to click on.
 */

import { Vector3, type PerspectiveCamera } from 'three';

/**
 * Metres per second at the default speed notch.
 *
 * 12 m/s is a jog-and-a-half — fast enough to cross a 250 m tile in twenty seconds, slow
 * enough to place something without overshooting. The scroll wheel is how you leave it.
 */
const DEFAULT_SPEED_MPS = 12;

/**
 * 0.5 m/s lets you creep along a facade to line an object up by eye. Below it nothing
 * appears to happen at all.
 *
 * The ceiling was 400 m/s when the largest thing this camera flew over was the 1.5 km ring-1
 * radius. `/sf` puts it over a 6.8 km model, and 400 m/s crosses that in seventeen seconds of
 * holding a key — which is the same complaint as being too slow, just further along. 1200 m/s
 * crosses it in six. Anything faster is a teleport with a key held down.
 */
const MIN_SPEED_MPS = 0.5;
const MAX_SPEED_MPS = 1200;

/**
 * Multiplicative, like the orbit camera's dolly and for the same reason: a fixed step is
 * unusably coarse at 0.5 m/s and unusably fine at 400. One 100-unit wheel notch changes
 * speed by about 30%, so the full range is a dozen comfortable flicks.
 */
const SPEED_EXPONENT_PER_UNIT = 0.0026;

/** Held shift multiplies speed. The value is a boost, not a mode — it does not latch. */
const BOOST_MULTIPLIER = 4;

const MOUSE_SENSITIVITY = 0.0024;

/** `PointerEvent.button` for the secondary button. See the header for why look lives there. */
const RIGHT_BUTTON = 2;

/**
 * Just short of straight up and straight down. At exactly ±PI/2 the look-at basis is
 * degenerate — forward becomes parallel to world up, roll is undefined, and the view snaps
 * through a half turn. The orbit camera guards the same pole for the same reason.
 */
const PITCH_LIMIT_RAD = Math.PI / 2 - 0.02;

/** What the fly camera reads each frame. Structural, so it can be driven from a test. */
export interface FlyIntent {
  /** Strafe: -1 left, +1 right. */
  readonly x: number;
  /** Forward: +1 forward, -1 back. */
  readonly z: number;
  /** Vertical: +1 up, -1 down. World up, not camera up — see `update`. */
  readonly y: number;
  readonly boost: boolean;
}

export const FLY_INTENT_STILL: FlyIntent = Object.freeze({ x: 0, z: 0, y: 0, boost: false });

export interface FlyCamera {
  readonly camera: PerspectiveCamera;
  readonly enabled: boolean;
  /** Metres per second at the current notch, before any boost. */
  readonly speedMps: number;
  /**
   * Sets the notch, clamped to the same range the wheel is. Returns the value that took.
   *
   * The scroll wheel is the player's control and this is the world's: 12 m/s is right for a
   * 250 m tile and useless over a 6.8 km model, and a caller who knows how big the thing on
   * screen is should not have to make the player discover that by holding W for a minute.
   * The return value is what lets a caller put the old speed back afterwards.
   */
  setSpeed(mps: number): number;
  /** True while the pointer is locked and mouse look is live. */
  readonly locked: boolean;
  /** Ground-plane heading, for anything that wants to place objects facing the camera. */
  readonly yawRad: number;
  /**
   * Enabling seeds position and orientation from wherever the camera already is, so
   * entering builder mode continues the current view instead of cutting to an arbitrary
   * one. Disabling releases pointer lock so this never fights the follow camera for it.
   */
  setEnabled(enabled: boolean): void;
  /** Drop the camera at a specific place, e.g. the player's head on entering builder mode. */
  placeAt(position: Vector3, yawRad: number, pitchRad: number): void;
  update(deltaS: number, intent: FlyIntent): void;
  dispose(): void;
}

export interface FlyCameraOptions {
  readonly camera: PerspectiveCamera;
  /** Where the right-drag that requests pointer lock is listened for. Normally the canvas. */
  readonly domElement: HTMLElement;
  readonly speedMps?: number;
}

export function createFlyCamera(options: FlyCameraOptions): FlyCamera {
  const { camera, domElement } = options;

  let yaw = 0;
  let pitch = 0;
  let speed = Math.min(
    MAX_SPEED_MPS,
    Math.max(MIN_SPEED_MPS, options.speedMps ?? DEFAULT_SPEED_MPS),
  );
  let enabled = false;
  let locked = false;
  /**
   * True between right-button down and right-button up.
   *
   * Tracked separately from `locked` because `requestPointerLock` resolves asynchronously: a
   * quick right-click can be released before the browser grants the lock, and without this
   * the camera would end up locked with no button held and no way out but Escape.
   */
  let looking = false;

  // Reused every frame. A camera that allocates three vectors per frame is a camera that
  // shows up in the heap-growth budget, which the F3 overlay reports and CI cares about.
  const forward = new Vector3();
  const right = new Vector3();
  const step = new Vector3();

  const onMouseMove = (event: MouseEvent): void => {
    if (!enabled || !locked) {
      return;
    }
    yaw -= event.movementX * MOUSE_SENSITIVITY;
    pitch -= event.movementY * MOUSE_SENSITIVITY;
    pitch = Math.min(PITCH_LIMIT_RAD, Math.max(-PITCH_LIMIT_RAD, pitch));
  };

  function exitLook(): void {
    looking = false;
    if (document.pointerLockElement === domElement) {
      document.exitPointerLock();
    }
  }

  const onPointerLockChange = (): void => {
    // `pointerlockchange` is a document event and the canvas is shared, so this fires for
    // *any* camera's lock — including the follow camera's, which takes one on a plain click
    // while the player is on foot. Without this guard the release below runs against a lock
    // this camera never asked for, and mouse look dies the instant the browser grants it.
    if (!enabled) {
      locked = false;
      return;
    }
    locked = document.pointerLockElement === domElement;
    // The lock arrived after the button came back up. Hand it straight back, or the view
    // spins on a mouse the user thinks they have let go of.
    if (locked && !looking) {
      document.exitPointerLock();
    }
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!enabled || event.button !== RIGHT_BUTTON) {
      return;
    }
    looking = true;
    if (!locked) {
      void domElement.requestPointerLock();
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.button !== RIGHT_BUTTON) {
      return;
    }
    exitLook();
  };

  /**
   * Right-drag would otherwise open the browser's menu over the viewport on every look.
   *
   * Only while enabled: with the fly camera off this is the game's canvas, and swallowing a
   * context menu the player asked for is not this module's business.
   */
  const onContextMenu = (event: Event): void => {
    if (enabled) {
      event.preventDefault();
    }
  };

  const onWheel = (event: WheelEvent): void => {
    if (!enabled) {
      // Disabled means invisible: let the page scroll as it normally would.
      return;
    }
    event.preventDefault();
    speed = Math.min(
      MAX_SPEED_MPS,
      Math.max(MIN_SPEED_MPS, speed * Math.exp(-event.deltaY * SPEED_EXPONENT_PER_UNIT)),
    );
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('contextmenu', onContextMenu);
  // `passive: false` is required or the browser ignores `preventDefault` on wheel.
  domElement.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  // On `document`, not the canvas: a right-drag that ends off the canvas — over the editor's
  // own dock, say — still has to release the look, or the camera stays locked.
  document.addEventListener('pointerup', onPointerUp);

  return {
    camera,

    get enabled(): boolean {
      return enabled;
    },

    get speedMps(): number {
      return speed;
    },

    setSpeed(mps: number): number {
      // `Math.max` first, so a NaN — a bounds calculation over an empty model, say — lands on
      // the minimum rather than propagating into every position the camera produces.
      speed = Math.min(MAX_SPEED_MPS, Math.max(MIN_SPEED_MPS, mps) || MIN_SPEED_MPS);
      return speed;
    },

    get locked(): boolean {
      return locked;
    },

    get yawRad(): number {
      return yaw;
    },

    setEnabled(next: boolean): void {
      if (next === enabled) {
        return;
      }
      enabled = next;
      if (!enabled) {
        exitLook();
      }
    },

    placeAt(position: Vector3, yawRad: number, pitchRad: number): void {
      camera.position.copy(position);
      yaw = yawRad;
      pitch = Math.min(PITCH_LIMIT_RAD, Math.max(-PITCH_LIMIT_RAD, pitchRad));
    },

    update(deltaS: number, intent: FlyIntent): void {
      if (!enabled) {
        return;
      }

      // Same heading convention as the follow and orbit cameras: yaw 0 looks along +z, and
      // the camera sits at (sin yaw, ., cos yaw) from what it is looking at. Forward is
      // therefore the negation of that offset.
      const cosPitch = Math.cos(pitch);
      forward.set(-Math.sin(yaw) * cosPitch, Math.sin(pitch), -Math.cos(yaw) * cosPitch);
      // Right is the *horizontal* forward crossed with world up, so it stays level at every
      // pitch. Deriving it from the camera's own up instead would roll the strafe axis as
      // you look down, and strafing would start to climb.
      right.set(Math.cos(yaw), 0, -Math.sin(yaw));

      const distance = speed * (intent.boost ? BOOST_MULTIPLIER : 1) * deltaS;

      step.set(0, 0, 0);
      step.addScaledVector(forward, intent.z);
      step.addScaledVector(right, intent.x);
      // Vertical is world up rather than camera up on purpose: "go up" while looking at the
      // ground has exactly one sensible meaning, and it is not "fly into the pavement".
      step.y += intent.y;

      // Normalise so a diagonal is not faster than a straight line — the keyboard applies
      // the same correction to the character's two axes, and this has three.
      if (step.lengthSq() > 0) {
        step.normalize().multiplyScalar(distance);
        camera.position.add(step);
      }

      camera.lookAt(
        camera.position.x + forward.x,
        camera.position.y + forward.y,
        camera.position.z + forward.z,
      );
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('contextmenu', onContextMenu);
      domElement.removeEventListener('wheel', onWheel);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerup', onPointerUp);
      exitLook();
    },
  };
}

/**
 * The builder's overhead camera — the view you build a city from.
 *
 * It looks *down* at a point on the ground and orbits around it. `WASD` slides that point
 * across the map, the wheel zooms, and a right-drag turns and tilts. There is no body, no
 * gravity, and — the part that matters most — **no pointer lock**.
 *
 * ## Why this replaced the free-look fly camera
 *
 * ENGINE.md specified the editor camera as "free-look, WASD + scroll speed, no gravity", and
 * that is what was here: a first-person camera you flew with the mouse. It was wrong twice
 * over, and the second reason is the one that actually broke the game.
 *
 * The first is that it is the wrong view for the job. Building is an overhead activity — you
 * are placing things on a plan, judging a street's width, lining a row of facades up. A
 * first-person camera puts you *in* the street at eye height, which is the view you already
 * have on foot, and every act of building starts with flying up and pitching down to
 * approximate this camera by hand.
 *
 * The second is pointer lock. Mouse look needs it; every editor gesture is incompatible with
 * it. Under a lock `clientX`/`clientY` freeze at the pixel they held when it was taken —
 * `movementX`/`movementY` keep arriving, but the absolute coordinates do not move — and
 * picking a feature, dragging a box and grabbing a gizmo handle are all absolute. So the two
 * had to take turns, and builder mode grew a mode switch: `Escape` between *looking* and
 * *cursor*, flight keys live in one and dead in the other. Then a browser refused a lock
 * request — which browsers do, freely, when one was released a moment earlier — and the
 * camera was left in a state where `WASD` did nothing and nothing on screen said why.
 *
 * A camera that never asks for the lock cannot have that bug. The cursor is on screen the
 * whole time builder mode is, the editor owns the left button permanently, and the right
 * button orbits by reading plain pointer deltas. There is no mode, so there is nothing to be
 * in the wrong one of.
 *
 * ## Why the focus is a point on the ground, not a position in the air
 *
 * Storing where the camera *is* makes zooming, orbiting and terrain-following three unrelated
 * problems. Storing what it is looking *at* makes them one: zoom is a distance along the view
 * ray, orbit is two angles about the same point, and following the hills is the focus's own
 * `y`. It is also what makes panning speed correct for free — how fast the map should slide
 * under you is a function of how much of it you can see, which is the distance.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import { damp } from '../core/math.js';

/**
 * How close and how far the camera can get to its focus.
 *
 * Six metres is about a car's length: nearer than that a single object fills the frame and the
 * near plane starts clipping the thing being inspected. 4000 m is sized to `/sf` rather than to
 * the bake — the scan is 6.8 km across, and at 4000 m a 60° lens sees roughly 4.6 km of it, so
 * the whole city fits with two flicks of the wheel rather than twenty.
 */
const MIN_DISTANCE_M = 6;
const MAX_DISTANCE_M = 4000;

/**
 * The distance builder mode opens at.
 *
 * 70 m frames a city block with its neighbours around it, at a tile size of 250 m. Close
 * enough to tell a shed from a tower, far enough that the first thing you do is not zoom out.
 */
const DEFAULT_DISTANCE_M = 70;

/**
 * The angle down from horizontal, and the two ends of it.
 *
 * 0.95 rad is about 54°: steep enough to read the ground plan the way a map does, shallow
 * enough that buildings still show a face — and a face is what you click on to select one, so
 * a straight-down default would make half the world unpickable.
 *
 * The floor at 0.12 rad (7°) is not a hard limit on looking along the street, which is a
 * legitimate thing to want when judging a skyline. The ceiling stops just short of straight
 * down because at exactly 90° the look-at basis is degenerate — forward becomes parallel to
 * world up, roll is undefined, and the view snaps through a half turn. Every camera in this
 * engine guards that same pole.
 */
const DEFAULT_TILT_RAD = 0.95;
const MIN_TILT_RAD = 0.12;
const MAX_TILT_RAD = Math.PI / 2 - 0.02;

/**
 * Pan speed as a fraction of the zoom distance, per second.
 *
 * This is the whole reason panning needs no speed control of its own. A 60° lens at distance
 * `d` shows about `1.15 × d` of ground across the frame, so 0.8 crosses roughly two-thirds of
 * a frame width per second at every zoom level — the same *felt* speed whether you are nudging
 * a shed at 10 m or crossing San Francisco at 3 km. The fly camera needed a scroll-wheel speed
 * notch and a boost key precisely because it did not have this, and both were things the player
 * had to discover before the camera became usable.
 *
 * The floor keeps the closest zoom from feeling stuck; at 6 m the proportional rate alone would
 * be under 5 m/s.
 */
const PAN_PER_DISTANCE = 0.8;
const MIN_PAN_MPS = 5;

/**
 * Multiplicative zoom, like the orbit camera's dolly and for the same reason: a fixed step is
 * unusably coarse at 6 m and unusably fine at 4000. One 100-unit wheel notch is about 30%, so
 * the full range is two dozen comfortable flicks.
 */
const ZOOM_EXPONENT_PER_UNIT = 0.0026;

/**
 * Radians of orbit per pixel of right-drag.
 *
 * A 300 px drag — a comfortable one, without lifting the wrist — turns about 100°, so getting
 * to the other side of a building is one gesture rather than four. Unlocked pointer deltas are
 * in CSS pixels, which is what makes this a stable number across displays.
 */
const ORBIT_PER_PIXEL = 0.0058;

/**
 * How fast the focus settles onto the ground beneath it.
 *
 * The focus tracks terrain height so that panning across San Francisco's hills does not bury
 * the camera in one or leave it hanging over a valley. Damped rather than snapped because a
 * height sampler answers per-metre and a camera that follows it exactly jitters over a kerb.
 * 0.18 s is short enough that a hillside feels solid and long enough to swallow the noise.
 */
const GROUND_TAU_S = 0.18;

/** `PointerEvent.button` for the secondary button, which is the orbit gesture. */
const RIGHT_BUTTON = 2;

/** What the camera reads each frame. Structural, so it can be driven from a test. */
export interface GodIntent {
  /** Strafe across the view: -1 left, +1 right. */
  readonly x: number;
  /** Pan along the view: +1 away from the camera, -1 toward it. */
  readonly z: number;
}

export const GOD_INTENT_STILL: GodIntent = Object.freeze({ x: 0, z: 0 });

export interface GodCamera {
  readonly camera: PerspectiveCamera;
  readonly enabled: boolean;
  /** The point on the ground the camera is looking at. A copy — mutating it does nothing. */
  readonly focus: Vector3;
  /** Metres from the focus to the camera. */
  readonly distanceM: number;
  /** Ground-plane heading, for anything that wants to place objects facing the camera. */
  readonly yawRad: number;
  /** Angle down from horizontal, in radians. Always positive: this camera looks down. */
  readonly tiltRad: number;
  /** True while a right-drag is turning the view. */
  readonly orbiting: boolean;
  /** Sets the zoom distance, clamped to the range the wheel is. Returns the value that took. */
  setDistance(metres: number): number;
  /** The same orbit for two fingers: right and down are positive, as for `FollowCamera.look`. */
  turn(yawRad: number, tiltRad: number): void;
  /**
   * Points the camera at a spot on the ground, keeping the current zoom and tilt.
   *
   * @param yawRad Optional. Entering builder mode passes the follow camera's heading so the
   * view lifts off the character's shoulder rather than cutting to an arbitrary compass point.
   */
  focusOn(x: number, groundY: number, z: number, yawRad?: number): void;
  setEnabled(enabled: boolean): void;
  update(deltaS: number, intent: GodIntent): void;
  dispose(): void;
}

export interface GodCameraOptions {
  readonly camera: PerspectiveCamera;
  /** Where the wheel and the orbit drag are listened for. Normally the canvas. */
  readonly domElement: HTMLElement;
  /**
   * Ground height under a point, if the world knows one.
   *
   * Optional because the camera is perfectly usable over a flat bake without it, and because
   * a camera that hard-required a terrain sampler could not be constructed before the terrain
   * exists. Without it the focus keeps whatever height it was last given.
   */
  readonly groundHeightAt?: (x: number, z: number) => number;
  readonly distanceM?: number;
}

function clamp(value: number, low: number, high: number): number {
  // `Math.max` first so a NaN — an empty model's bounds, a corrupt stored setting — lands on
  // the low end rather than propagating into every position the camera produces.
  return Math.min(high, Math.max(low, value) || low);
}

export function createGodCamera(options: GodCameraOptions): GodCamera {
  const { camera, domElement, groundHeightAt } = options;

  const focus = new Vector3();
  let yaw = 0;
  let tilt = DEFAULT_TILT_RAD;
  let distance = clamp(options.distanceM ?? DEFAULT_DISTANCE_M, MIN_DISTANCE_M, MAX_DISTANCE_M);
  let enabled = false;

  /** The pointer id of the right-drag in flight, or null. Ids, so a second pointer is ignored. */
  let orbitPointer: number | null = null;
  let lastX = 0;
  let lastY = 0;

  // Reused every frame. A camera that allocates per frame shows up in the heap-growth budget,
  // which the F3 overlay reports and CI cares about.
  const ahead = new Vector3();
  const right = new Vector3();
  const step = new Vector3();

  /** Where the camera sits, given the focus, the angles and the distance. */
  function place(): void {
    const horizontal = Math.cos(tilt) * distance;
    camera.position.set(
      focus.x + Math.sin(yaw) * horizontal,
      focus.y + Math.sin(tilt) * distance,
      focus.z + Math.cos(yaw) * horizontal,
    );
    camera.lookAt(focus.x, focus.y, focus.z);
  }

  const turn = (yawRad: number, tiltRad: number): void => {
    yaw -= yawRad;
    tilt = clamp(tiltRad + tilt, MIN_TILT_RAD, MAX_TILT_RAD);
    place();
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!enabled || event.button !== RIGHT_BUTTON || orbitPointer !== null) {
      return;
    }
    orbitPointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    // Captured so a drag that wanders off the canvas — over the editor's dock, off the window
    // edge — keeps turning the view instead of stopping halfway through the gesture.
    //
    // Guarded because a browser is allowed to refuse: Chromium throws `InvalidStateError` from
    // `setPointerCapture` for as long as anything holds a pointer lock. A refused *capture*
    // must not cost the *orbit*. The throw lands two lines after `orbitPointer` was set, so an
    // unguarded call leaves the camera believing a drag is live while every later `pointermove`
    // turns nothing — a right-drag that does exactly nothing, which is the bug this replaced.
    // Capture only buys the tail of a drag that leaves the canvas, so going without it costs
    // that and nothing more. Swallowed rather than reported for the reason `follow-camera.ts`
    // swallows a refused lock: a browser saying no here is not a fault.
    try {
      domElement.setPointerCapture(event.pointerId);
    } catch {
      // The orbit above is already live; there is nothing to undo and nothing to tell anyone.
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (orbitPointer !== event.pointerId) {
      return;
    }
    // Client deltas rather than `movementX`/`movementY`: without a pointer lock the two agree,
    // and client coordinates are the ones that cannot be affected by a lock taken elsewhere.
    turn((event.clientX - lastX) * ORBIT_PER_PIXEL, (event.clientY - lastY) * ORBIT_PER_PIXEL);
    lastX = event.clientX;
    lastY = event.clientY;
  };

  const endOrbit = (event: PointerEvent): void => {
    if (orbitPointer !== event.pointerId) {
      return;
    }
    orbitPointer = null;
    if (domElement.hasPointerCapture(event.pointerId)) {
      domElement.releasePointerCapture(event.pointerId);
    }
  };

  /** A right-drag would otherwise open the browser's menu over the viewport on every orbit. */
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
    distance = clamp(
      distance * Math.exp(event.deltaY * ZOOM_EXPONENT_PER_UNIT),
      MIN_DISTANCE_M,
      MAX_DISTANCE_M,
    );
    place();
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', endOrbit);
  domElement.addEventListener('pointercancel', endOrbit);
  domElement.addEventListener('contextmenu', onContextMenu);
  // `passive: false` is required or the browser ignores `preventDefault` on wheel.
  domElement.addEventListener('wheel', onWheel, { passive: false });

  return {
    camera,

    get enabled(): boolean {
      return enabled;
    },

    get focus(): Vector3 {
      return focus.clone();
    },

    get distanceM(): number {
      return distance;
    },

    get yawRad(): number {
      return yaw;
    },

    get tiltRad(): number {
      return tilt;
    },

    get orbiting(): boolean {
      return orbitPointer !== null;
    },

    setDistance(metres: number): number {
      distance = clamp(metres, MIN_DISTANCE_M, MAX_DISTANCE_M);
      place();
      return distance;
    },

    turn(yawRad: number, tiltRad: number): void {
      if (enabled && (yawRad !== 0 || tiltRad !== 0)) turn(yawRad, tiltRad);
    },

    focusOn(x: number, groundY: number, z: number, yawRad?: number): void {
      focus.set(x, groundY, z);
      if (yawRad !== undefined) {
        yaw = yawRad;
      }
      place();
    },

    setEnabled(next: boolean): void {
      if (next === enabled) {
        return;
      }
      enabled = next;
      if (!enabled) {
        orbitPointer = null;
        return;
      }
      // Placed on the way in rather than waiting for the first `update`: builder mode can be
      // entered on a frame where nothing is held, and a camera that only moves when a key is
      // down would spend that frame wherever the follow camera left it.
      place();
    },

    update(deltaS: number, intent: GodIntent): void {
      if (!enabled) {
        return;
      }

      // Same heading convention as the follow and orbit cameras: yaw 0 puts the camera at
      // +z from its focus, so "away from the camera" is -z.
      ahead.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      right.set(Math.cos(yaw), 0, -Math.sin(yaw));

      const metres = Math.max(MIN_PAN_MPS, distance * PAN_PER_DISTANCE) * deltaS;
      step.set(0, 0, 0);
      step.addScaledVector(ahead, intent.z);
      step.addScaledVector(right, intent.x);
      // Normalised so a diagonal is not faster than a straight line, the same correction the
      // keyboard applies to the character's two axes.
      if (step.lengthSq() > 0) {
        step.normalize().multiplyScalar(metres);
        focus.x += step.x;
        focus.z += step.z;
      }

      if (groundHeightAt !== undefined) {
        // Damped, not assigned: the sampler answers per-metre, and a focus pinned exactly to it
        // steps over every kerb. Height is the only axis that is not direct input — x and z come
        // straight off the keys — so it is the only one this camera smooths. Damping an axis the
        // player is driving directly reads as lag, which is why the other two are raw.
        focus.y = damp(focus.y, groundHeightAt(focus.x, focus.z), GROUND_TAU_S, deltaS);
      }

      place();
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', endOrbit);
      domElement.removeEventListener('pointercancel', endOrbit);
      domElement.removeEventListener('contextmenu', onContextMenu);
      domElement.removeEventListener('wheel', onWheel);
      orbitPointer = null;
    },
  };
}

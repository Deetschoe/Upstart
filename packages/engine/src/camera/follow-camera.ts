/**
 * Third-person follow camera.
 *
 * Yaw and pitch come from the mouse under pointer lock; position is a damped spring arm
 * behind the character. Damping is frame-rate independent — the naive `lerp(t, 0.1)`
 * gives a camera that feels different at 144 Hz than at 30, which is exactly the range
 * this has to run across.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import { pointerHolder, releasePointer } from '../input/pointer-lock.js';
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
   * The canvas is shared, so two cameras that both read the mouse end up fighting over it.
   * While disabled this camera neither requests a lock nor consumes mouse movement, and
   * releases any lock it is already holding — which is also what frees the cursor for the
   * builder, whose overhead camera never takes a lock at all.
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
  /**
   * Turns the camera from something other than the mouse, in radians before the player's own
   * sensitivity. Needs no pointer lock: a stick has no cursor to hide.
   */
  look(yawRad: number, pitchRad: number): void;
  /** Swings the arm part of the way round towards a heading. `amount` is `0`–`1`. */
  easeYaw(targetRad: number, amount: number): void;
  /**
   * Keeps the view as it is while something else has the mouse, such as the map.
   *
   * Nothing turns it then: no mouse, stick, finger or car. It also gives back a pointer lock that
   * is only granted after it was let go of, which a browser does whenever the click that asked
   * for it and the key that opened the map are close together. The arm still follows the player.
   */
  setHeld(isHeld: boolean): void;
  /** Points the arm at once, for a scene that starts facing somewhere in particular. */
  setYaw(yawRad: number): void;
  /**
   * Shows what is behind instead, from the next {@link FollowCamera.update}. `null` ends it.
   *
   * A cut both ways, and only the picture: {@link FollowCamera.yawRad} still answers with the
   * view this one replaces, so whoever is walking keeps walking the way they were. That view
   * goes on being kept up out of sight, which is why it is exactly there again on release. The
   * mouse and the stick turn neither while it lasts.
   */
  setLookBack(view: LookBackView | null): void;
  /**
   * Skips the smoothing on the next frame.
   *
   * For a teleport: the arm otherwise flies from the old place to the new one, straight through
   * whatever part of the city is between them.
   */
  snap(): void;
  /** Further away from something large: metres more from its middle to its end than a car has. */
  standOff(halfLongerM: number): void;
  update(deltaS: number, target: Vector3): void;
  dispose(): void;
}

export interface LookBackView {
  /**
   * Heading of the vehicle being ridden, or `null` on foot. In a vehicle behind is behind the
   * vehicle, wherever the player had turned the camera, and it stays there round a corner.
   */
  readonly rideHeadingRad: number | null;
  /** Something with a roof, which the camera must not end up under when there is no room. */
  readonly hasRoof: boolean;
}

export interface FollowCameraOptions {
  readonly camera: PerspectiveCamera;
  /** Click target that requests pointer lock. */
  readonly domElement: HTMLElement;
  readonly distanceM?: number;
  /**
   * How much of the arm is clear of walls, `0`–`1`, from the point looked at to where the camera
   * wants to be. Left out, the camera goes wherever the player swings it, walls included.
   */
  readonly clearance?: (from: Vector3, to: Vector3) => number;
  /** Whether the view is dragged by a finger, which needs no pointer lock. */
  readonly isByTouch?: () => boolean;
}

/** The arm never closes further than this, so a wall behind the player is not their own neck. */
const MIN_ARM = 0.28;
/** Out again slowly. In is immediate, because every late frame is one spent inside a wall. */
const ARM_RELEASE_S = 0.35;

/** In a vehicle the view behind has a pitch of its own, low enough to see down the street. */
const RIDE_BACK_PITCH_RAD = 0.24;
/**
 * Closer than this to a car's middle, the camera would be over the bonnet or behind the
 * windscreen: nose to a wall, which is when a driver most wants to see behind. Then it looks
 * back from just over the roof, until there is comfortably room again.
 */
const ROOF_BELOW_M = 3;
const ROOF_UNTIL_M = 3.6;
const ROOF_RISE_M = 0.55;

/** How much further behind the camera hangs for every metre a vehicle is longer that way. */
const STAND_OFF = 1.5;

const wrapped = (angleRad: number): number => Math.atan2(Math.sin(angleRad), Math.cos(angleRad));

export function createFollowCamera(options: FollowCameraOptions): FollowCamera {
  const { camera, domElement } = options;
  const ownDistance = options.distanceM ?? DEFAULT_DISTANCE_M;
  let distance = ownDistance;
  let awayM = 0;

  let yaw = 0;
  let pitch = 0.25;
  let locked = false;
  let enabled = true;
  let held = false;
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
  let arm = 1;

  let isLookingBack = false;
  let backRideRad: number | null = null;
  let backHasRoof = false;
  let backArm: number | null = null;
  let isOverRoof = false;
  const aim = new Vector3();

  /**
   * The spring arm the other way round, without the spring: the lag that makes the normal view
   * feel attached would here let the car run into the camera at speed.
   */
  function drawBack(deltaS: number, floorY: number): void {
    const backYaw = backRideRad ?? yaw + Math.PI;
    const backPitch = backRideRad === null ? pitch : RIDE_BACK_PITCH_RAD;
    const horizontal = Math.cos(backPitch) * distance;
    desired.set(
      focus.x + Math.sin(backYaw) * horizontal,
      Math.max(focus.y + Math.sin(backPitch) * distance, floorY),
      focus.z + Math.cos(backYaw) * horizontal,
    );
    const clear = Math.max(MIN_ARM, options.clearance?.(focus, desired) ?? 1);
    backArm =
      backArm === null || clear < backArm
        ? clear
        : backArm + (clear - backArm) * (1 - Math.exp(-deltaS / ARM_RELEASE_S));
    const reachM = backArm * distance;
    isOverRoof = backHasRoof && reachM < (isOverRoof ? ROOF_UNTIL_M : ROOF_BELOW_M);
    if (isOverRoof) {
      camera.position.set(focus.x, focus.y + ROOF_RISE_M, focus.z);
      aim.copy(focus).addScaledVector(desired.sub(focus), -1);
      camera.lookAt(aim);
      return;
    }
    camera.position.copy(desired.sub(focus).multiplyScalar(backArm).add(focus));
    camera.lookAt(focus);
  }

  function turn(yawRad: number, pitchRad: number): void {
    if (isLookingBack || held) {
      return;
    }
    yaw -= yawRad * lookScale;
    pitch = Math.min(MAX_PITCH_RAD, Math.max(MIN_PITCH_RAD, pitch + pitchRad * lookScale));
  }

  const onMouseMove = (event: MouseEvent): void => {
    if (!enabled || !locked) {
      return;
    }
    turn(event.movementX * MOUSE_SENSITIVITY, event.movementY * MOUSE_SENSITIVITY);
  };

  const letPointerGo = (): void => {
    locked = false;
    if (pointerHolder() === domElement) {
      releasePointer();
    }
  };

  const onPointerLockChange = (): void => {
    if (held) {
      letPointerGo();
      return;
    }
    locked = enabled && pointerHolder() === domElement;
  };

  const requestLock = (): void => {
    // In builder mode a click selects a feature, and the editor listens on the same canvas
    // without stopping propagation. Grabbing the pointer here would hide the cursor the
    // builder is aiming with and turn its picking coordinates into movement deltas.
    // And a finger drags the view without one: a phone never gives a lock to anybody.
    if (!enabled || held || locked || options.isByTouch?.() === true) {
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

    look(yawRad: number, pitchRad: number): void {
      if (enabled) {
        turn(yawRad, pitchRad);
      }
    },

    easeYaw(targetRad: number, amount: number): void {
      if (enabled && !held && !isLookingBack) {
        // The short way round, whatever the two angles have wound up to.
        yaw += wrapped(targetRad - yaw) * amount;
      }
    },

    setHeld(isHeld: boolean): void {
      if (held === isHeld) {
        return;
      }
      held = isHeld;
      if (held) {
        letPointerGo();
      }
    },

    setYaw(yawRad: number): void {
      yaw = yawRad;
    },

    setLookBack(view: LookBackView | null): void {
      if (view === null) {
        isLookingBack = false;
        backRideRad = null;
        backArm = null;
        isOverRoof = false;
        return;
      }
      if (backRideRad !== null && view.rideHeadingRad !== null) {
        // The view being kept rides along, or letting go after a corner would be a look out of
        // the side window.
        yaw += wrapped(view.rideHeadingRad - backRideRad);
      }
      isLookingBack = true;
      backRideRad = view.rideHeadingRad;
      backHasRoof = view.hasRoof;
    },

    snap(): void {
      initialised = false;
      backArm = null;
    },

    setEnabled(next: boolean): void {
      enabled = next;
      if (enabled) {
        return;
      }
      // The camera object is shared with the builder's overhead camera, so the lens has to be
      // handed back as it was found — an editor camera inheriting a drunk FOV is a bug that
      // would look exactly like a broken editor. The roll needs no undoing: the overhead
      // camera calls `lookAt` too, which rebuilds the whole rotation on its first frame.
      sway = NO_SWAY;
      if (camera.fov !== baseFovDeg) {
        camera.fov = baseFovDeg;
        camera.updateProjectionMatrix();
      }
      // Cleared here rather than left to the `pointerlockchange` that `exitPointerLock`
      // will raise. That event is asynchronous, so until it lands this camera would still
      // report itself as holding a lock it has just given up — and waiting on an event to
      // correct your own state is the exact shape of the bug this guard exists to prevent.
      letPointerGo();
    },

    standOff(halfLongerM: number): void {
      awayM = halfLongerM * STAND_OFF;
    },

    update(deltaS: number, target: Vector3): void {
      distance += (ownDistance + awayM - distance) * (1 - Math.exp(-3 * deltaS));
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

      if (options.clearance !== undefined) {
        const clear = Math.max(MIN_ARM, options.clearance(focus, desired));
        arm =
          clear < arm || !initialised
            ? clear
            : arm + (clear - arm) * (1 - Math.exp(-deltaS / ARM_RELEASE_S));
        desired.sub(focus).multiplyScalar(arm).add(focus);
      }

      if (!initialised) {
        smoothed.copy(desired);
        initialised = true;
      } else {
        // 1 - e^(-dt/tau): the frame-rate-independent form of an exponential approach.
        const alpha = 1 - Math.exp(-deltaS / POSITION_SMOOTHING_S);
        smoothed.lerp(desired, alpha);
      }

      if (isLookingBack) {
        drawBack(deltaS, target.y + 0.4);
      } else {
        camera.position.copy(smoothed);
        camera.lookAt(focus);
      }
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
      if (pointerHolder() === domElement) {
        releasePointer();
      }
    },
  };
}

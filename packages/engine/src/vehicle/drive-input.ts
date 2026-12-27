/**
 * Driving intent: keys in, a {@link VehicleInput} out.
 *
 * Split in two on purpose. {@link driveInputFromAxes} is pure — two axes, a handbrake flag
 * and the current speed become throttle, brake and steer with no DOM anywhere in sight, so
 * "does pulling back at 30 m/s brake or slam into reverse?" is answered by an assertion in
 * Node rather than by driving the car and seeing. {@link createDriveInput} is the thin part
 * that owns the listeners and holds no rules at all.
 *
 * ## Speed has to come from the caller
 *
 * `sample()` cannot resolve throttle against brake, because the split depends on how fast
 * the car is already going and the keyboard does not know that. So `sample()` returns the
 * *axes*: `throttle` carries the raw forward axis, and `brake` is left at zero because
 * nothing here can yet tell a brake from a downshift into reverse. The frame loop finishes
 * the job where the speed is in scope:
 *
 * ```ts
 * const axes = driveInput.sample();
 * const input = driveInputFromAxes(axes.throttle, axes.steer, driveInput.handbrake,
 *                                  vehicle.state.speedMps);
 * vehicle.update(input, deltaS);
 * ```
 *
 * Skipping that second call still drives — it just loses the reverse threshold, so tapping
 * S at speed engages reverse gear instead of the brakes.
 *
 * This module deliberately does not use `input/keyboard.ts`. That one latches edges for the
 * on-foot controller and owns a chat-capture mode; driving needs neither, and coupling the
 * two would mean every change to walking risks the car.
 */

import { clamp } from '../core/math.js';
import { NEUTRAL_INPUT, resolveDriveInput, type VehicleInput } from './vehicle-math.js';

/**
 * `event.code`, not `event.key`.
 *
 * `code` is the physical key. On AZERTY `event.key` for the W position reports "z", and on
 * any layout it changes when a modifier is held — a driving binding means the key under
 * your finger, so it has to be the code.
 */
/**
 * `Space` accelerates, alongside `W`. In the runtime it is also the boost key — see
 * `boost-meter.ts`, which spends a twenty-second meter for as long as it is held — so the two
 * are one gesture: `Space` is "go", `W` is "go without spending anything".
 */
const CODES_FORWARD = ['KeyW', 'ArrowUp', 'Space'];
const CODES_BACK = ['KeyS', 'ArrowDown'];
const CODES_LEFT = ['KeyA', 'ArrowLeft'];
const CODES_RIGHT = ['KeyD', 'ArrowRight'];
/**
 * `Shift`, because `Space` took the throttle.
 *
 * It is the only other key already bound to a *hold*, and a car has no use for a sprint, so
 * nothing is displaced. Both sides, since a handbrake is reached for without looking.
 */
const CODES_HANDBRAKE = ['ShiftLeft', 'ShiftRight'];

/** The only keys the page would otherwise act on itself: all of these scroll it. */
const CODES_SCROLL = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export interface DriveInput {
  /**
   * This frame's axes, packed as a {@link VehicleInput}: `throttle` is the raw forward
   * axis (`-1`…`+1`), `steer` is `+1` for right, `handbrake` is already final. Pass it
   * through {@link driveInputFromAxes} with the car's speed before stepping the dynamics.
   */
  sample(): VehicleInput;
  readonly handbrake: boolean;
  dispose(): void;
}

/**
 * Turns raw axes into the throttle/brake/steer triple the dynamics take.
 *
 * `resolveDriveInput` owns the interesting half: pulling back brakes while the car is
 * moving forward and only becomes reverse once it has actually stopped.
 *
 * **The handbrake passes straight through, and does not touch the throttle.** It used to be
 * `brake: 1` — 20 kN, more retardation than the footbrake — so the key that is supposed to
 * rotate the car stopped it dead instead. It is its own channel in `vehicle-math.ts` now,
 * and holding it with the throttle down is not a contradiction to be resolved here: power
 * through a slide is how you hold one.
 */
export function driveInputFromAxes(
  forwardAxis: number,
  steerAxis: number,
  handbrake: boolean,
  speedMps: number,
  burnout = 0,
): VehicleInput {
  const drive = resolveDriveInput(forwardAxis, speedMps);
  return {
    throttle: drive.throttle,
    brake: drive.brake,
    steer: clamp(steerAxis, -1, 1),
    handbrake: handbrake ? 1 : 0,
    burnout,
  };
}

function anyHeld(held: ReadonlySet<string>, codes: readonly string[]): boolean {
  return codes.some((code) => held.has(code));
}

export function createDriveInput(target: Window | HTMLElement = window): DriveInput {
  const held = new Set<string>();

  const onKeyDown = (event: KeyboardEvent): void => {
    // Cmd-R, Ctrl-W and friends belong to the browser. Swallowing a chord is how a page
    // ends up trapping the player in a tab they cannot reload.
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    held.add(event.code);
    if (CODES_SCROLL.includes(event.code)) {
      event.preventDefault();
    }
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    held.delete(event.code);
  };

  // A tab switch, an alert or a pointer-lock exit steals the keyup and leaves the key
  // held for ever. Without this, alt-tabbing while accelerating means coming back to a
  // car that has driven itself across the map at full throttle.
  const onBlur = (): void => {
    held.clear();
  };

  const node: EventTarget = target;
  node.addEventListener('keydown', onKeyDown as EventListener);
  node.addEventListener('keyup', onKeyUp as EventListener);
  window.addEventListener('blur', onBlur);

  return {
    get handbrake(): boolean {
      return anyHeld(held, CODES_HANDBRAKE);
    },

    sample(): VehicleInput {
      const forward = (anyHeld(held, CODES_FORWARD) ? 1 : 0) - (anyHeld(held, CODES_BACK) ? 1 : 0);
      // +1 is right, matching `VehicleInput.steer` and the sign of `steerRad`.
      const steer = (anyHeld(held, CODES_RIGHT) ? 1 : 0) - (anyHeld(held, CODES_LEFT) ? 1 : 0);
      const handbrake = anyHeld(held, CODES_HANDBRAKE);
      if (forward === 0 && steer === 0 && !handbrake) {
        return NEUTRAL_INPUT;
      }
      return { throttle: forward, brake: 0, steer, handbrake: handbrake ? 1 : 0 };
    },

    dispose(): void {
      node.removeEventListener('keydown', onKeyDown as EventListener);
      node.removeEventListener('keyup', onKeyUp as EventListener);
      window.removeEventListener('blur', onBlur);
      held.clear();
    },
  };
}

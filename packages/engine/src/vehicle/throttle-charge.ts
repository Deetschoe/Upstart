/**
 * The accelerator that builds: hold `Space` and the car keeps finding more.
 *
 * A car with a fixed top speed is a car you have already met by the end of the first block.
 * This gives holding the throttle a second meaning — the longer it is *held*, the more engine
 * and the more top end there is — so a straight run down Van Ness is a different thing from
 * the same run taken in bursts. Twenty-five seconds is deliberately longer than any block in
 * San Francisco: nobody reaches the top of this on the way to somewhere, only by choosing to.
 *
 * ## Why it moves the tuning rather than the speed
 *
 * The obvious implementation adds force, or adds metres per second. Both fight the model.
 * `longitudinalForceN` tapers the engine to nothing as the car nears `maxSpeedMps`, so extra
 * force near the top does almost nothing, and writing the speed directly would bypass drag,
 * the grip ceiling and the zero-crossing guard all at once. Raising the *ceiling* the taper
 * measures against is the change that actually reads as more car, and every other rule in
 * `vehicle-math.ts` keeps working untouched.
 *
 * ## What the numbers actually buy
 *
 * `maxSpeedMps` is not the speed the car reaches — drag is, and quadratic drag wins long
 * before the tuned ceiling. Solving `engineForce·(1 − v/vmax) = 3.2v² + 90v` on the default
 * tuning puts the real terminal speed at about **27 m/s (61 mph)**, against a nominal 45. At
 * full charge the same solve gives about **44 m/s (98 mph)**. So the gains below are sized
 * against the equilibrium they actually move, not against the number they multiply: 1.8 on
 * both is a car that ends up two thirds faster than it started, and anything smaller
 * disappeared into the drag term and felt like nothing at all for twenty-five seconds of
 * holding a key.
 *
 * Both gains move together on purpose. Top end alone would give a car that takes a minute to
 * use it; engine alone would give a quicker car with the same ceiling, which is a car that
 * stops improving after four seconds.
 */

import { clamp, lerp } from '../core/math.js';
import type { VehicleTuning } from './vehicle-math.js';

/**
 * Seconds of held throttle from nothing to everything.
 *
 * The whole feature is this number being long. At five seconds it is a boost button with an
 * extra step; at twenty-five the player is choosing to commit to a straight, which is a
 * decision a city grid can punish.
 */
export const CHARGE_RAMP_S = 25;

/**
 * Seconds for a full charge to bleed away with the throttle released.
 *
 * Not instant, and not symmetric. Lifting to take a corner is *driving*, and a rule that
 * dumped the charge for it would mean the fast car is only ever available on a straight you
 * entered slowly. Six seconds is long enough to keep most of it through a junction and short
 * enough that a stop costs you the run.
 */
export const CHARGE_RELEASE_S = 6;

/** Multipliers on the engine and the ceiling at full charge. See the note above on sizing. */
export const CHARGE_ENGINE_GAIN = 1.8;
export const CHARGE_TOP_SPEED_GAIN = 1.8;

/**
 * Advances the charge by one step.
 *
 * @param charge `0`–`1`, this frame's starting value.
 * @param accelerating Whether the throttle is *held*. A tap that starts and ends inside one
 * frame is not holding, which is the distinction the whole feature rests on.
 * @param braking Touching the brake empties it outright rather than starting the six-second
 * bleed. A car you just stood on the brakes for is not a car that has been pinned at full
 * throttle for twenty seconds, and letting the charge survive a stop would make it a resource
 * to hoard between corners instead of a reward for commitment.
 */
export function updateThrottleCharge(
  charge: number,
  accelerating: boolean,
  braking: boolean,
  deltaS: number,
): number {
  if (braking) {
    return 0;
  }
  const current = clamp(charge, 0, 1);
  if (deltaS <= 0) {
    return current;
  }
  const rate = accelerating ? deltaS / CHARGE_RAMP_S : -(deltaS / CHARGE_RELEASE_S);
  const next = clamp(current + rate, 0, 1);
  // Snapped rather than left at the 3e-15 that six seconds of subtracting sixtieths leaves
  // behind. `chargedTuning` returns its input by identity at exactly zero and allocates at
  // anything else, so a residue too small to see is a fresh frozen object for the rest of the
  // session — which is precisely the shape of leak the ~0 MB/min budget is there to catch.
  return next < 1e-6 ? 0 : next;
}

/**
 * The tuning a car at this charge drives on.
 *
 * @param charge `0`–`1`. At exactly zero the tuning is returned **by identity**, matching
 * `drunkTuning`: this is called from the frame loop and the heap budget is ~0 MB/min, so a
 * car that is not accelerating must not allocate. Callers should also quantise — the runtime
 * rebuilds only when the charge has moved a percent, which is a hundred objects across a full
 * ramp rather than fifteen hundred.
 */
export function chargedTuning(tuning: VehicleTuning, charge: number): VehicleTuning {
  const level = clamp(charge, 0, 1);
  if (level === 0) {
    return tuning;
  }
  return Object.freeze({
    ...tuning,
    engineForceN: tuning.engineForceN * lerp(1, CHARGE_ENGINE_GAIN, level),
    maxSpeedMps: tuning.maxSpeedMps * lerp(1, CHARGE_TOP_SPEED_GAIN, level),
  });
}

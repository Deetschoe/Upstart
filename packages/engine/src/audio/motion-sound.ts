/**
 * The two sounds that are *always on* while you are moving, and the arithmetic that keeps
 * them from sounding like a tape loop.
 *
 * Footsteps and the engine are the same problem twice: one file, played continuously, whose
 * only variable is how fast the thing making it is going. Both are solved by playback rate,
 * because a footstep loop sped up is a faster cadence and an engine loop sped up is a higher
 * note — the two cases where resampling happens to be the physically right answer.
 *
 * Pure numbers, no Web Audio: the parts that can sound wrong are the curves, and they are
 * testable. `mixer.ts` owns the nodes; `runtime.ts` decides when a loop is running at all.
 */

import { RUN_SPEED_MPS, SPRINT_SPEED_MPS, WALK_SPEED_MPS } from '../character/controller.js';
import { clamp } from '../core/math.js';
import { DEFAULT_VEHICLE_TUNING } from '../vehicle/vehicle-math.js';

/**
 * Below this the character is standing still as far as the ear is concerned, m/s.
 *
 * Not zero, because the controller damps to a stop rather than snapping to it: the last tenth
 * of a metre per second takes a moment, and footsteps that keep ticking through it are a
 * character walking on the spot. 0.4 is well under the 1.5 m/s walk, so it only ever catches
 * the tail of a stop.
 */
export const FOOTSTEP_MIN_SPEED_MPS = 0.4;

/**
 * Rate limits for the walking loop, and where `1` sits between them.
 *
 * The clip plays as authored at {@link RUN_SPEED_MPS}, which is the speed `W` alone gives you
 * and therefore the speed the game is mostly played at. Everything else is a small correction
 * either side of it — a walk a little slower, a sprint a little faster.
 *
 * The range is narrow on purpose. Cadence is proportional to speed but *stride length grows
 * too*, so a sprint is nothing like 6.4 / 4.2 = 1.52× the step rate of a run; and resampling
 * moves pitch along with cadence, which the ear reads as **size**. At 1.5× the character stops
 * sounding like a person in boots and starts sounding like a rodent. 1.25 is as far as it goes
 * before that, and 0.85 is as slow as it goes before a walk sounds like something being
 * dragged.
 */
export const FOOTSTEP_MIN_RATE = 0.85;
export const FOOTSTEP_MAX_RATE = 1.25;

/** How long the walking loop takes to come up and go away, in seconds. */
export const FOOTSTEP_FADE_IN_S = 0.08;
/**
 * Longer than the fade in, and deliberately so: a footstep loop cut on the frame the keys are
 * released ends mid-step, which is a sound the ear hears as a mistake. Over 0.22 s the last
 * step lands and the loop is gone before the next one would have.
 */
export const FOOTSTEP_FADE_OUT_S = 0.22;

export interface FootstepMix {
  /** Whether the loop should be running at all this frame. */
  readonly playing: boolean;
  /** Playback rate for the loop. Meaningless when `playing` is false; still a sane number. */
  readonly rate: number;
}

/**
 * What the walking loop should be doing.
 *
 * Airborne is silent — there is no ground to hit — and so is driving, where the character is a
 * pose in a seat and the engine has the mix.
 */
export function footstepMix(speedMps: number, grounded: boolean): FootstepMix {
  return {
    playing: grounded && speedMps >= FOOTSTEP_MIN_SPEED_MPS,
    rate: footstepRate(speedMps),
  };
}

/**
 * Two straight segments hinged at a run, rather than one line through the origin.
 *
 * A single ratio has to pick which speed sounds correct and be wrong either side of it. Hinging
 * on the run puts the exact clip on the speed you spend the game at, and spends the small range
 * that is left on the two speeds that differ from it.
 */
export function footstepRate(speedMps: number): number {
  if (speedMps >= RUN_SPEED_MPS) {
    const over = (speedMps - RUN_SPEED_MPS) / (SPRINT_SPEED_MPS - RUN_SPEED_MPS);
    return clamp(1 + over * (FOOTSTEP_MAX_RATE - 1), 1, FOOTSTEP_MAX_RATE);
  }
  const under = (speedMps - WALK_SPEED_MPS) / (RUN_SPEED_MPS - WALK_SPEED_MPS);
  return clamp(FOOTSTEP_MIN_RATE + under * (1 - FOOTSTEP_MIN_RATE), FOOTSTEP_MIN_RATE, 1);
}

/**
 * Playback rate for the engine loop at a given road speed.
 *
 * There is no gearbox, so this is one long pull from idle to the limiter rather than a set of
 * ratios — which is honest for a car whose entire dynamics model is two axes and a drag term.
 * `IDLE` is what a parked car sounds like and the top is {@link DEFAULT_VEHICLE_TUNING}'s
 * `maxSpeedMps`, so the sound reaches its ceiling exactly when the car does.
 *
 * The curve is a square root rather than a straight line. Speed rises quickly out of a
 * standstill and then crawls against quadratic drag; a linear map spends most of its range in
 * the first two seconds and then sits still, which sounds like a car that stopped accelerating
 * long before it did.
 */
export const ENGINE_IDLE_RATE = 0.72;
export const ENGINE_MAX_RATE = 1.5;

export function engineRate(speedMps: number): number {
  const fraction = clamp(Math.abs(speedMps) / DEFAULT_VEHICLE_TUNING.maxSpeedMps, 0, 1);
  return ENGINE_IDLE_RATE + (ENGINE_MAX_RATE - ENGINE_IDLE_RATE) * Math.sqrt(fraction);
}

/**
 * Engine gain at a given road speed, as a multiplier on the sound's own level.
 *
 * A parked car is audible but not loud — you are sitting in it with the engine running — and
 * it comes up to full by about a third of the way to the top speed, which is where the road is
 * doing more of the work than the engine is.
 */
export const ENGINE_IDLE_GAIN = 0.55;

export function engineGain(speedMps: number): number {
  const fraction = clamp(Math.abs(speedMps) / (DEFAULT_VEHICLE_TUNING.maxSpeedMps / 3), 0, 1);
  return ENGINE_IDLE_GAIN + (1 - ENGINE_IDLE_GAIN) * fraction;
}

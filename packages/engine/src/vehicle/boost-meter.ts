/**
 * The boost meter: twenty seconds of extra car, spent by holding `Space`.
 *
 * This replaces a ramp that charged *while you drove* — hold the throttle long enough and the
 * car simply became faster — and the difference is the whole point. A ramp makes speed a
 * function of how long you have been holding a key, which is not a decision: the fastest car
 * is the one you get by doing nothing in particular for twenty-five seconds, and it arrives
 * whether or not the straight in front of you deserved it. A meter makes it a resource. It is
 * full when you get in, it empties only while you are actually using it, and using it on the
 * wrong straight means not having it on the right one.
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
 * tuning puts the real terminal speed at about **27 m/s (61 mph)**, against a nominal 45. On
 * boost the same solve gives about **44 m/s (98 mph)**. So the gains below are sized against
 * the equilibrium they actually move, not against the number they multiply: 1.8 on both is a
 * car two thirds faster while the meter lasts, and anything smaller disappeared into the drag
 * term and felt like nothing at all.
 *
 * Both gains move together on purpose. Top end alone would give a boost that takes most of the
 * meter to show up; engine alone would give a quicker car with the same ceiling, which stops
 * being a boost about four seconds in.
 */

import { clamp } from '../core/math.js';
import type { VehicleTuning } from './vehicle-math.js';

/**
 * Seconds of boost a full meter holds.
 *
 * Long enough to be a plan rather than a button: twenty seconds at ~44 m/s is most of a
 * kilometre, which crosses about ten San Francisco blocks. Short enough that it is over before
 * a crossing town, so it is spent on a stretch you chose.
 */
export const BOOST_CAPACITY_S = 20;

/**
 * Seconds of boost regained per second of not boosting — so forty seconds from empty to full.
 *
 * Twice as long to earn as to spend. At parity the meter is free and the decision disappears;
 * much slower than this and one bad straight costs the rest of the drive. It refills on foot
 * too, because a meter that only recovers while driving would punish getting out.
 */
export const BOOST_REGEN_RATE = 0.5;

/**
 * How much has to be back before an emptied meter will fire again.
 *
 * Without a floor, an empty meter re-engages on the next frame with a hundredth of a second in
 * it, and holding `Space` gives a boost that flickers on and off forever — the engine sound and
 * the acceleration both stuttering at the frame rate. Four seconds is short enough not to feel
 * like a penalty and long enough to be a clean "wait for it".
 */
export const BOOST_REARM_S = 4;

/** Multipliers on the engine and the ceiling while boosting. See the note above on sizing. */
export const BOOST_ENGINE_GAIN = 1.8;
export const BOOST_TOP_SPEED_GAIN = 1.8;

export interface BoostMeter {
  /** Seconds left, `0`–{@link BOOST_CAPACITY_S}. */
  readonly remainingS: number;
  /** Whether boost is being applied *this frame* — the key is held and the meter allows it. */
  readonly active: boolean;
  /**
   * Whether the meter has run dry and is below {@link BOOST_REARM_S}. Holding the key does
   * nothing while this is true, and the HUD says so rather than leaving the player pressing a
   * key that has stopped working.
   */
  readonly recharging: boolean;
}

/** What a car is handed when the player gets in: a full tank, doing nothing. */
export const FULL_BOOST: BoostMeter = Object.freeze({
  remainingS: BOOST_CAPACITY_S,
  active: false,
  recharging: false,
});

/**
 * Advances the meter by one step.
 *
 * @param wanted Whether the boost key is *held*. Nothing here is edge-triggered: boost is a
 * thing you lean on, and a tap that starts and ends inside one frame should spend one frame.
 *
 * Returns the input **by identity** when nothing changed, which is the common case — a full
 * meter with the key up. This runs sixty times a second against a heap budget of ~0 MB/min.
 */
export function updateBoost(meter: BoostMeter, wanted: boolean, deltaS: number): BoostMeter {
  if (deltaS <= 0) {
    return meter;
  }
  const remaining = clamp(meter.remainingS, 0, BOOST_CAPACITY_S);
  // Latched: once dry, it stays locked out until it is back above the re-arm level, which is
  // what stops a held key from stuttering the boost on and off at the frame rate.
  const locked = meter.recharging ? remaining < BOOST_REARM_S : remaining <= 0;
  const spending = wanted && !locked;
  const raw = spending
    ? Math.max(0, remaining - deltaS)
    : Math.min(BOOST_CAPACITY_S, remaining + deltaS * BOOST_REGEN_RATE);
  // Snapped to full, because a refill made of sixtieths lands a nanosecond short and `min`
  // never clamps it. The identity return below would then never fire again, and a meter that
  // is *visibly* full would allocate a frozen object every frame for the rest of the session —
  // exactly the shape of leak the ~0 MB/min budget exists to catch.
  const next = BOOST_CAPACITY_S - raw < 1e-6 ? BOOST_CAPACITY_S : raw;
  // `next > 0` rather than `spending`, so `active` can be trusted to mean "there was boost in
  // it". The frame that drains the last sliver reports off: it is a sixtieth of a second of
  // engine gain, and the alternative is a state that says it is boosting on an empty meter.
  const active = spending && next > 0;
  const recharging = next <= 0 ? true : locked && next < BOOST_REARM_S;
  if (next === meter.remainingS && active === meter.active && recharging === meter.recharging) {
    return meter;
  }
  return Object.freeze({ remainingS: next, active, recharging });
}

/**
 * The tuning a car drives on this frame.
 *
 * @param active When false the tuning is returned **by identity**, matching `drunkTuning`: a
 * car that is not boosting must not allocate, and boost is off far more often than it is on.
 */
export function boostedTuning(tuning: VehicleTuning, active: boolean): VehicleTuning {
  if (!active) {
    return tuning;
  }
  return Object.freeze({
    ...tuning,
    engineForceN: tuning.engineForceN * BOOST_ENGINE_GAIN,
    maxSpeedMps: tuning.maxSpeedMps * BOOST_TOP_SPEED_GAIN,
  });
}

/**
 * Arcade vehicle dynamics — hand-rolled, deliberately, and free of Three.js.
 *
 * ENGINE.md is explicit: *"Arcade, not simulation. Do not import a full vehicle dynamics
 * library."* Rapier is ~600 KB against an 8 MB budget and buys nothing a kinematic
 * bicycle model with a grip ceiling does not already give you. GTA III felt good on
 * roughly this much maths.
 *
 * Nothing here touches a `Vector3` or a `Mesh`, which is the point: every rule that
 * decides how the car *feels* is a pure function of numbers, so it is unit-testable in
 * Node with no GPU, and a change to the feel shows up as a failing assertion rather than
 * as a vibe.
 *
 * ## Sign conventions, stated once
 *
 * The world is the local ENU frame: `+x` East, `+y` Up, `+z` **South**. Forward for a
 * heading `θ` is `(sin θ, cos θ)` in the `(x, z)` plane, so `θ = 0` faces South.
 *
 * Because `+z` is South rather than North, the ground plane reads clockwise, and a
 * *positive* steer angle — the driver turning right — produces a *negative* yaw rate.
 * That single minus sign lives in {@link yawRateRadPerS} and nowhere else.
 *
 * ## The car does not always go where it is pointing
 *
 * A bicycle model has one direction — the heading is the course, and velocity is a scalar
 * along it. That is still true of every gripping frame here, and it is why the model is
 * cheap. The handbrake breaks it on purpose: {@link VehicleState.slipRad} is the angle
 * between the two, position integrates along `headingRad + slipRad`, and the mesh is drawn
 * on `headingRad` alone — so a car with slip is visibly sideways, which is the point.
 *
 * At `slipRad === 0` every expression below collapses back to the bicycle model exactly, so
 * the sober, gripping car drives the line it always did.
 */

import {
  clamp,
  damp,
  inverseLerpClamped,
  lerp,
  moveToward,
  signum,
  wrapAngle,
} from '../core/math.js';

export interface VehicleTuning {
  readonly massKg: number;
  /** Peak tractive force at full throttle, before the top-speed taper. */
  readonly engineForceN: number;
  readonly brakeForceN: number;
  readonly reverseForceN: number;
  readonly maxSpeedMps: number;
  readonly maxReverseSpeedMps: number;
  /** Quadratic drag, newtons per (m/s)². Dominates at the top end. */
  readonly dragCoefficient: number;
  /** Linear rolling resistance, newtons per (m/s). Dominates when coasting slowly. */
  readonly rollingResistanceN: number;
  /** Axle separation. Sets how sharply the bicycle model turns for a given steer angle. */
  readonly wheelBaseM: number;
  /** Steer angle available at a standstill. */
  readonly maxSteerRad: number;
  /** Steer angle available at and above {@link steerFalloffSpeedMps}. */
  readonly minSteerRad: number;
  /** Speed at which steering has narrowed all the way to {@link minSteerRad}. */
  readonly steerFalloffSpeedMps: number;
  /** How fast the wheels turn toward the input. */
  readonly steerRateRadPerS: number;
  /** How fast they return to centre when the input is released. Faster than turning in. */
  readonly steerReturnRateRadPerS: number;
  /**
   * Lateral acceleration the tyres can generate before they give up, m/s².
   *
   * This is the grip ceiling, and it is what makes the car forgiving: past the limit the
   * yaw rate is scaled down rather than the car being thrown into a spin. Real ~0.9 g is
   * about 8.8; this sits above that because an arcade car that understeers like a real
   * one is not fun.
   */
  readonly maxLateralAccelMps2: number;
  /** Visual body roll per m/s² of lateral acceleration. Cosmetic; no effect on dynamics. */
  readonly bodyRollRadPerMps2: number;
  /** Visual body pitch per m/s² of longitudinal acceleration. Cosmetic. */
  readonly bodyPitchRadPerMps2: number;
  readonly maxBodyRollRad: number;
  readonly maxBodyPitchRad: number;
  /**
   * Retardation from the handbrake alone, newtons — deliberately a fraction of
   * {@link VehicleTuning.brakeForceN}.
   *
   * The handbrake used to *be* `brakeForceN`, and that is the whole reason this number
   * exists. A rear-wheel brake that outdecelerates the footbrake is not a handbrake, it is a
   * second footbrake on a worse key, and it turned every corner into a stop. Most of the
   * speed a drift costs should come from {@link VehicleTuning.scrubForceN} — from the tyres
   * being dragged sideways — because that is the part the player is steering.
   */
  readonly handbrakeForceN: number;
  /**
   * Speed scrubbed off by sliding, newtons at 90° of slip and scaled by `sin` below it.
   *
   * This is what makes a drift cost something without a brake being involved: a car pointed
   * 40° away from where it is travelling is dragging its tyres across the road, and the
   * energy comes out of its speed. It also self-limits the slide, since a bigger angle costs
   * more speed and a slower car generates less yaw.
   */
  readonly scrubForceN: number;
  /**
   * Fraction of the yaw rate the *velocity* follows while the handbrake is fully applied.
   *
   * `1` is the gripping car: the direction of travel tracks the nose exactly, which is the
   * kinematic bicycle model and every frame this car has ever driven until now. Below `1`
   * the nose rotates faster than the velocity does, and the difference is the slip angle —
   * the car is sideways. `0` would be a car on ice that rotates without ever changing course.
   */
  readonly handbrakeSlipFraction: number;
  /** Multiplier on the grip ceiling while the handbrake is applied — the rear end coming round. */
  readonly handbrakeYawGain: number;
  /** Seconds for the tyres to pull the slip angle back to zero once they are gripping again. */
  readonly slipRecoveryTauS: number;
  /** Seconds for the same, while the handbrake is held. Long: the slide has to *hold*. */
  readonly slipHoldTauS: number;
  /**
   * Slip angle past which the car is spinning rather than drifting, radians.
   *
   * Arcade, not simulation: a real car at 55° of slip is already a passenger, and the whole
   * point of this control is that the player keeps it. The cap is what makes the slide
   * catchable rather than terminal.
   */
  readonly maxSlipRad: number;
}

/**
 * A mid-size car with generous grip.
 *
 * Top speed 45 m/s (~100 mph) is well past anything San Francisco's grid allows, which
 * is intentional — the car should feel like it has more than the city lets you use.
 */
export const DEFAULT_VEHICLE_TUNING: VehicleTuning = Object.freeze({
  massKg: 1400,
  engineForceN: 12000,
  brakeForceN: 20000,
  reverseForceN: 5000,
  maxSpeedMps: 45,
  maxReverseSpeedMps: 10,
  dragCoefficient: 3.2,
  rollingResistanceN: 90,
  wheelBaseM: 2.7,
  maxSteerRad: 0.62,
  minSteerRad: 0.1,
  steerFalloffSpeedMps: 34,
  steerRateRadPerS: 2.6,
  steerReturnRateRadPerS: 4.2,
  maxLateralAccelMps2: 13,
  bodyRollRadPerMps2: 0.016,
  bodyPitchRadPerMps2: 0.011,
  maxBodyRollRad: 0.13,
  maxBodyPitchRad: 0.075,
  // 4.5 kN against the footbrake's 20 kN: 3.2 m/s² of retardation, about a fifth. Enough
  // that stabbing it settles the nose into a corner, nowhere near enough to stop with.
  handbrakeForceN: 4500,
  // At the 0.95 rad cap this is 7.3 kN, and with the handbrake force alone it comes to
  // 8.4 m/s² — still under the footbrake, and only paid while the car is actually sideways.
  scrubForceN: 9000,
  handbrakeSlipFraction: 0.28,
  // 2.5, up from the 1.9 this shipped with, because 1.9 was merely *loose* — a 90° corner
  // on full lock took 1.11 s to come round and the slide arrived after the corner did. At
  // 2.5 it is 0.88 s and the car exits a shade faster, since less of the turn is spent
  // scrubbing at full slip. Past about 2.8 the angle saturates inside the first second and
  // the extra gain buys a spin rather than a corner.
  handbrakeYawGain: 2.5,
  // Short enough that lifting off snaps the car straight — the reward for catching a slide
  // has to arrive while the player still thinks they caused it.
  slipRecoveryTauS: 0.26,
  slipHoldTauS: 1.6,
  maxSlipRad: 0.95,
});

/**
 * The same car, driven by somebody who should not be driving.
 *
 * Six changes. Four of them run one way — **more steering, held for longer, on more grip** —
 * and the other two put a little more engine under it. The
 * car curves where a sober one runs wide, and — the part that makes it drunk rather than just
 * better — it will not stop curving. The wheels turn in faster than they come back, so
 * releasing the key leaves the car still carving for a moment, and every correction you make
 * to that overshoots too. Easy to start a turn, hard to end one.
 *
 * **The grip ceiling goes up, not down**, and that is worth stating because the instinct is
 * exactly backwards. `maxLateralAccelMps2` is 13, and at 18 m/s the bicycle model is already
 * asking for 43 — so above about walking pace *every* corner is grip-limited and the steer
 * angle sets nothing at all. Taking grip away would have made the drunk car understeer into
 * the scenery, which is the opposite of what was asked for and does not read as drunk anyway;
 * it reads as a flat tyre. The steer limits still matter at low speed, where the ceiling is
 * slack, and that is where the extra lock is felt.
 *
 * **The car gets slightly faster, and nothing takes that back.** A drunk character walks at
 * 0.76 m/s, which is the whole cost of drinking; making the car slower too would leave a
 * drunk player with no way to move at all. It goes the other way instead — a little more
 * engine, a little more top end — so the car is what you reach for when you cannot walk.
 * The brakes and the drag are untouched, so the extra speed is speed you have to deal with.
 */

/** Multiplier on both steer limits at full drunkenness. Felt below the grip ceiling. */
export const DRUNK_STEER_GAIN = 1.45;
/** Multiplier on how fast the wheels turn in. */
export const DRUNK_STEER_RATE_GAIN = 1.3;
/** Multiplier on how fast they return to centre. Below 1: the car keeps turning. */
export const DRUNK_STEER_RETURN_SCALE = 0.62;
/**
 * Multiplier on the grip ceiling — the number that actually sets how tight a corner is at any
 * speed worth taking one at. 1.4 is roughly a quarter off the turn radius.
 */
export const DRUNK_GRIP_GAIN = 1.4;
/**
 * Multipliers on the engine and the top end. Small on purpose.
 *
 * 12% is a change you feel in the first hundred metres and cannot really point at, which is
 * the right size for this: the drunk car should be the *quick* option, not a different class
 * of car. Anything larger and drink-driving becomes the optimal way to get anywhere, which
 * is a design statement this game does not want to make by accident.
 */
export const DRUNK_ENGINE_GAIN = 1.12;
export const DRUNK_TOP_SPEED_GAIN = 1.12;

/**
 * @param drunkenness `0`–`1`. At exactly `0` the tuning is returned unchanged, by identity —
 * a sober frame allocates nothing, which matters because this is called from the frame loop
 * and the heap budget is ~0 MB/min.
 */
export function drunkTuning(tuning: VehicleTuning, drunkenness: number): VehicleTuning {
  const level = clamp(drunkenness, 0, 1);
  if (level === 0) {
    return tuning;
  }
  return Object.freeze({
    ...tuning,
    maxSteerRad: tuning.maxSteerRad * lerp(1, DRUNK_STEER_GAIN, level),
    minSteerRad: tuning.minSteerRad * lerp(1, DRUNK_STEER_GAIN, level),
    steerRateRadPerS: tuning.steerRateRadPerS * lerp(1, DRUNK_STEER_RATE_GAIN, level),
    steerReturnRateRadPerS:
      tuning.steerReturnRateRadPerS * lerp(1, DRUNK_STEER_RETURN_SCALE, level),
    maxLateralAccelMps2: tuning.maxLateralAccelMps2 * lerp(1, DRUNK_GRIP_GAIN, level),
    engineForceN: tuning.engineForceN * lerp(1, DRUNK_ENGINE_GAIN, level),
    maxSpeedMps: tuning.maxSpeedMps * lerp(1, DRUNK_TOP_SPEED_GAIN, level),
  });
}

/** Driver intent for one step. */
export interface VehicleInput {
  /** `-1` full reverse, `+1` full throttle. */
  readonly throttle: number;
  /** `0`–`1`. Opposes motion in whichever direction the car is travelling. */
  readonly brake: number;
  /** `-1` full left, `+1` full right. Matches "D is right". */
  readonly steer: number;
  /**
   * `0`–`1`. Breaks the rear tyres loose; see {@link slipAngleRad}.
   *
   * Its own channel rather than a synonym for `brake: 1`, which is what it used to be. The
   * two do genuinely different things now — the footbrake takes speed away, the handbrake
   * takes *grip* away — and they compose: braking into a slide is a real thing to do.
   */
  readonly handbrake: number;
  /**
   * `0`–`1`: both pedals down. Standing still the front brakes hold and the back tyres spin;
   * moving it is a power slide. See {@link stepBurnout}. Left out it is not happening.
   */
  readonly burnout?: number;
}

export const NEUTRAL_INPUT: VehicleInput = Object.freeze({
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: 0,
});

/**
 * What a car with nobody in it is doing: parked, not coasting.
 *
 * Coasting never actually stops. {@link VehicleTuning.rollingResistanceN} is viscous —
 * newtons per m/s — so a car left to itself decays exponentially with a time constant of
 * `massKg / rollingResistanceN`, 15.6 s on the default tuning, and is only ever
 * asymptotically at rest. Stepping out at 0.3 m/s, which reads on screen as stopped, drifts
 * the car about 4 m over the next 30 s and it never settles.
 *
 * A driver who gets out leaves the brake on, and that is the whole fix: the zero-crossing
 * guard in {@link integrateSpeed} lands a braking car on exactly `0`, and at exactly `0`
 * every force in {@link longitudinalForceN} vanishes with `signum(0)`, so the car stays
 * where it was left instead of creeping. Stepping out of a car that is still moving brakes
 * it to a halt rather than letting it roll.
 *
 * The footbrake, not `handbrake: 1` — a parked car is a car that is not moving, and the
 * handbrake channel now takes grip away rather than speed.
 */
export const PARKED_INPUT: VehicleInput = Object.freeze({
  throttle: 0,
  brake: 1,
  steer: 0,
  handbrake: 0,
});

export interface VehicleState {
  /** Local-frame position, metres. */
  readonly x: number;
  readonly z: number;
  /** Heading in radians; `0` faces `+z` (South). */
  readonly headingRad: number;
  /** Signed speed along the heading. Negative is reversing. */
  readonly speedMps: number;
  /** Current front-wheel angle, positive right. */
  readonly steerRad: number;
  /**
   * Angle from the heading to the direction of travel — how sideways the car is.
   *
   * `0` is a car going where it is pointing, which is every car in this game until the
   * handbrake is pulled. Positive is a right-hand slide — the nose has swung further right
   * than the velocity has, so the car is travelling to the left of where it aims. The mesh
   * is drawn on {@link VehicleState.headingRad}, so this angle *is* the drift you see, and
   * position integrates along `headingRad + slipRad`.
   */
  readonly slipRad: number;
  /**
   * How much faster the driven tyres are turning than the road is passing, m/s at the tread.
   * `0` is grip, which is every car that is not doing a burnout or just out of one.
   */
  readonly wheelspinMps: number;
  /** Signed lateral acceleration this step, for body roll and for the report. */
  readonly lateralAccelMps2: number;
  /** Signed longitudinal acceleration this step, for body pitch. */
  readonly longitudinalAccelMps2: number;
}

export function createVehicleState(x = 0, z = 0, headingRad = 0): VehicleState {
  return Object.freeze({
    x,
    z,
    headingRad,
    speedMps: 0,
    steerRad: 0,
    slipRad: 0,
    wheelspinMps: 0,
    lateralAccelMps2: 0,
    longitudinalAccelMps2: 0,
  });
}

/**
 * The steer angle available at a given speed.
 *
 * Speed-sensitive steering is the difference between a car that is controllable at
 * 45 m/s and one that spins the instant you touch a key. Monotonically non-increasing in
 * `|speed|` by construction.
 */
export function steerLimitAtSpeed(speedMps: number, tuning: VehicleTuning): number {
  const t = inverseLerpClamped(0, tuning.steerFalloffSpeedMps, Math.abs(speedMps));
  return lerp(tuning.maxSteerRad, tuning.minSteerRad, t);
}

/** Moves the wheels toward the commanded angle, respecting the speed-dependent limit. */
export function updateSteerAngle(
  currentRad: number,
  steerInput: number,
  speedMps: number,
  tuning: VehicleTuning,
  deltaS: number,
): number {
  const limit = steerLimitAtSpeed(speedMps, tuning);
  const target = clamp(steerInput, -1, 1) * limit;
  // Releasing the key should recentre faster than turning in, or the car feels like it
  // is steering itself for a moment after you let go.
  const returningToCentre = Math.abs(target) < Math.abs(currentRad);
  const rate = returningToCentre ? tuning.steerReturnRateRadPerS : tuning.steerRateRadPerS;
  const stepped = moveToward(currentRad, target, rate * deltaS);
  // The limit shrinks as speed rises, so an angle already held can become illegal.
  return clamp(stepped, -limit, limit);
}

/**
 * Splits a single forward/back axis into throttle and brake.
 *
 * Pulling back is the brake while the car is moving forward, and only becomes reverse
 * once it has actually stopped. Without the threshold, tapping back at 30 m/s slams the
 * car into reverse gear, which is the single most common way a hand-rolled arcade
 * controller feels broken.
 */
export function resolveDriveInput(
  forwardAxis: number,
  speedMps: number,
  reverseThresholdMps = 0.6,
): { readonly throttle: number; readonly brake: number } {
  const axis = clamp(forwardAxis, -1, 1);
  if (axis >= 0) {
    // Pushing forward while rolling backwards brakes first, for the same reason.
    if (speedMps < -reverseThresholdMps) {
      return { throttle: 0, brake: axis };
    }
    return { throttle: axis, brake: 0 };
  }
  if (speedMps > reverseThresholdMps) {
    return { throttle: 0, brake: -axis };
  }
  return { throttle: axis, brake: 0 };
}

/**
 * Net longitudinal force, newtons. Positive pushes the car along its heading.
 *
 * Engine output tapers to zero as the car approaches its tuned top speed. Letting drag
 * alone set the top speed is more "physical" but means every tuning change to drag
 * silently retunes the top speed too.
 *
 * @param slipRad The car's current slip angle, for the scrub term. Zero — a car going where
 * it is pointing — costs nothing, which is why the parameter has a default and every
 * non-drifting caller can ignore it.
 */
export function longitudinalForceN(
  speedMps: number,
  input: VehicleInput,
  tuning: VehicleTuning,
  slipRad = 0,
): number {
  const throttle = clamp(input.throttle, -1, 1);
  const brake = clamp(input.brake, 0, 1);
  const handbrake = clamp(input.handbrake, 0, 1);
  let force = 0;

  if (throttle > 0) {
    const headroom = clamp(1 - speedMps / tuning.maxSpeedMps, 0, 1);
    force += tuning.engineForceN * throttle * headroom;
  } else if (throttle < 0) {
    const headroom = clamp(1 + speedMps / tuning.maxReverseSpeedMps, 0, 1);
    force += tuning.reverseForceN * throttle * headroom;
  }

  const direction = signum(speedMps);
  if (brake > 0) {
    force -= direction * tuning.brakeForceN * brake;
  }
  if (handbrake > 0) {
    force -= direction * tuning.handbrakeForceN * handbrake;
  }
  // Tyre scrub. `sin` and not the angle itself: it is the sideways *component* of the
  // velocity that is being dragged across the road, and it also means a car a few degrees
  // out of line — which is most of a tidy corner — pays almost nothing for it.
  if (slipRad !== 0) {
    force -= direction * tuning.scrubForceN * Math.abs(Math.sin(slipRad));
  }

  // Drag and rolling resistance always oppose motion, and neither may reverse a
  // stationary car: `signum(0)` is 0, so both terms vanish at rest.
  force -=
    direction *
    (tuning.dragCoefficient * speedMps * speedMps + tuning.rollingResistanceN * Math.abs(speedMps));

  return force;
}

/**
 * Integrates speed for one step, clamped to the tuned envelope.
 *
 * The zero-crossing guard matters more than it looks: at a 100 ms hitch, full brake from
 * walking pace overshoots through zero and the car drives away backwards. Braking and
 * coasting therefore stop at zero; only actual throttle may cross it.
 */
export function integrateSpeed(
  speedMps: number,
  forceN: number,
  input: VehicleInput,
  tuning: VehicleTuning,
  deltaS: number,
): number {
  const next = speedMps + (forceN / tuning.massKg) * deltaS;
  const coastingOrBraking = input.brake > 0 || input.throttle === 0;
  if (coastingOrBraking && speedMps !== 0 && signum(next) !== signum(speedMps)) {
    return 0;
  }
  return clamp(next, -tuning.maxReverseSpeedMps, tuning.maxSpeedMps);
}

/**
 * Yaw rate from the kinematic bicycle model, limited by available grip.
 *
 * `ω = v·tan(δ)/L`, negated for the South-facing `+z` axis. Past the grip ceiling the
 * rate is scaled down rather than clipped hard, which reads as the front tyres washing
 * out — forgiving, and the arcade behaviour ENGINE.md asks for.
 *
 * @param gripScale Multiplier on the ceiling, for the handbrake. Raising it lets the nose
 * come round faster than the tyres should allow, which is the entire point of pulling one.
 */
export function yawRateRadPerS(
  speedMps: number,
  steerRad: number,
  tuning: VehicleTuning,
  gripScale = 1,
): number {
  if (speedMps === 0 || steerRad === 0) {
    return 0;
  }
  const kinematic = -(speedMps * Math.tan(steerRad)) / tuning.wheelBaseM;
  const ceiling = tuning.maxLateralAccelMps2 * gripScale;
  const demandedLateralAccel = Math.abs(speedMps * kinematic);
  if (demandedLateralAccel <= ceiling) {
    return kinematic;
  }
  return kinematic * (ceiling / demandedLateralAccel);
}

/**
 * Advances the slip angle — the drift — by one step.
 *
 * Two terms, and they pull opposite ways.
 *
 * **Slip is generated** by the velocity refusing to follow the nose. The heading turns at
 * `yawRate`; while the handbrake is applied the *course* only turns at `yawRate × slip
 * fraction`, and the shortfall accumulates as angle. This is why the handbrake alone does
 * nothing: no yaw, no slip. You have to be turning for there to be anything to break loose.
 *
 * **Slip is recovered** by the tyres, as an exponential decay toward zero with a time
 * constant that is short when they are gripping and long while the handbrake is held. That
 * single number is what the whole control feels like: at `slipHoldTauS` the slide sustains
 * while you steer it, and the moment you let go `slipRecoveryTauS` snaps the car straight.
 *
 * Capped at {@link VehicleTuning.maxSlipRad}, which is the difference between a drift and a
 * spin. Uncapped, a full-lock handbrake turn winds the angle past 90° and the car drives
 * away backwards — technically what the maths says, and not a thing anyone wants to play.
 */
export function updateSlipAngle(
  slipRad: number,
  yawRatePerS: number,
  handbrake: number,
  tuning: VehicleTuning,
  deltaS: number,
): number {
  const applied = clamp(handbrake, 0, 1);
  const followFraction = lerp(1, tuning.handbrakeSlipFraction, applied);
  const generated = slipRad - yawRatePerS * (1 - followFraction) * deltaS;
  const tauS = lerp(tuning.slipRecoveryTauS, tuning.slipHoldTauS, applied);
  return clamp(damp(generated, 0, tauS, deltaS), -tuning.maxSlipRad, tuning.maxSlipRad);
}

export interface BodyTilt {
  /** Roll about the forward axis. Positive leans right. */
  readonly rollRad: number;
  /** Pitch about the lateral axis. Positive noses up under acceleration. */
  readonly pitchRad: number;
}

/**
 * Cosmetic weight transfer.
 *
 * ENGINE.md asks for *visible weight transfer*, and the cheapest honest version is to
 * lean the body against the accelerations the model already computed. It is applied to
 * the mesh, never fed back into the dynamics.
 */
export function bodyTilt(
  lateralAccelMps2: number,
  longitudinalAccelMps2: number,
  tuning: VehicleTuning,
): BodyTilt {
  return {
    rollRad: clamp(
      lateralAccelMps2 * tuning.bodyRollRadPerMps2,
      -tuning.maxBodyRollRad,
      tuning.maxBodyRollRad,
    ),
    pitchRad: clamp(
      longitudinalAccelMps2 * tuning.bodyPitchRadPerMps2,
      -tuning.maxBodyPitchRad,
      tuning.maxBodyPitchRad,
    ),
  };
}

/** Under this speed the front brakes win and the car stands; above it, it slides. */
export const BURNOUT_HOLD_MPS = 3;
/**
 * Tread speed of a full burnout over the road. Far below a real one: any faster and the five
 * spokes pass more than half a gap per frame, and the wheel appears to turn backwards.
 */
export const WHEELSPIN_FULL_MPS = 11;
const WHEELSPIN_RISE_MPS2 = 34;
/** The brakes that hold a burnout, from walking pace to nothing in a third of a second. */
const BURNOUT_BRAKE_MPS2 = 9;
/** How fast the tail comes round at full lock. A turn takes about six seconds. */
const DOUGHNUT_RAD_PER_S = 1.05;
/** What the pedals come to while sliding. Straight ahead they gain a little; sideways they lose. */
const SLIDE_THROTTLE = 0.85;
const SLIDE_BRAKE = 0.15;
/** How loose the slide is, on the handbrake's scale of `1`. Less, because this one is steered. */
const SLIDE_LOOSENESS = 0.8;
const SLIDE_YAW_GAIN = 1.9;
/** How strongly a tail that is out keeps coming round, per second: what counter-steer works against. */
const SLIDE_SWING = 0.55;
/** Tyres already spinning when the brake comes off: the launch, as a share of the engine. */
const LAUNCH_GAIN = 0.4;
const LAUNCH_FADE_MPS2 = 16;

/** The tyres' own speed after one step: up while both pedals are down, away again afterwards. */
function updateWheelspin(
  wheelspinMps: number,
  burnout: number,
  holding: boolean,
  throttle: number,
  deltaS: number,
): number {
  if (burnout > 0) {
    const full = holding ? WHEELSPIN_FULL_MPS : WHEELSPIN_FULL_MPS * 0.6;
    return moveToward(wheelspinMps, full * burnout, WHEELSPIN_RISE_MPS2 * deltaS);
  }
  // Off the throttle the brake or the road catches them at once.
  const fade = throttle > 0 ? LAUNCH_FADE_MPS2 : WHEELSPIN_RISE_MPS2 * 2;
  return moveToward(wheelspinMps, 0, fade * deltaS);
}

/**
 * Both pedals down at a standstill: the car stays and the back tyres spin.
 *
 * Steered, it turns about its front axle, because that is the end the brakes are holding; the
 * tail swings round it, which is a doughnut. Nothing here depends on the hill, so it does not
 * creep on one.
 */
function stepBurnout(
  state: VehicleState,
  input: VehicleInput,
  burnout: number,
  tuning: VehicleTuning,
  deltaS: number,
): VehicleState {
  const steerRad = updateSteerAngle(state.steerRad, input.steer, 0, tuning, deltaS);
  const speedMps = moveToward(state.speedMps, 0, BURNOUT_BRAKE_MPS2 * deltaS);
  const wheelspinMps = updateWheelspin(state.wheelspinMps, burnout, true, 0, deltaS);
  const spin = wheelspinMps / WHEELSPIN_FULL_MPS;
  const yawRate = -(steerRad / tuning.maxSteerRad) * DOUGHNUT_RAD_PER_S * spin;
  const slipRad = damp(state.slipRad, 0, tuning.slipRecoveryTauS, deltaS);
  const turned = state.headingRad + yawRate * deltaS;
  const half = tuning.wheelBaseM / 2;
  const course = state.headingRad + state.slipRad;
  return {
    x:
      state.x +
      Math.sin(course) * speedMps * deltaS +
      (Math.sin(state.headingRad) - Math.sin(turned)) * half,
    z:
      state.z +
      Math.cos(course) * speedMps * deltaS +
      (Math.cos(state.headingRad) - Math.cos(turned)) * half,
    headingRad: wrapAngle(turned),
    speedMps,
    steerRad,
    slipRad,
    wheelspinMps,
    // For the body only: it squats on its driven wheels and leans out of the turn.
    lateralAccelMps2: yawRate * 4,
    longitudinalAccelMps2: spin * 4,
  };
}

/**
 * Advances the vehicle by one step.
 *
 * Pure: same state, input, tuning and `deltaS` always give the same next state, which is
 * what lets the benchmark drive a fixed route and get a comparable number every run.
 */
export function stepVehicle(
  state: VehicleState,
  input: VehicleInput,
  tuning: VehicleTuning,
  deltaS: number,
): VehicleState {
  if (deltaS <= 0) {
    return state;
  }

  const burnout = clamp(input.burnout ?? 0, 0, 1);
  if (burnout > 0 && state.speedMps < BURNOUT_HOLD_MPS) {
    return stepBurnout(state, input, burnout, tuning, deltaS);
  }

  const handbrake = clamp(input.handbrake, 0, 1);
  const steerRad = updateSteerAngle(state.steerRad, input.steer, state.speedMps, tuning, deltaS);
  // The scrub is charged against the slip the car came into the step with. Solving for the
  // two together would be a fixed point, and at 16 ms the difference is under a millinewton.
  const pedals =
    burnout === 0
      ? input
      : {
          ...input,
          throttle: lerp(input.throttle, SLIDE_THROTTLE, burnout),
          brake: lerp(input.brake, SLIDE_BRAKE, burnout),
        };
  const wheelspinMps = updateWheelspin(state.wheelspinMps, burnout, false, pedals.throttle, deltaS);
  const launchN =
    burnout === 0
      ? tuning.engineForceN *
        LAUNCH_GAIN *
        clamp(pedals.throttle, 0, 1) *
        (state.wheelspinMps / WHEELSPIN_FULL_MPS)
      : 0;
  const forceN = longitudinalForceN(state.speedMps, pedals, tuning, state.slipRad) + launchN;
  const speedMps = integrateSpeed(state.speedMps, forceN, pedals, tuning, deltaS);

  const longitudinalAccelMps2 = (speedMps - state.speedMps) / deltaS;
  const gripScale = Math.max(
    lerp(1, tuning.handbrakeYawGain, handbrake),
    lerp(1, SLIDE_YAW_GAIN, burnout),
  );
  const steered = yawRateRadPerS(speedMps, steerRad, tuning, gripScale);
  // A tail pushed out by its own tyres goes on coming round until it is steered back.
  const yawRate = burnout === 0 ? steered : steered - state.slipRad * SLIDE_SWING * burnout;
  const lateralAccelMps2 = speedMps * yawRate;
  const loose = Math.max(handbrake, burnout * SLIDE_LOOSENESS);
  const slipRad = updateSlipAngle(state.slipRad, yawRate, loose, tuning, deltaS);

  // Integrating position at the midpoint heading rather than the start heading keeps a
  // constant-radius turn an actual circle instead of an outward spiral. The slip angle is
  // averaged over the step for the same reason, and added to the heading because the car
  // travels along its *course* — which is the whole of what a drift is.
  const midHeading = state.headingRad + yawRate * deltaS * 0.5;
  const midCourse = midHeading + (state.slipRad + slipRad) * 0.5;
  const travelM = speedMps * deltaS;

  return {
    x: state.x + Math.sin(midCourse) * travelM,
    z: state.z + Math.cos(midCourse) * travelM,
    headingRad: wrapAngle(state.headingRad + yawRate * deltaS),
    speedMps,
    steerRad,
    slipRad,
    wheelspinMps,
    lateralAccelMps2,
    longitudinalAccelMps2,
  };
}

/** Speed in km/h, for the overlay. */
export function speedKph(speedMps: number): number {
  return speedMps * 3.6;
}

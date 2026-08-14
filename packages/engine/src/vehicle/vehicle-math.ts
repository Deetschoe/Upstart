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
 */

import { clamp, inverseLerpClamped, lerp, moveToward, signum, wrapAngle } from '../core/math.js';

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
});

/**
 * The same car, driven by somebody who should not be driving.
 *
 * Four changes, all in one direction: **more steering, held for longer, on more grip.** The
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
 * Nothing here touches speed, brakes or drag. Making a drunk car slower would be a second
 * `DRUNK_SPEED_SCALE`, and the character already carries that one.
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
}

export const NEUTRAL_INPUT: VehicleInput = Object.freeze({ throttle: 0, brake: 0, steer: 0 });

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
 * it to a halt rather than letting it roll, which is also what a handbrake does.
 */
export const PARKED_INPUT: VehicleInput = Object.freeze({ throttle: 0, brake: 1, steer: 0 });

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
 */
export function longitudinalForceN(
  speedMps: number,
  input: VehicleInput,
  tuning: VehicleTuning,
): number {
  const throttle = clamp(input.throttle, -1, 1);
  const brake = clamp(input.brake, 0, 1);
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
 */
export function yawRateRadPerS(speedMps: number, steerRad: number, tuning: VehicleTuning): number {
  if (speedMps === 0 || steerRad === 0) {
    return 0;
  }
  const kinematic = -(speedMps * Math.tan(steerRad)) / tuning.wheelBaseM;
  const demandedLateralAccel = Math.abs(speedMps * kinematic);
  if (demandedLateralAccel <= tuning.maxLateralAccelMps2) {
    return kinematic;
  }
  return kinematic * (tuning.maxLateralAccelMps2 / demandedLateralAccel);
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

  const steerRad = updateSteerAngle(state.steerRad, input.steer, state.speedMps, tuning, deltaS);
  const forceN = longitudinalForceN(state.speedMps, input, tuning);
  const speedMps = integrateSpeed(state.speedMps, forceN, input, tuning, deltaS);

  const longitudinalAccelMps2 = (speedMps - state.speedMps) / deltaS;
  const yawRate = yawRateRadPerS(speedMps, steerRad, tuning);
  const lateralAccelMps2 = speedMps * yawRate;

  // Integrating position at the midpoint heading rather than the start heading keeps a
  // constant-radius turn an actual circle instead of an outward spiral.
  const midHeading = state.headingRad + yawRate * deltaS * 0.5;
  const travelM = speedMps * deltaS;

  return {
    x: state.x + Math.sin(midHeading) * travelM,
    z: state.z + Math.cos(midHeading) * travelM,
    headingRad: wrapAngle(state.headingRad + yawRate * deltaS),
    speedMps,
    steerRad,
    lateralAccelMps2,
    longitudinalAccelMps2,
  };
}

/** Speed in km/h, for the overlay. */
export function speedKph(speedMps: number): number {
  return speedMps * 3.6;
}

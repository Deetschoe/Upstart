import { describe, expect, it } from 'vitest';
import type { VehicleInput, VehicleState } from './vehicle-math.js';
import {
  bodyTilt,
  createVehicleState,
  DEFAULT_VEHICLE_TUNING,
  drunkTuning,
  integrateSpeed,
  longitudinalForceN,
  NEUTRAL_INPUT,
  PARKED_INPUT,
  resolveDriveInput,
  speedKph,
  stepVehicle,
  steerLimitAtSpeed,
  updateSteerAngle,
  WHEELSPIN_FULL_MPS,
  yawRateRadPerS,
} from './vehicle-math.js';

const TUNING = DEFAULT_VEHICLE_TUNING;

const FULL_THROTTLE: VehicleInput = { throttle: 1, brake: 0, steer: 0, handbrake: 0 };
const FULL_BRAKE: VehicleInput = { throttle: 0, brake: 1, steer: 0, handbrake: 0 };
const FULL_REVERSE: VehicleInput = { throttle: -1, brake: 0, steer: 0, handbrake: 0 };

describe('steerLimitAtSpeed', () => {
  it('gives full lock at a standstill and the narrow limit past the falloff speed', () => {
    expect(steerLimitAtSpeed(0, TUNING)).toBe(TUNING.maxSteerRad);
    expect(steerLimitAtSpeed(TUNING.steerFalloffSpeedMps, TUNING)).toBeCloseTo(
      TUNING.minSteerRad,
      12,
    );
    expect(steerLimitAtSpeed(TUNING.maxSpeedMps, TUNING)).toBeCloseTo(TUNING.minSteerRad, 12);
    expect(steerLimitAtSpeed(60, TUNING)).toBeCloseTo(TUNING.minSteerRad, 12);
  });

  it('is monotonically non-increasing across 0..60 m/s', () => {
    let previous = steerLimitAtSpeed(0, TUNING);
    for (let speedMps = 0; speedMps <= 60; speedMps += 0.1) {
      const limit = steerLimitAtSpeed(speedMps, TUNING);
      expect(limit).toBeLessThanOrEqual(previous);
      previous = limit;
    }
  });

  it('depends on speed magnitude, not on direction of travel', () => {
    expect(steerLimitAtSpeed(-20, TUNING)).toBe(steerLimitAtSpeed(20, TUNING));
  });
});

describe('updateSteerAngle', () => {
  it('converges on the commanded angle and stays there', () => {
    let steerRad = 0;
    for (let step = 0; step < 200; step += 1) {
      steerRad = updateSteerAngle(steerRad, 1, 0, TUNING, 1 / 60);
    }
    expect(steerRad).toBe(TUNING.maxSteerRad);
    expect(updateSteerAngle(steerRad, 1, 0, TUNING, 1 / 60)).toBe(TUNING.maxSteerRad);
  });

  it('never exceeds the speed-dependent limit, even mid-transition', () => {
    let steerRad = 0;
    for (let step = 0; step < 600; step += 1) {
      // Ramp the speed up under held full lock: the limit shrinks under an angle that
      // was legal a moment ago, which is exactly the case the trailing clamp exists for.
      const speedMps = Math.min(45, step * 0.1);
      steerRad = updateSteerAngle(steerRad, -1, speedMps, TUNING, 1 / 60);
      expect(Math.abs(steerRad)).toBeLessThanOrEqual(steerLimitAtSpeed(speedMps, TUNING) + 1e-12);
    }
  });

  it('recentres faster than it turns in', () => {
    const deltaS = 0.05;
    const turnIn = Math.abs(updateSteerAngle(0, 1, 0, TUNING, deltaS));
    const recentre =
      TUNING.maxSteerRad - updateSteerAngle(TUNING.maxSteerRad, 0, 0, TUNING, deltaS);
    expect(recentre).toBeGreaterThan(turnIn);
  });

  it('is symmetric between left and right', () => {
    expect(updateSteerAngle(0, -1, 10, TUNING, 0.05)).toBe(
      -updateSteerAngle(0, 1, 10, TUNING, 0.05),
    );
  });
});

describe('resolveDriveInput', () => {
  it('brakes rather than shifting into reverse while moving forward', () => {
    expect(resolveDriveInput(-1, 20)).toEqual({ throttle: 0, brake: 1 });
  });

  it('reverses once the car has actually stopped', () => {
    expect(resolveDriveInput(-1, 0)).toEqual({ throttle: -1, brake: 0 });
  });

  it('brakes rather than accelerating while rolling backwards', () => {
    expect(resolveDriveInput(1, -20)).toEqual({ throttle: 0, brake: 1 });
  });

  it('drives forward from rest', () => {
    expect(resolveDriveInput(1, 0)).toEqual({ throttle: 1, brake: 0 });
  });

  it('clamps an out-of-range axis', () => {
    expect(resolveDriveInput(5, 0)).toEqual({ throttle: 1, brake: 0 });
    expect(resolveDriveInput(-5, 20)).toEqual({ throttle: 0, brake: 1 });
  });

  it('treats a released axis as neither throttle nor brake', () => {
    expect(resolveDriveInput(0, 20)).toEqual({ throttle: 0, brake: 0 });
  });
});

describe('longitudinalForceN', () => {
  it('lets drag and rolling resistance oppose motion in both directions', () => {
    const forwards = longitudinalForceN(10, NEUTRAL_INPUT, TUNING);
    const backwards = longitudinalForceN(-10, NEUTRAL_INPUT, TUNING);
    expect(forwards).toBeLessThan(0);
    expect(backwards).toBeGreaterThan(0);
    expect(backwards).toBe(-forwards);
  });

  it('is exactly zero on a parked car, so drag cannot push it backwards', () => {
    expect(longitudinalForceN(0, NEUTRAL_INPUT, TUNING)).toBe(0);
    // `signum(0)` is 0, so the brake term vanishes at rest too.
    expect(longitudinalForceN(0, FULL_BRAKE, TUNING)).toBe(0);
  });

  it('tapers engine output to nothing at the tuned top speed', () => {
    const coasting = longitudinalForceN(TUNING.maxSpeedMps, NEUTRAL_INPUT, TUNING);
    const flatOut = longitudinalForceN(TUNING.maxSpeedMps, FULL_THROTTLE, TUNING);
    // The engine contributes exactly nothing; what is left is pure resistance.
    expect(flatOut).toBe(coasting);
    expect(flatOut).toBeLessThan(0);
    expect(longitudinalForceN(TUNING.maxSpeedMps + 10, FULL_THROTTLE, TUNING)).toBeLessThan(0);
  });

  it('tapers reverse output at the reverse ceiling', () => {
    const coasting = longitudinalForceN(-TUNING.maxReverseSpeedMps, NEUTRAL_INPUT, TUNING);
    expect(longitudinalForceN(-TUNING.maxReverseSpeedMps, FULL_REVERSE, TUNING)).toBe(coasting);
  });

  it('makes full throttle from rest a positive force', () => {
    expect(longitudinalForceN(0, FULL_THROTTLE, TUNING)).toBe(TUNING.engineForceN);
  });

  it('opposes travel with the brake regardless of direction', () => {
    expect(longitudinalForceN(10, FULL_BRAKE, TUNING)).toBeLessThan(
      longitudinalForceN(10, NEUTRAL_INPUT, TUNING),
    );
    expect(longitudinalForceN(-10, FULL_BRAKE, TUNING)).toBeGreaterThan(
      longitudinalForceN(-10, NEUTRAL_INPUT, TUNING),
    );
  });
});

describe('integrateSpeed', () => {
  it('stops braking at exactly zero across an absurd frame hitch', () => {
    // 0.5 s is roughly a 30-frame hitch. Without the guard the car brakes through zero
    // and drives away backwards, which is the bug this assertion exists to catch.
    const deltaS = 0.5;
    const forceN = longitudinalForceN(5, FULL_BRAKE, TUNING);
    const next = integrateSpeed(5, forceN, FULL_BRAKE, TUNING, deltaS);
    expect(next).toBe(0);
    expect(next).not.toBeLessThan(0);
  });

  it('stops coasting at exactly zero rather than rolling backwards', () => {
    // Rolling resistance alone needs an implausibly long step to overshoot from walking
    // pace; the point is that the guard holds no matter how long the step is.
    const deltaS = 30;
    const forceN = longitudinalForceN(0.1, NEUTRAL_INPUT, TUNING);
    expect(integrateSpeed(0.1, forceN, NEUTRAL_INPUT, TUNING, deltaS)).toBe(0);
    // And the same going backwards.
    const reverseForceN = longitudinalForceN(-0.1, NEUTRAL_INPUT, TUNING);
    expect(integrateSpeed(-0.1, reverseForceN, NEUTRAL_INPUT, TUNING, deltaS)).toBe(0);
  });

  it('still lets throttle carry the car through zero', () => {
    // Pulling out of reverse must not stall at zero: that is a driver-commanded crossing.
    const deltaS = 1;
    const forceN = longitudinalForceN(-5, FULL_THROTTLE, TUNING);
    expect(integrateSpeed(-5, forceN, FULL_THROTTLE, TUNING, deltaS)).toBeGreaterThan(0);
  });

  it('clamps to the tuned speed envelope', () => {
    expect(integrateSpeed(44, 1e6, FULL_THROTTLE, TUNING, 1)).toBe(TUNING.maxSpeedMps);
    expect(integrateSpeed(-5, -1e6, FULL_REVERSE, TUNING, 1)).toBe(-TUNING.maxReverseSpeedMps);
  });

  it('leaves a car already at rest at rest', () => {
    expect(
      integrateSpeed(0, longitudinalForceN(0, NEUTRAL_INPUT, TUNING), NEUTRAL_INPUT, TUNING, 1),
    ).toBe(0);
  });
});

describe('yawRateRadPerS', () => {
  it('is zero without speed or without steer', () => {
    expect(yawRateRadPerS(0, 0.4, TUNING)).toBe(0);
    expect(yawRateRadPerS(20, 0, TUNING)).toBe(0);
    expect(yawRateRadPerS(0, 0, TUNING)).toBe(0);
  });

  it('turns a positive steer angle into a negative yaw rate, because +z is South', () => {
    expect(yawRateRadPerS(10, 0.2, TUNING)).toBeLessThan(0);
    expect(yawRateRadPerS(10, -0.2, TUNING)).toBeGreaterThan(0);
    // Reversing with the wheels the same way swings the nose the other way.
    expect(yawRateRadPerS(-10, 0.2, TUNING)).toBeGreaterThan(0);
  });

  it('matches the bicycle model while under the grip ceiling', () => {
    const speedMps = 5;
    const steerRad = 0.2;
    const expected = -(speedMps * Math.tan(steerRad)) / TUNING.wheelBaseM;
    expect(Math.abs(speedMps * expected)).toBeLessThan(TUNING.maxLateralAccelMps2);
    expect(yawRateRadPerS(speedMps, steerRad, TUNING)).toBeCloseTo(expected, 12);
  });

  it('is clamped by the grip ceiling at speed', () => {
    const speedMps = 45;
    const yawRate = yawRateRadPerS(speedMps, TUNING.maxSteerRad, TUNING);
    expect(Math.abs(speedMps * yawRate)).toBeLessThanOrEqual(TUNING.maxLateralAccelMps2 + 1e-9);
    // Scaled down, not clipped to zero: the car still turns, it just washes out.
    expect(yawRate).toBeLessThan(0);
  });

  it('never demands more lateral grip than the tyres have', () => {
    for (let speedMps = -45; speedMps <= 45; speedMps += 1) {
      for (const steerRad of [-0.62, -0.3, -0.05, 0.05, 0.3, 0.62]) {
        const yawRate = yawRateRadPerS(speedMps, steerRad, TUNING);
        expect(Math.abs(speedMps * yawRate)).toBeLessThanOrEqual(TUNING.maxLateralAccelMps2 + 1e-9);
      }
    }
  });
});

describe('bodyTilt', () => {
  it('clamps roll and pitch in both directions', () => {
    const hardRight = bodyTilt(1000, 1000, TUNING);
    expect(hardRight.rollRad).toBe(TUNING.maxBodyRollRad);
    expect(hardRight.pitchRad).toBe(TUNING.maxBodyPitchRad);

    const hardLeft = bodyTilt(-1000, -1000, TUNING);
    expect(hardLeft.rollRad).toBe(-TUNING.maxBodyRollRad);
    expect(hardLeft.pitchRad).toBe(-TUNING.maxBodyPitchRad);
  });

  it('is linear and unclamped in the ordinary range', () => {
    const tilt = bodyTilt(2, 3, TUNING);
    expect(tilt.rollRad).toBeCloseTo(2 * TUNING.bodyRollRadPerMps2, 12);
    expect(tilt.pitchRad).toBeCloseTo(3 * TUNING.bodyPitchRadPerMps2, 12);
  });

  it('sits level with no acceleration', () => {
    expect(bodyTilt(0, 0, TUNING)).toEqual({ rollRad: 0, pitchRad: 0 });
  });
});

describe('stepVehicle', () => {
  it('is deterministic for the same state, input and step', () => {
    const state = createVehicleState(12, -3, 0.4);
    const input: VehicleInput = { throttle: 1, brake: 0, steer: 0.5, handbrake: 0 };
    expect(stepVehicle(state, input, TUNING, 1 / 60)).toEqual(
      stepVehicle(state, input, TUNING, 1 / 60),
    );

    // And over a whole run, not just one step.
    const runOnce = (): number[] => {
      let current = createVehicleState();
      const trace: number[] = [];
      for (let step = 0; step < 500; step += 1) {
        current = stepVehicle(
          current,
          { throttle: 1, brake: 0, steer: 0.7, handbrake: 0 },
          TUNING,
          1 / 120,
        );
        trace.push(current.x, current.z, current.headingRad, current.speedMps);
      }
      return trace;
    };
    expect(runOnce()).toEqual(runOnce());
  });

  it('returns the state untouched for a non-positive step', () => {
    const state = createVehicleState(5, 6, 0.2);
    expect(stepVehicle(state, FULL_THROTTLE, TUNING, 0)).toBe(state);
    expect(stepVehicle(state, FULL_THROTTLE, TUNING, -1 / 60)).toBe(state);
  });

  it('drives forward along the heading and never exceeds the top speed', () => {
    // A heading of PI/4 moves the car on both axes at once, so a sign error in either
    // component of `(sin θ, cos θ)` shows up here.
    const headingRad = Math.PI / 4;
    let state = createVehicleState(0, 0, headingRad);
    let previousSpeed = state.speedMps;

    for (let step = 0; step < 2000; step += 1) {
      const next = stepVehicle(state, FULL_THROTTLE, TUNING, 1 / 120);
      expect(next.speedMps).toBeLessThanOrEqual(TUNING.maxSpeedMps);
      expect(next.speedMps).toBeGreaterThanOrEqual(previousSpeed);
      expect(next.x).toBeGreaterThan(state.x);
      expect(next.z).toBeGreaterThan(state.z);
      // Straight ahead: no steer input means no yaw and no drift off the heading.
      expect(next.headingRad).toBe(headingRad);
      previousSpeed = next.speedMps;
      state = next;
    }

    expect(state.speedMps).toBeGreaterThan(25);
    expect(state.speedMps).toBeLessThan(TUNING.maxSpeedMps);
    expect(state.x).toBeCloseTo(state.z, 6);
  });

  it('keeps the heading inside (-PI, PI] through many revolutions', () => {
    let state = createVehicleState();
    for (let step = 0; step < 5000; step += 1) {
      state = stepVehicle(
        state,
        { throttle: 1, brake: 0, steer: 1, handbrake: 0 },
        TUNING,
        1 / 120,
      );
      expect(state.headingRad).toBeGreaterThan(-Math.PI);
      expect(state.headingRad).toBeLessThanOrEqual(Math.PI);
    }
    // A right-hand lock in a South-facing frame yaws negative, so the car has genuinely
    // circled rather than sat still.
    expect(state.speedMps).toBeGreaterThan(0);
  });

  it('comes to rest under braking and stays there', () => {
    let state = createVehicleState();
    for (let step = 0; step < 600; step += 1) {
      state = stepVehicle(state, FULL_THROTTLE, TUNING, 1 / 120);
    }
    expect(state.speedMps).toBeGreaterThan(5);

    for (let step = 0; step < 600; step += 1) {
      state = stepVehicle(state, FULL_BRAKE, TUNING, 1 / 120);
      expect(state.speedMps).toBeGreaterThanOrEqual(0);
    }
    expect(state.speedMps).toBe(0);
  });

  it('reports the accelerations it used for the cosmetic tilt', () => {
    const state = stepVehicle(createVehicleState(), FULL_THROTTLE, TUNING, 1 / 60);
    expect(state.longitudinalAccelMps2).toBeCloseTo(TUNING.engineForceN / TUNING.massKg, 9);
    expect(state.lateralAccelMps2).toBe(0);
  });
});

describe('PARKED_INPUT', () => {
  /** How fast the car is going when the player steps out: 0.3 m/s, about 1 km/h. */
  const EXIT_SPEED_MPS = 0.3;

  const leftAt = (speedMps: number): VehicleState => ({
    ...createVehicleState(12, -5, 0.8),
    speedMps,
  });

  it('settles a car nobody is driving to exact rest, where coasting never does', () => {
    // Two seconds is long enough that a player has looked away and short enough that
    // "it stopped" and "it is still going, slowly" are not the same picture.
    let parked = leftAt(EXIT_SPEED_MPS);
    let coasting = leftAt(EXIT_SPEED_MPS);
    for (let step = 0; step < 120; step += 1) {
      parked = stepVehicle(parked, PARKED_INPUT, TUNING, 1 / 60);
      coasting = stepVehicle(coasting, NEUTRAL_INPUT, TUNING, 1 / 60);
    }

    expect(parked.speedMps).toBe(0);
    // Rolling resistance is viscous, so the coasting car is only ever asymptotically
    // stopped: this is the creep the parked input exists to remove, asserted rather than
    // described so that reverting the fix fails here.
    expect(coasting.speedMps).toBeGreaterThan(0);
  });

  it('leaves the car within a few centimetres of where the driver got out', () => {
    const start = leftAt(EXIT_SPEED_MPS);
    let state = start;
    for (let step = 0; step < 120; step += 1) {
      state = stepVehicle(state, PARKED_INPUT, TUNING, 1 / 60);
    }
    // 20 kN of brake against 1400 kg stops 0.3 m/s inside two frames, so the car travels
    // roughly a centimetre — under the width of a kerbstone, and visually still parked.
    expect(Math.hypot(state.x - start.x, state.z - start.z)).toBeLessThan(0.02);

    // And it is genuinely at rest, not merely slow: another ten seconds moves it not at
    // all, bit for bit.
    const settled = state;
    for (let step = 0; step < 600; step += 1) {
      state = stepVehicle(state, PARKED_INPUT, TUNING, 1 / 60);
    }
    expect(state.x).toBe(settled.x);
    expect(state.z).toBe(settled.z);
    expect(state.headingRad).toBe(settled.headingRad);
  });

  it('brakes a car abandoned at speed to a halt rather than letting it roll away', () => {
    let state = leftAt(20);
    for (let step = 0; step < 300; step += 1) {
      state = stepVehicle(state, PARKED_INPUT, TUNING, 1 / 60);
      // The brake may never reverse the car: past zero it stays at zero.
      expect(state.speedMps).toBeGreaterThanOrEqual(0);
    }
    expect(state.speedMps).toBe(0);
  });
});

describe('createVehicleState', () => {
  it('starts at rest at the origin by default', () => {
    expect(createVehicleState()).toEqual({
      x: 0,
      z: 0,
      headingRad: 0,
      speedMps: 0,
      steerRad: 0,
      wheelspinMps: 0,
      slipRad: 0,
      lateralAccelMps2: 0,
      longitudinalAccelMps2: 0,
    });
  });
});

describe('drunkTuning', () => {
  it('is the same car, by identity, when sober', () => {
    // Identity rather than equality: this runs in the frame loop and the heap budget is
    // ~0 MB/min, so a sober frame must not allocate a fresh tuning sixty times a second.
    expect(drunkTuning(TUNING, 0)).toBe(TUNING);
    expect(drunkTuning(TUNING, -1)).toBe(TUNING);
  });

  it('gives the car more lock, and more of it at speed', () => {
    const drunk = drunkTuning(TUNING, 1);

    expect(drunk.maxSteerRad).toBeGreaterThan(TUNING.maxSteerRad);
    // At 34 m/s a sober car has narrowed all the way to `minSteerRad`; a drunk one has not.
    expect(steerLimitAtSpeed(40, drunk)).toBeGreaterThan(steerLimitAtSpeed(40, TUNING));
  });

  it('turns in faster and lets go slower, which is what makes it swim', () => {
    const drunk = drunkTuning(TUNING, 1);

    expect(drunk.steerRateRadPerS).toBeGreaterThan(TUNING.steerRateRadPerS);
    expect(drunk.steerReturnRateRadPerS).toBeLessThan(TUNING.steerReturnRateRadPerS);
    // The pairing is the mechanic: sober, releasing recentres faster than turning in. Drunk,
    // it is the other way round — the car keeps carving after you have stopped asking.
    expect(TUNING.steerReturnRateRadPerS).toBeGreaterThan(TUNING.steerRateRadPerS);
    expect(drunk.steerReturnRateRadPerS).toBeLessThan(drunk.steerRateRadPerS);
  });

  it('raises the grip ceiling, which is the only thing that tightens a fast corner', () => {
    // Backwards on purpose, and the reason is in `yawRateRadPerS`: at 18 m/s the bicycle
    // model asks for 43 m/s² of lateral acceleration against a ceiling of 13, so every
    // corner above walking pace is grip-limited and the steer angle sets nothing. Taking
    // grip away would make the drunk car plough straight on.
    expect(drunkTuning(TUNING, 1).maxLateralAccelMps2).toBeGreaterThan(TUNING.maxLateralAccelMps2);
    // Magnitude, because a right turn is a *negative* yaw rate here.
    expect(Math.abs(yawRateRadPerS(18, 0.35, drunkTuning(TUNING, 1)))).toBeGreaterThan(
      Math.abs(yawRateRadPerS(18, 0.35, TUNING)),
    );
  });

  it('leaves the brakes, the drag and the mass exactly alone', () => {
    const drunk = drunkTuning(TUNING, 1);

    // Speed goes *up*, and these are what stop it being free: the extra pace has to be
    // something the player deals with, not something the car absorbs for them.
    expect(drunk.brakeForceN).toBe(TUNING.brakeForceN);
    expect(drunk.dragCoefficient).toBe(TUNING.dragCoefficient);
    expect(drunk.massKg).toBe(TUNING.massKg);
  });

  it('gives the car a little more engine, because the driver can barely walk', () => {
    const drunk = drunkTuning(TUNING, 1);

    expect(drunk.engineForceN).toBeGreaterThan(TUNING.engineForceN);
    expect(drunk.maxSpeedMps).toBeGreaterThan(TUNING.maxSpeedMps);
    // Quicker, not a different class of car. Past about a fifth, drink-driving becomes the
    // fastest way to cross the city, which is not a statement to make by accident.
    expect(drunk.maxSpeedMps).toBeLessThan(TUNING.maxSpeedMps * 1.2);
  });

  it('scales continuously, so no threshold snaps the steering', () => {
    const half = drunkTuning(TUNING, 0.5);

    expect(half.maxSteerRad).toBeGreaterThan(TUNING.maxSteerRad);
    expect(half.maxSteerRad).toBeLessThan(drunkTuning(TUNING, 1).maxSteerRad);
    // A drink over the top is still the top, not a car with 1.6 rad of lock.
    expect(drunkTuning(TUNING, 4)).toEqual(drunkTuning(TUNING, 1));
  });

  it('actually turns tighter over a step, not just on paper', () => {
    // The end-to-end check: same input, same speed, one drunk car and one sober one.
    let sober: VehicleState = { ...createVehicleState(), speedMps: 18 };
    let drunk: VehicleState = { ...createVehicleState(), speedMps: 18 };
    const turning: VehicleInput = { throttle: 0.4, brake: 0, steer: 1, handbrake: 0 };
    const tipsy = drunkTuning(TUNING, 1);

    for (let step = 0; step < 90; step += 1) {
      sober = stepVehicle(sober, turning, TUNING, 1 / 60);
      drunk = stepVehicle(drunk, turning, tipsy, 1 / 60);
    }

    // A right turn is a negative yaw rate — see the sign note at the top of vehicle-math.ts.
    expect(drunk.headingRad).toBeLessThan(sober.headingRad);
  });
});

describe('the handbrake', () => {
  const DRIFTING: VehicleInput = { throttle: 0.35, brake: 0, steer: 1, handbrake: 1 };
  const GRIPPING: VehicleInput = { ...DRIFTING, handbrake: 0 };

  /** Drives one input from 20 m/s — a speed you would actually take a corner at. */
  function corner(
    input: VehicleInput,
    seconds: number,
    from: VehicleState | null = null,
  ): VehicleState {
    let state: VehicleState = from ?? { ...createVehicleState(), speedMps: 20 };
    for (let step = 0; step < Math.round(seconds * 120); step += 1) {
      state = stepVehicle(state, input, TUNING, 1 / 120);
    }
    return state;
  }

  it('slides the car sideways rather than stopping it', () => {
    const drifting = corner(DRIFTING, 1);

    // The whole feature in one assertion: the car is pointing a long way from where it is
    // going. Before this existed, `handbrake` meant `brake: 1` and one second of it took
    // the car from 20 m/s to 4.5 — a hard stop, in a corner, from the key you pull to get
    // the back end out.
    expect(Math.abs(drifting.slipRad)).toBeGreaterThan(0.5);
    expect(drifting.speedMps).toBeGreaterThan(12);
  });

  it('costs less speed than the footbrake, by a wide margin', () => {
    const held = corner({ throttle: 0, brake: 0, steer: 0, handbrake: 1 }, 1);
    const braked = corner(FULL_BRAKE, 1);

    expect(held.speedMps).toBeGreaterThan(braked.speedMps * 2);
  });

  it('does nothing at all in a straight line but slow the car a little', () => {
    // No yaw, no slip: there is nothing for the rear tyres to lose grip *against*. This is
    // also why it is safe to hold — it cannot spin a car that is not turning.
    const straight = corner({ throttle: 0, brake: 0, steer: 0, handbrake: 1 }, 1.5);

    expect(straight.slipRad).toBe(0);
    expect(straight.headingRad).toBe(0);
  });

  it('turns the car much further than grip alone would, for the same steering', () => {
    const drifting = corner(DRIFTING, 1);
    const gripping = corner(GRIPPING, 1);

    // A right turn is a negative yaw rate — see the sign note at the top of vehicle-math.ts.
    expect(drifting.headingRad).toBeLessThan(gripping.headingRad * 1.5);
    expect(gripping.slipRad).toBe(0);
  });

  it('points the nose right of the course in a right-hand slide', () => {
    const drifting = corner(DRIFTING, 1);

    // Sign discipline, because the alternative is a car that drifts the wrong way and looks
    // almost right. Right turn: heading goes negative, and the course lags behind it.
    expect(drifting.headingRad).toBeLessThan(0);
    expect(drifting.slipRad).toBeGreaterThan(0);
    expect(drifting.headingRad + drifting.slipRad).toBeGreaterThan(drifting.headingRad);
  });

  it('caps the slide short of a spin', () => {
    const held = corner(DRIFTING, 6);

    expect(Math.abs(held.slipRad)).toBeLessThanOrEqual(TUNING.maxSlipRad);
  });

  it('lets go when the player does', () => {
    const drifting = corner(DRIFTING, 1);
    const caught = corner({ throttle: 0.35, brake: 0, steer: 0, handbrake: 0 }, 0.6, drifting);

    // Under a tenth of what it was, in six tenths of a second. Catching a slide has to feel
    // like catching it, which means the car is straight while the input still feels recent.
    expect(Math.abs(caught.slipRad)).toBeLessThan(Math.abs(drifting.slipRad) * 0.1);
  });

  it('leaves a car that never pulls it driving exactly the line it always drove', () => {
    // The regression that matters most: this changed how *every* car integrates position,
    // and the gripping car must come out bit-for-bit where the bicycle model put it.
    let state: VehicleState = { ...createVehicleState(), speedMps: 20 };
    for (let step = 0; step < 240; step += 1) {
      state = stepVehicle(state, GRIPPING, TUNING, 1 / 120);
      expect(state.slipRad).toBe(0);
    }
    expect(Math.hypot(state.x, state.z)).toBeGreaterThan(0);
  });

  it('is a fraction of the footbrake in the tuning itself', () => {
    expect(TUNING.handbrakeForceN).toBeLessThan(TUNING.brakeForceN / 3);
    // Held slides last; released ones do not.
    expect(TUNING.slipHoldTauS).toBeGreaterThan(TUNING.slipRecoveryTauS * 4);
  });
});

describe('speedKph', () => {
  it('converts m/s to km/h', () => {
    expect(speedKph(0)).toBe(0);
    expect(speedKph(10)).toBeCloseTo(36, 9);
    expect(speedKph(-10)).toBeCloseTo(-36, 9);
  });
});

describe('both pedals', () => {
  const both = (steer = 0): VehicleInput => ({
    throttle: 0,
    brake: 0,
    steer,
    handbrake: 0,
    burnout: 1,
  });
  const go: VehicleInput = { throttle: 1, brake: 0, steer: 0, handbrake: 0 };
  const run = (from: VehicleState, input: VehicleInput, seconds: number): VehicleState => {
    let state = from;
    for (let i = 0; i < seconds * 60; i += 1) state = stepVehicle(state, input, TUNING, 1 / 60);
    return state;
  };

  it('spins the tyres and keeps the car where it is', () => {
    const state = run(createVehicleState(3, 4, 0.7), both(), 5);
    expect(state).toMatchObject({ x: 3, z: 4, headingRad: 0.7, speedMps: 0 });
    expect(state.wheelspinMps).toBe(WHEELSPIN_FULL_MPS);
  });

  it('swings the tail round the front wheels when steered, to the side steered to', () => {
    const half = TUNING.wheelBaseM / 2;
    const nose = ({ x, z, headingRad }: VehicleState): [number, number] => [
      x + Math.sin(headingRad) * half,
      z + Math.cos(headingRad) * half,
    ];
    const from = createVehicleState();
    const right = run(from, both(1), 1.5);
    const left = run(from, both(-1), 1.5);
    expect(right.headingRad).toBeLessThan(-0.8);
    expect(left.headingRad).toBeCloseTo(-right.headingRad);
    expect(nose(right)[0]).toBeCloseTo(nose(from)[0]);
    expect(nose(right)[1]).toBeCloseTo(nose(from)[1]);
  });

  it('launches harder off spinning tyres than from cold', () => {
    const cold = run(createVehicleState(), go, 1);
    const hot = run(run(createVehicleState(), both(), 2), go, 1);
    expect(hot.speedMps).toBeGreaterThan(cold.speedMps + 0.5);
    expect(run(hot, go, 1).wheelspinMps).toBe(0);
  });

  it('slides at speed, holds the slide, and is caught by steering against it', () => {
    const moving = { ...createVehicleState(), speedMps: 14 };
    const sliding = run(moving, both(0.6), 1.2);
    expect(Math.abs(sliding.slipRad)).toBeGreaterThan(0.4);
    expect(sliding.speedMps).toBeGreaterThan(8);
    const caught = run(sliding, both(-0.6), 0.8);
    expect(Math.abs(caught.slipRad)).toBeLessThan(Math.abs(sliding.slipRad) * 0.7);
    // Nothing like the brake alone, which stops it.
    const braked = run(moving, { throttle: 0, brake: 1, steer: 0.6, handbrake: 0 }, 1.2);
    expect(braked.speedMps).toBeLessThan(4);
    expect(braked.slipRad).toBe(0);
  });
});

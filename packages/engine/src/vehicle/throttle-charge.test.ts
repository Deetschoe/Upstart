import { describe, expect, it } from 'vitest';

import {
  CHARGE_RAMP_S,
  CHARGE_RELEASE_S,
  chargedTuning,
  updateThrottleCharge,
} from './throttle-charge.js';
import {
  DEFAULT_VEHICLE_TUNING,
  createVehicleState,
  stepVehicle,
  type VehicleTuning,
} from './vehicle-math.js';

const STEP_S = 1 / 60;
const FULL_THROTTLE = Object.freeze({ throttle: 1, brake: 0, steer: 0, handbrake: 0 });

/** Where the car stops accelerating: drag against engine, found by driving it there. */
function terminalSpeedMps(tuning: VehicleTuning): number {
  let state = createVehicleState();
  // 90 s is comfortably past the knee on every tuning here; the last second moves it by
  // millimetres per second.
  for (let step = 0; step < 90 * 60; step += 1) {
    state = stepVehicle(state, FULL_THROTTLE, tuning, STEP_S);
  }
  return state.speedMps;
}

function hold(seconds: number, from = 0): number {
  let charge = from;
  for (let step = 0; step < seconds * 60; step += 1) {
    charge = updateThrottleCharge(charge, true, false, STEP_S);
  }
  return charge;
}

describe('updateThrottleCharge', () => {
  it('takes the advertised twenty-five seconds to fill', () => {
    expect(hold(CHARGE_RAMP_S)).toBeCloseTo(1, 6);
    // Half way there at half the time: the ramp is linear, so the player can feel where they
    // are in it without a gauge.
    expect(hold(CHARGE_RAMP_S / 2)).toBeCloseTo(0.5, 6);
  });

  it('stops at full however long the key is held', () => {
    expect(hold(CHARGE_RAMP_S * 3)).toBe(1);
  });

  it('bleeds back down over the release window, not instantly', () => {
    let charge = 1;
    for (let step = 0; step < CHARGE_RELEASE_S * 60; step += 1) {
      charge = updateThrottleCharge(charge, false, false, STEP_S);
    }
    expect(charge).toBe(0);
  });

  it('keeps most of a full charge through a corner', () => {
    // Lifting off for a second is driving, not stopping. If this ever falls near zero the
    // fast car has become unreachable on anything but a straight entered from a standstill.
    let charge = 1;
    for (let step = 0; step < 60; step += 1) {
      charge = updateThrottleCharge(charge, false, false, STEP_S);
    }
    expect(charge).toBeGreaterThan(0.8);
  });

  it('empties the moment the brake is touched', () => {
    expect(updateThrottleCharge(1, false, true, STEP_S)).toBe(0);
    // Even with the throttle still down — braking into the power does not preserve it.
    expect(updateThrottleCharge(1, true, true, STEP_S)).toBe(0);
  });

  it('holds still on a zero-length or paused frame', () => {
    expect(updateThrottleCharge(0.4, true, false, 0)).toBeCloseTo(0.4, 6);
  });

  it('clamps a charge handed to it out of range', () => {
    expect(updateThrottleCharge(-3, false, false, STEP_S)).toBe(0);
    expect(updateThrottleCharge(9, true, false, STEP_S)).toBe(1);
  });
});

describe('chargedTuning', () => {
  it('returns the tuning it was given, by identity, at zero', () => {
    // The frame loop calls this on every uncharged frame and the heap budget is ~0 MB/min.
    expect(chargedTuning(DEFAULT_VEHICLE_TUNING, 0)).toBe(DEFAULT_VEHICLE_TUNING);
  });

  it('leaves everything except the engine and the ceiling alone', () => {
    const charged = chargedTuning(DEFAULT_VEHICLE_TUNING, 1);

    expect(charged.engineForceN).toBeGreaterThan(DEFAULT_VEHICLE_TUNING.engineForceN);
    expect(charged.maxSpeedMps).toBeGreaterThan(DEFAULT_VEHICLE_TUNING.maxSpeedMps);
    // The brakes especially: a car that gained speed and stopping power together would never
    // have to be driven any differently.
    expect(charged.brakeForceN).toBe(DEFAULT_VEHICLE_TUNING.brakeForceN);
    expect(charged.dragCoefficient).toBe(DEFAULT_VEHICLE_TUNING.dragCoefficient);
    expect(charged.maxLateralAccelMps2).toBe(DEFAULT_VEHICLE_TUNING.maxLateralAccelMps2);
  });

  it('actually makes the car faster, by about the margin the docblock claims', () => {
    // The point of the whole module, asserted against the car rather than against the
    // multiplier: `maxSpeedMps` is a ceiling the drag term never lets the car reach, so a
    // gain that looks like 1.8 in the tuning is worth much less than that on the road.
    const base = terminalSpeedMps(DEFAULT_VEHICLE_TUNING);
    const full = terminalSpeedMps(chargedTuning(DEFAULT_VEHICLE_TUNING, 1));

    expect(base).toBeGreaterThan(25);
    expect(base).toBeLessThan(30);
    expect(full).toBeGreaterThan(40);
    expect(full).toBeLessThan(48);
  });

  it('gains monotonically, so holding longer is never worse', () => {
    const speeds = [0, 0.25, 0.5, 0.75, 1].map((charge) =>
      terminalSpeedMps(chargedTuning(DEFAULT_VEHICLE_TUNING, charge)),
    );

    for (let index = 1; index < speeds.length; index += 1) {
      expect(speeds[index] ?? 0).toBeGreaterThan(speeds[index - 1] ?? 0);
    }
  });
});

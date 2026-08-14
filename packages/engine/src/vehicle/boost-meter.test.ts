import { describe, expect, it } from 'vitest';

import {
  BOOST_CAPACITY_S,
  BOOST_REARM_S,
  BOOST_REGEN_RATE,
  FULL_BOOST,
  boostedTuning,
  updateBoost,
  type BoostMeter,
} from './boost-meter.js';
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

function run(meter: BoostMeter, seconds: number, wanted: boolean): BoostMeter {
  let next = meter;
  for (let step = 0; step < Math.round(seconds * 60); step += 1) {
    next = updateBoost(next, wanted, STEP_S);
  }
  return next;
}

describe('updateBoost', () => {
  it('starts full, and does not creep up while driving', () => {
    // The rule this module exists for. The version it replaces charged whenever the throttle
    // was down, so the fastest car was the one you got by holding a key for long enough — the
    // player never chose it and never spent it.
    expect(FULL_BOOST.remainingS).toBe(BOOST_CAPACITY_S);
    expect(run(FULL_BOOST, 30, false).remainingS).toBe(BOOST_CAPACITY_S);
  });

  it('lasts the advertised twenty seconds and no longer', () => {
    const spent = run(FULL_BOOST, BOOST_CAPACITY_S, true);

    expect(spent.remainingS).toBe(0);
    expect(spent.active).toBe(false);
    expect(spent.recharging).toBe(true);
    // Half the meter for half the time: a linear drain is what makes the seconds on the HUD
    // mean seconds.
    expect(run(FULL_BOOST, BOOST_CAPACITY_S / 2, true).remainingS).toBeCloseTo(
      BOOST_CAPACITY_S / 2,
      3,
    );
  });

  it('only spends while the key is down', () => {
    const half = run(FULL_BOOST, 6, true);
    const later = run(half, 0.5, false);

    expect(half.active).toBe(true);
    expect(later.active).toBe(false);
    expect(later.remainingS).toBeGreaterThan(half.remainingS);
  });

  it('takes twice as long to earn back as to spend', () => {
    const empty = run(FULL_BOOST, BOOST_CAPACITY_S, true);
    const refilled = run(empty, BOOST_CAPACITY_S / BOOST_REGEN_RATE, false);

    expect(refilled.remainingS).toBe(BOOST_CAPACITY_S);
    expect(refilled.recharging).toBe(false);
  });

  it('refuses to re-engage until the meter is back above the re-arm level', () => {
    // The regression this exists for: without the latch, an empty meter fires again on the
    // next frame with a hundredth of a second in it, and a held key gives a boost that
    // stutters on and off at the frame rate.
    let meter = run(FULL_BOOST, BOOST_CAPACITY_S, true);
    expect(meter.active).toBe(false);

    meter = run(meter, (BOOST_REARM_S - 1) / BOOST_REGEN_RATE, true);
    expect(meter.active).toBe(false);
    expect(meter.recharging).toBe(true);
    // Still filling, because a locked-out meter is not spending what it has.
    expect(meter.remainingS).toBeGreaterThan(0);

    meter = run(meter, 2 / BOOST_REGEN_RATE, true);
    expect(meter.active).toBe(true);
  });

  it('returns the meter it was given, by identity, when nothing changed', () => {
    // A full meter with the key up is the commonest frame there is, and this runs sixty times
    // a second against a heap budget of ~0 MB/min.
    expect(updateBoost(FULL_BOOST, false, STEP_S)).toBe(FULL_BOOST);
  });

  it('holds still on a zero-length or paused frame', () => {
    const half = run(FULL_BOOST, 10, true);

    expect(updateBoost(half, true, 0)).toBe(half);
  });

  it('clamps a meter handed to it out of range', () => {
    const overfull = updateBoost({ remainingS: 900, active: false, recharging: false }, false, 1);
    const negative = updateBoost({ remainingS: -5, active: false, recharging: false }, true, 1);

    expect(overfull.remainingS).toBe(BOOST_CAPACITY_S);
    expect(negative.remainingS).toBeGreaterThanOrEqual(0);
    expect(negative.active).toBe(false);
  });
});

describe('boostedTuning', () => {
  it('returns the tuning it was given, by identity, when off', () => {
    expect(boostedTuning(DEFAULT_VEHICLE_TUNING, false)).toBe(DEFAULT_VEHICLE_TUNING);
  });

  it('leaves everything except the engine and the ceiling alone', () => {
    const boosted = boostedTuning(DEFAULT_VEHICLE_TUNING, true);

    expect(boosted.engineForceN).toBeGreaterThan(DEFAULT_VEHICLE_TUNING.engineForceN);
    expect(boosted.maxSpeedMps).toBeGreaterThan(DEFAULT_VEHICLE_TUNING.maxSpeedMps);
    // The brakes especially: a car that gained speed and stopping power together would never
    // have to be driven any differently.
    expect(boosted.brakeForceN).toBe(DEFAULT_VEHICLE_TUNING.brakeForceN);
    expect(boosted.dragCoefficient).toBe(DEFAULT_VEHICLE_TUNING.dragCoefficient);
    expect(boosted.maxLateralAccelMps2).toBe(DEFAULT_VEHICLE_TUNING.maxLateralAccelMps2);
  });

  it('actually makes the car faster, by about the margin the docblock claims', () => {
    // The point of the whole module, asserted against the car rather than against the
    // multiplier: `maxSpeedMps` is a ceiling the drag term never lets the car reach, so a
    // gain that looks like 1.8 in the tuning is worth much less than that on the road.
    const base = terminalSpeedMps(DEFAULT_VEHICLE_TUNING);
    const boosted = terminalSpeedMps(boostedTuning(DEFAULT_VEHICLE_TUNING, true));

    expect(base).toBeGreaterThan(25);
    expect(base).toBeLessThan(30);
    expect(boosted).toBeGreaterThan(40);
    expect(boosted).toBeLessThan(48);
  });
});

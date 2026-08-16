import { describe, expect, it } from 'vitest';

import { RUN_SPEED_MPS, SPRINT_SPEED_MPS, WALK_SPEED_MPS } from '../character/controller.js';
import { DEFAULT_VEHICLE_TUNING } from '../vehicle/vehicle-math.js';

import {
  ENGINE_IDLE_RATE,
  ENGINE_MAX_RATE,
  FOOTSTEP_MAX_RATE,
  FOOTSTEP_MIN_RATE,
  engineGain,
  engineRate,
  footstepMix,
} from './motion-sound.js';

describe('footsteps', () => {
  it('is silent standing still', () => {
    expect(footstepMix(0, true).playing).toBe(false);
  });

  it('is silent in the air, where there is no ground to hit', () => {
    expect(footstepMix(SPRINT_SPEED_MPS, false).playing).toBe(false);
  });

  it('plays at every speed a character actually travels at', () => {
    for (const speed of [WALK_SPEED_MPS, RUN_SPEED_MPS, SPRINT_SPEED_MPS]) {
      expect(footstepMix(speed, true).playing).toBe(true);
    }
  });

  it('plays the clip as authored at a run', () => {
    expect(footstepMix(RUN_SPEED_MPS, true).rate).toBeCloseTo(1, 5);
  });

  it('speeds up for a sprint, but only a little', () => {
    const sprint = footstepMix(SPRINT_SPEED_MPS, true).rate;
    expect(sprint).toBeGreaterThan(1);
    expect(sprint).toBe(FOOTSTEP_MAX_RATE);
  });

  it('never drops below the floor at a crawl', () => {
    expect(footstepMix(0.5, true).rate).toBe(FOOTSTEP_MIN_RATE);
  });

  it('plays a walk a little slower than a run', () => {
    const walk = footstepMix(WALK_SPEED_MPS, true).rate;
    expect(walk).toBe(FOOTSTEP_MIN_RATE);
    expect(walk).toBeLessThan(1);
  });

  it('rises with speed, on both sides of the hinge', () => {
    expect(footstepMix(3, true).rate).toBeGreaterThan(footstepMix(2.5, true).rate);
    expect(footstepMix(5.5, true).rate).toBeGreaterThan(footstepMix(4.5, true).rate);
  });
});

describe('the engine', () => {
  it('idles at rest rather than going silent', () => {
    expect(engineRate(0)).toBe(ENGINE_IDLE_RATE);
    expect(engineGain(0)).toBeGreaterThan(0);
  });

  it('tops out exactly where the car does', () => {
    expect(engineRate(DEFAULT_VEHICLE_TUNING.maxSpeedMps)).toBeCloseTo(ENGINE_MAX_RATE, 5);
  });

  it('does not exceed the ceiling above the car’s own limit', () => {
    expect(engineRate(120)).toBeCloseTo(ENGINE_MAX_RATE, 5);
  });

  it('sounds the same in reverse as forwards at the same speed', () => {
    expect(engineRate(-8)).toBeCloseTo(engineRate(8), 10);
    expect(engineGain(-8)).toBeCloseTo(engineGain(8), 10);
  });

  it('front-loads the pull, so pulling away is where most of the rise is', () => {
    // Half the rate range is spent by a quarter of the top speed. A linear map would leave
    // the pull-away almost silent and the whole rise stacked at speeds you rarely reach.
    const quarter = engineRate(DEFAULT_VEHICLE_TUNING.maxSpeedMps / 4);
    expect(quarter).toBeCloseTo(ENGINE_IDLE_RATE + (ENGINE_MAX_RATE - ENGINE_IDLE_RATE) / 2, 5);
  });

  it('reaches full level well before top speed and stays there', () => {
    expect(engineGain(DEFAULT_VEHICLE_TUNING.maxSpeedMps / 3)).toBeCloseTo(1, 5);
    expect(engineGain(DEFAULT_VEHICLE_TUNING.maxSpeedMps)).toBeCloseTo(1, 5);
  });
});

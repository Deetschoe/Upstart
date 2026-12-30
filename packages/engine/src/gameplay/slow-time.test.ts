import { describe, expect, it } from 'vitest';

import {
  PLAYER_PACE,
  SLOW_EASE_S,
  WORLD_PACE,
  createSlowTime,
  maySlowTime,
  type SlowMoment,
} from './slow-time.js';

function run(time: ReturnType<typeof createSlowTime>, seconds: number, fps = 60): void {
  for (let i = 0; i < Math.round(seconds * fps); i += 1) time.step(1 / fps);
}

describe('slow time', () => {
  it('changes nothing at all while it is off', () => {
    const time = createSlowTime();
    time.step(0.0173);
    expect([time.worldDeltaS, time.playerDeltaS]).toEqual([0.0173, 0.0173]);
    expect([time.amount, time.worldPace, time.playerPace]).toEqual([0, 1, 1]);
  });

  it('slows the world to a quarter and the player to less than that', () => {
    const time = createSlowTime();
    time.toggle();
    run(time, SLOW_EASE_S + 0.05);
    time.step(0.01);
    expect(time.worldDeltaS).toBeCloseTo(0.01 * WORLD_PACE, 10);
    expect(time.playerDeltaS).toBeCloseTo(0.01 * PLAYER_PACE, 10);
    expect(PLAYER_PACE).toBeGreaterThan(WORLD_PACE);
  });

  it('gets there and back smoothly, with no frame that jumps', () => {
    const time = createSlowTime();
    time.step(1 / 60);
    let last = time.worldDeltaS;
    const walk = (): void => {
      for (let i = 0; i < 30; i += 1) {
        time.step(1 / 60);
        // The steepest part of the ease is 1.5 times the average of it.
        const most = ((1 - WORLD_PACE) * 1.5) / (SLOW_EASE_S * 60);
        expect(Math.abs(time.worldDeltaS - last) * 60).toBeLessThanOrEqual(most + 1e-9);
        last = time.worldDeltaS;
      }
    };
    time.toggle();
    walk();
    expect(time.amount).toBe(1);
    time.toggle();
    walk();
    expect(time.amount).toBe(0);
    expect(time.worldDeltaS).toBe(1 / 60);
  });

  it('turns back from half way without a jump', () => {
    const time = createSlowTime();
    time.toggle();
    run(time, SLOW_EASE_S / 2);
    const half = time.amount;
    expect(half).toBeGreaterThan(0.3);
    expect(time.toggle()).toBe(false);
    time.step(1 / 240);
    expect(Math.abs(time.amount - half)).toBeLessThan(0.03);
  });

  it('takes as much of the world with it at any frame rate', () => {
    const at = (fps: number): number => {
      const time = createSlowTime();
      time.toggle();
      run(time, 2, fps);
      return time.worldS;
    };
    expect(at(30)).toBeCloseTo(at(120), 2);
  });

  it('never runs a clock backwards', () => {
    const time = createSlowTime();
    let [world, player] = [0, 0];
    for (let i = 0; i < 300; i += 1) {
      if (i % 7 === 0) time.toggle();
      time.step(1 / 60);
      expect(time.worldS).toBeGreaterThan(world);
      expect(time.playerS).toBeGreaterThanOrEqual(player);
      [world, player] = [time.worldS, time.playerS];
    }
  });

  it('says whether there was anything to end', () => {
    const time = createSlowTime();
    expect(time.end()).toBe(false);
    time.toggle();
    expect(time.end()).toBe(true);
    expect(time.on).toBe(false);
  });
});

describe('where time may be slow', () => {
  const street: SlowMoment = {
    inStory: true,
    alive: true,
    hasFocus: true,
    held: false,
    busy: false,
    inSeat: false,
    inRoom: false,
    phoneOut: false,
  };

  it('may on the street, in a room, in a ride and with the phone out', () => {
    expect(maySlowTime(street)).toBe(true);
    expect(maySlowTime({ ...street, inRoom: true })).toBe(true);
    expect(maySlowTime({ ...street, busy: true, inSeat: true })).toBe(true);
    expect(maySlowTime({ ...street, busy: true, phoneOut: true })).toBe(true);
  });

  it.each<[string, Partial<SlowMoment>]>([
    ['in a city shared with friends', { inStory: false }],
    ['in a ride there', { inStory: false, busy: true, inSeat: true }],
    ['dead', { alive: false }],
    ['in another window', { hasFocus: false }],
    ['in the menu', { held: true }],
    ['being arrested, in a doorway or at a panel', { busy: true }],
    ['asleep at home', { busy: true, inSeat: true, inRoom: true }],
    ['dead with the phone out', { alive: false, busy: true, phoneOut: true }],
  ])('may not %s', (_, change) => {
    expect(maySlowTime({ ...street, ...change })).toBe(false);
  });
});

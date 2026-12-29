import { describe, expect, it } from 'vitest';

import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import { solarPosition } from '../render/solar.js';
import { createStorySky, daySkyMs, WAKING_SKY_MS } from './day-sky.js';

const DEG = 180 / Math.PI;
const altitudeDeg = (used: number): number => solarPosition(daySkyMs(used)).altitudeRad * DEG;

describe('daySkyMs', () => {
  it('has a morning, an afternoon, a last light and a night, in that order', () => {
    const hours = [0, 1, 2, 3].map((used) => Math.floor(utcMsToClockMinutes(daySkyMs(used)) / 60));
    expect(hours).toEqual([9, 13, 16, 0]);
    expect(daySkyMs(3)).toBeGreaterThan(daySkyMs(2));
    expect(altitudeDeg(0)).toBeGreaterThan(10);
    expect(altitudeDeg(1)).toBeGreaterThan(20);
    expect(altitudeDeg(2)).toBeGreaterThan(0);
    expect(altitudeDeg(2)).toBeLessThan(6);
    expect(altitudeDeg(3)).toBeLessThan(-12);
  });

  it('wakes whoever slept at home when the offices open, with the sun already up', () => {
    expect(utcMsToClockMinutes(WAKING_SKY_MS)).toBe(8 * 60);
    expect(WAKING_SKY_MS).toBeLessThan(daySkyMs(0));
    expect(solarPosition(WAKING_SKY_MS).altitudeRad * DEG).toBeGreaterThan(2);
  });

  it('stays at the night for a count past the end', () => {
    expect(daySkyMs(9)).toBe(daySkyMs(3));
    expect(daySkyMs(-1)).toBe(daySkyMs(0));
  });
});

describe('createStorySky', () => {
  it('is nothing without a day', () => {
    const sky = createStorySky();
    sky.update(1, null);
    expect(sky.nowMs).toBeNull();
  });

  it('starts where the day is, and lets the hours go by to the next part of it', () => {
    const sky = createStorySky();
    sky.update(1, daySkyMs(0));
    expect(sky.nowMs).toBe(daySkyMs(0));
    let last = daySkyMs(0);
    for (let step = 0; step < 6; step += 1) {
      sky.update(1, daySkyMs(1));
      expect(sky.nowMs).toBeGreaterThanOrEqual(last);
      last = sky.nowMs ?? 0;
    }
    expect(sky.nowMs).toBe(daySkyMs(1));
  });

  it('keeps up with a clock that runs', () => {
    const sky = createStorySky();
    for (let atMs = daySkyMs(0); atMs < daySkyMs(0) + 5000; atMs += 16) {
      sky.update(0.016, atMs);
      expect(sky.nowMs).toBe(atMs);
    }
  });

  it('catches up with a clock that ran on while nobody looked', () => {
    const sky = createStorySky();
    let atMs = daySkyMs(0);
    sky.update(0.016, atMs);
    atMs += 2 * 60 * 60_000;
    for (let step = 0; step < 400; step += 1) {
      atMs += 16;
      sky.update(0.016, atMs);
    }
    expect(sky.nowMs).toBe(atMs);
  });

  it('does not run a night backwards into the next morning', () => {
    const sky = createStorySky();
    sky.update(1, daySkyMs(3));
    sky.update(0.01, daySkyMs(0));
    expect(sky.nowMs).toBe(daySkyMs(0));
  });
});

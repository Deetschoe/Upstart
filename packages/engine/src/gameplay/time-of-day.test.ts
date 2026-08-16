import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_CLOCK_MINUTES,
  clockMinutesToUtcMs,
  createTimeOfDayState,
  formatClockMinutes,
  parseClockMinutes,
  timeCommand,
  utcMsToClockMinutes,
} from './time-of-day.js';

const MS_PER_DAY = 86_400_000;

describe('createTimeOfDayState', () => {
  it('starts in daylight, whatever time the tab was opened at', () => {
    // Deliberately loaded at 3am: the default must not be a consequence of when you load, or
    // half of everyone who opens the game gets a dark city.
    const threeAm = clockMinutesToUtcMs(3 * 60, Date.now());

    expect(createTimeOfDayState(threeAm).overrideMs).toBe(
      clockMinutesToUtcMs(DEFAULT_CLOCK_MINUTES, threeAm),
    );
  });

  it('dates the daylight default today, not at the epoch', () => {
    // The override is an instant, not a time of day. Dated wrong, the sun is dated with it.
    const nowMs = Date.now();
    const override = createTimeOfDayState(nowMs).overrideMs;

    expect(override).toBeGreaterThan(nowMs - MS_PER_DAY);
    expect(override).toBeLessThan(nowMs + MS_PER_DAY);
  });

  it('reports whether the override actually changed', () => {
    const state = createTimeOfDayState();
    expect(state.set(1_000)).toBe(true);
    expect(state.set(1_000)).toBe(false);
    expect(state.set(null)).toBe(true);
  });

  it('survives until something clears it, with no mode to fall out of', () => {
    // The point of the move off BuilderState: leaving builder mode used to drop the scrub.
    const state = createTimeOfDayState();
    state.set(1_000);
    expect(state.overrideMs).toBe(1_000);
  });

  it('refuses a non-finite instant, which would render as a black world', () => {
    const nowMs = Date.now();
    const state = createTimeOfDayState(nowMs);
    expect(state.set(Number.NaN)).toBe(false);
    expect(state.overrideMs).toBe(clockMinutesToUtcMs(DEFAULT_CLOCK_MINUTES, nowMs));
  });

  it('notifies listeners on a real change and not on a no-op', () => {
    const state = createTimeOfDayState();
    const listener = vi.fn();
    state.onChange(listener);

    state.set(1_000);
    state.set(1_000);
    state.set(null);

    expect(listener.mock.calls).toEqual([[1_000], [null]]);
  });

  it('stops notifying once unsubscribed', () => {
    const state = createTimeOfDayState();
    const listener = vi.fn();
    state.onChange(listener)();

    state.set(1_000);

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('parseClockMinutes', () => {
  it('reads 24-hour times', () => {
    expect(parseClockMinutes('18:30')).toBe(18 * 60 + 30);
    expect(parseClockMinutes('0:00')).toBe(0);
    expect(parseClockMinutes('23:59')).toBe(23 * 60 + 59);
  });

  it('reads a bare hour', () => {
    expect(parseClockMinutes('7')).toBe(7 * 60);
  });

  it('reads 12-hour times, including the midnight and noon special cases', () => {
    expect(parseClockMinutes('6pm')).toBe(18 * 60);
    expect(parseClockMinutes('6:45 PM')).toBe(18 * 60 + 45);
    expect(parseClockMinutes('12am')).toBe(0);
    expect(parseClockMinutes('12pm')).toBe(12 * 60);
  });

  it('rejects impossible clock readings rather than wrapping them', () => {
    expect(parseClockMinutes('25:00')).toBeNull();
    expect(parseClockMinutes('12:60')).toBeNull();
    expect(parseClockMinutes('13pm')).toBeNull();
    expect(parseClockMinutes('golden hour')).toBeNull();
    expect(parseClockMinutes('')).toBeNull();
  });
});

describe('clockMinutesToUtcMs', () => {
  it('lands on the requested local wall-clock time today', () => {
    const nowMs = new Date(2026, 7, 12, 3, 17).getTime();
    const result = new Date(clockMinutesToUtcMs(18 * 60 + 30, nowMs));

    expect(result.getHours()).toBe(18);
    expect(result.getMinutes()).toBe(30);
    expect(result.getDate()).toBe(12);
  });

  it('wraps rather than running into tomorrow', () => {
    const nowMs = new Date(2026, 7, 12, 3, 17).getTime();
    expect(clockMinutesToUtcMs(1440, nowMs)).toBe(clockMinutesToUtcMs(0, nowMs));
  });
});

describe('utcMsToClockMinutes', () => {
  it('inverts clockMinutesToUtcMs, which is what moves the settings slider', () => {
    const nowMs = new Date(2026, 7, 12, 3, 17).getTime();

    expect(utcMsToClockMinutes(clockMinutesToUtcMs(18 * 60 + 30, nowMs))).toBe(18 * 60 + 30);
    expect(utcMsToClockMinutes(clockMinutesToUtcMs(0, nowMs))).toBe(0);
  });
});

describe('formatClockMinutes', () => {
  it('pads both halves, so the readout does not jitter as the slider moves', () => {
    expect(formatClockMinutes(0)).toBe('00:00');
    expect(formatClockMinutes(9 * 60 + 5)).toBe('09:05');
    expect(formatClockMinutes(18 * 60 + 30)).toBe('18:30');
  });

  it('wraps rather than printing a 24th hour', () => {
    expect(formatClockMinutes(1440)).toBe('00:00');
  });
});

describe('timeCommand', () => {
  const NOON = new Date(2026, 7, 12, 12, 0).getTime();

  it('freezes the sky at a parsed time, with no mode to be in first', () => {
    const state = createTimeOfDayState();
    const reply = timeCommand({ state, now: () => NOON }).run(['18:30']);

    expect(reply.tone).toBe('system');
    expect(state.overrideMs).not.toBeNull();
    expect(new Date(state.overrideMs ?? 0).getHours()).toBe(18);
  });

  it('hands the sky back with "now"', () => {
    const state = createTimeOfDayState();
    const command = timeCommand({ state, now: () => NOON });
    command.run(['18:30']);
    command.run(['now']);

    expect(state.overrideMs).toBeNull();
  });

  it('reports the current state when called bare', () => {
    const state = createTimeOfDayState();
    const command = timeCommand({ state, now: () => NOON });

    expect(command.run([]).text).toContain('frozen');
    command.run(['now']);
    expect(command.run([]).text).toContain('real clock');
  });

  it('rejects a non-time without clearing an override already in force', () => {
    const state = createTimeOfDayState();
    const command = timeCommand({ state, now: () => NOON });
    command.run(['18:30']);
    const before = state.overrideMs;

    expect(command.run(['later']).tone).toBe('error');
    expect(state.overrideMs).toBe(before);
  });
});

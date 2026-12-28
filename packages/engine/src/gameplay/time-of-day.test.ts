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
import type { StoryStorage } from './story-save.js';

const MS_PER_DAY = 86_400_000;

describe('createTimeOfDayState', () => {
  const NIGHT = clockMinutesToUtcMs(3 * 60, Date.now());

  function shelf(kept?: string): StoryStorage & { readonly kept: Map<string, string> } {
    const kept_ = new Map<string, string>(kept === undefined ? [] : [['upstart.time', kept]]);
    return {
      kept: kept_,
      getItem: (key) => kept_.get(key) ?? null,
      setItem: (key, value) => void kept_.set(key, value),
    };
  }

  it('follows the city unless a mode asks for something else', () => {
    expect(createTimeOfDayState().overrideMs).toBeNull();
    expect(createTimeOfDayState().follows).toBe('city');
    expect(createTimeOfDayState({ starts: 'story' }).overrideMs).toBeNull();
    expect(createTimeOfDayState({ starts: 'story' }).follows).toBe('story');
  });

  it('starts a daylight mode in daylight, today, whatever time the tab was opened at', () => {
    const override = createTimeOfDayState({ starts: 'daylight', nowMs: NIGHT }).overrideMs;
    expect(override).toBe(clockMinutesToUtcMs(DEFAULT_CLOCK_MINUTES, NIGHT));
    expect(override).toBeGreaterThan(NIGHT - MS_PER_DAY);
    expect(override).toBeLessThan(NIGHT + MS_PER_DAY);
  });

  it('keeps a chosen time for the next visit, and the clock when that was chosen', () => {
    const storage = shelf();
    createTimeOfDayState({ storage }).set(clockMinutesToUtcMs(18 * 60 + 30, NIGHT));
    const next = createTimeOfDayState({ storage, nowMs: NIGHT });
    expect(next.overrideMs).toBe(clockMinutesToUtcMs(18 * 60 + 30, NIGHT));
    next.set(null);
    expect(createTimeOfDayState({ storage, starts: 'daylight' }).overrideMs).toBeNull();
  });

  it('neither keeps nor reads a choice in Story Mode', () => {
    const storage = shelf('{"version":1,"at":600}');
    const state = createTimeOfDayState({ storage, starts: 'story' });
    expect(state.overrideMs).toBeNull();
    state.set(NIGHT);
    expect(storage.kept.get('upstart.time')).toBe('{"version":1,"at":600}');
  });

  it('lets the address win without replacing the choice', () => {
    const storage = shelf('{"version":1,"at":600}');
    expect(createTimeOfDayState({ storage, fixedMs: 5 }).overrideMs).toBe(5);
    expect(storage.kept.get('upstart.time')).toBe('{"version":1,"at":600}');
  });

  it('takes nonsense in storage for no choice', () => {
    for (const kept of ['{', 'null', '7', '{"version":2,"at":600}', '{"version":1,"at":9999}']) {
      expect(createTimeOfDayState({ storage: shelf(kept) }).overrideMs).toBeNull();
    }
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
    const state = createTimeOfDayState({ starts: 'daylight', nowMs: NIGHT });
    expect(state.set(Number.NaN)).toBe(false);
    expect(state.overrideMs).toBe(clockMinutesToUtcMs(DEFAULT_CLOCK_MINUTES, NIGHT));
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
  const NOON = Date.UTC(2026, 7, 12, 19);

  it('freezes the sky at a parsed time, with no mode to be in first', () => {
    const state = createTimeOfDayState();
    const reply = timeCommand({ state, now: () => NOON }).run(['18:30']);

    expect(reply.tone).toBe('system');
    expect(state.overrideMs).not.toBeNull();
    expect(utcMsToClockMinutes(state.overrideMs ?? 0)).toBe(18 * 60 + 30);
  });

  it('hands the sky back with "now"', () => {
    const state = createTimeOfDayState();
    const command = timeCommand({ state, now: () => NOON });
    command.run(['18:30']);
    command.run(['now']);

    expect(state.overrideMs).toBeNull();
  });

  it('reports the current state when called bare', () => {
    const state = createTimeOfDayState({ starts: 'daylight' });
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

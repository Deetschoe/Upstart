import { describe, expect, it, vi } from 'vitest';

import {
  builderCommand,
  clockMinutesToUtcMs,
  createBuilderState,
  parseBuilderToggle,
  parseClockMinutes,
  timeCommand,
} from './builder.js';

describe('createBuilderState', () => {
  it('starts off, because the game is a game before it is an editor', () => {
    expect(createBuilderState().active).toBe(false);
  });

  it('reports whether the mode actually changed', () => {
    const state = createBuilderState();
    expect(state.set(true)).toBe(true);
    expect(state.set(true)).toBe(false);
    expect(state.set(false)).toBe(true);
  });

  it('notifies listeners on a real change and not on a no-op', () => {
    const state = createBuilderState();
    const listener = vi.fn();
    state.onChange(listener);

    state.set(true);
    state.set(true);
    state.set(false);

    expect(listener.mock.calls).toEqual([[true], [false]]);
  });

  it('stops notifying once unsubscribed', () => {
    const state = createBuilderState();
    const listener = vi.fn();
    state.onChange(listener)();

    state.set(true);

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('the time override', () => {
  it('refuses to be set outside builder mode, so a player cannot freeze the sky', () => {
    const state = createBuilderState();
    expect(state.setTimeOverride(1_000)).toBe(false);
    expect(state.timeOverrideMs).toBeNull();
  });

  it('drops on leaving builder mode', () => {
    const state = createBuilderState();
    state.set(true);
    state.setTimeOverride(1_000);
    expect(state.timeOverrideMs).toBe(1_000);

    state.set(false);
    expect(state.timeOverrideMs).toBeNull();
  });

  it('survives inside a session until it is cleared', () => {
    const state = createBuilderState();
    state.set(true);
    state.setTimeOverride(1_000);
    state.setTimeOverride(null);
    expect(state.timeOverrideMs).toBeNull();
  });
});

describe('parseBuilderToggle', () => {
  it('toggles on a bare command', () => {
    expect(parseBuilderToggle(undefined, false)).toBe(true);
    expect(parseBuilderToggle(undefined, true)).toBe(false);
    expect(parseBuilderToggle('toggle', true)).toBe(false);
  });

  it('takes explicit words and their shorthands, case-insensitively', () => {
    expect(parseBuilderToggle('ON', false)).toBe(true);
    expect(parseBuilderToggle('1', false)).toBe(true);
    expect(parseBuilderToggle('off', true)).toBe(false);
    expect(parseBuilderToggle('0', true)).toBe(false);
  });

  it('rejects anything else rather than guessing', () => {
    expect(parseBuilderToggle('maybe', false)).toBeNull();
  });
});

describe('builderCommand', () => {
  it('turns the mode on and says how to use it', () => {
    const state = createBuilderState();
    const reply = builderCommand(state).run([]);

    expect(state.active).toBe(true);
    expect(reply.tone).toBe('system');
    expect(reply.text).toContain('WASD');
  });

  it('does not error when the mode is already where you asked for', () => {
    const state = createBuilderState();
    const command = builderCommand(state);
    command.run(['on']);
    const reply = command.run(['on']);

    expect(reply.tone).toBe('system');
    expect(state.active).toBe(true);
  });

  it('reports an unparseable argument without changing the mode', () => {
    const state = createBuilderState();
    const reply = builderCommand(state).run(['sideways']);

    expect(reply.tone).toBe('error');
    expect(state.active).toBe(false);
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

describe('timeCommand', () => {
  const NOON = new Date(2026, 7, 12, 12, 0).getTime();

  it('refuses outside builder mode and names the command that fixes it', () => {
    const state = createBuilderState();
    const reply = timeCommand({ state, now: () => NOON }).run(['18:30']);

    expect(reply.tone).toBe('error');
    expect(reply.text).toContain('/build');
    expect(state.timeOverrideMs).toBeNull();
  });

  it('freezes the sky at a parsed time', () => {
    const state = createBuilderState();
    state.set(true);
    const reply = timeCommand({ state, now: () => NOON }).run(['18:30']);

    expect(reply.tone).toBe('system');
    expect(state.timeOverrideMs).not.toBeNull();
    expect(new Date(state.timeOverrideMs ?? 0).getHours()).toBe(18);
  });

  it('hands the sky back with "now"', () => {
    const state = createBuilderState();
    state.set(true);
    const command = timeCommand({ state, now: () => NOON });
    command.run(['18:30']);
    command.run(['now']);

    expect(state.timeOverrideMs).toBeNull();
  });

  it('reports the current state when called bare', () => {
    const state = createBuilderState();
    state.set(true);
    const command = timeCommand({ state, now: () => NOON });

    expect(command.run([]).text).toContain('real clock');
    command.run(['18:30']);
    expect(command.run([]).text).toContain('frozen');
  });

  it('rejects a non-time without clearing an override already in force', () => {
    const state = createBuilderState();
    state.set(true);
    const command = timeCommand({ state, now: () => NOON });
    command.run(['18:30']);
    const before = state.timeOverrideMs;

    expect(command.run(['later']).tone).toBe('error');
    expect(state.timeOverrideMs).toBe(before);
  });
});

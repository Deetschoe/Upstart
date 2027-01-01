import { describe, expect, it, vi } from 'vitest';

import { builderCommand, createBuilderState, parseBuilderToggle } from './builder.js';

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

  it('names no key to somebody who has none', () => {
    const { text } = builderCommand(createBuilderState(), () => true).run(['on']);
    expect(text).not.toMatch(/WASD|wheel|drag turns|\/build/);
    expect(text).toContain('stick');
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
